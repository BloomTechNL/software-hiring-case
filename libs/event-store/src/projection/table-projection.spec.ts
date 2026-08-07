import { JSONObject } from '@technical/types';
import { Pool } from 'pg';
import { SuiteCollector, beforeEach, describe, expect, it } from 'vitest';

import { Table, TableMutation } from '../table';
import { InMemoryProjectionReader } from './in-memory-projection-reader';
import { InMemoryTable } from './in-memory-table';
import {
  InMemoryProjectionTransactionFactory,
  ProjectionTrackStatusHolder,
} from './in-memory-table-projection';
import { PostgresProjectionTransactionFactory } from './postgres-projection-transaction-factory';
import { PostgresTableProjectionReader } from './postgres-table-projection-reader';
import { OutOfSync, ProjectionTransactionFactory } from './projection-transaction';
import { TableProjectionReader } from './table-projection-reader';

interface Title extends JSONObject {
  title: string;
  short: string;
}

interface TestRecord extends JSONObject {
  id: string;
  name: string;
  age: number;
  employeeNumber: number;
  isEmployee: boolean;
  title: Title;
  formerTitles: Title[];
  relations: (string | number)[];
}

function createRecord(part: Partial<TestRecord>): TestRecord {
  return {
    id: Math.random().toString(36).slice(2),
    employeeNumber: 100000000000000,
    name: 'Charlie Brown',
    age: 39,
    isEmployee: true,
    title: { title: 'Master Of Science', short: 'Msc' },
    formerTitles: [],
    relations: [19, 'hey'],
    ...part,
  };
}

function createTableProjectionTest(
  description: string,
  create: () => {
    factory: ProjectionTransactionFactory<TestRecord>;
    reader: TableProjectionReader<TestRecord>;
  },
  tearDown: () => Promise<void>
): SuiteCollector<object> {
  return describe(description, () => {
    let factory: ProjectionTransactionFactory<TestRecord>;
    let reader: TableProjectionReader<TestRecord>;

    async function applyMutations(...mutations: TableMutation<TestRecord>[]) {
      const tx = await factory.create();
      const n = tx.getGlobalEventNumber('default');
      mutations.forEach((mutation) => tx.updateTable(mutation));
      tx.updateGlobalEventNumber('default', n + BigInt(mutations.length));
      await tx.commit();
    }

    beforeEach(async () => {
      await tearDown();
      const res = create();
      factory = res.factory;
      reader = res.reader;
    });

    it('creates tables and inserts a record, then reads it back', async () => {
      const record = createRecord({ id: '1' });

      await applyMutations({ action: 'insert', values: record });

      const transaction2 = await factory.create();
      expect(transaction2.getGlobalEventNumber('other')).toBe(0n);
      expect(transaction2.getGlobalEventNumber('default')).toBe(1n);

      const rows = await reader.query({ id: '1' });
      expect(rows.length).toBe(1);
      expect(rows[0]).toMatchObject(record);
    });

    it('updates json types', async () => {
      const record = createRecord({ id: '1', title: { title: 'Master of Science', short: 'MSc' } });

      await applyMutations(
        {
          action: 'insert',
          values: record,
        },
        {
          action: 'update',
          values: {
            title: { title: 'Bachelor of Science', short: 'BSc' },
          },
          where: { id: '1' },
        }
      );

      const rows = await reader.query({ id: '1' });
      expect(rows.length).toBe(1);
      expect(rows[0].title).toMatchObject({ title: 'Bachelor of Science', short: 'BSc' });
    });

    it('replaces plain array elements', async () => {
      const record = createRecord({ id: '1', relations: [1, 2, 3] });
      const recordWithout3 = createRecord({ id: '2', relations: [1, 2, 4] });
      const recordWithMultiple3 = createRecord({ id: '3', relations: [1, 3, 4, 3] });

      await applyMutations(
        { action: 'insert', values: record },
        { action: 'insert', values: recordWithout3 },
        { action: 'insert', values: recordWithMultiple3 },
        {
          action: 'replaceArrayElement',
          columns: {
            relations: {
              find: 3,
              replace: 10,
            },
          },
        }
      );

      const result1 = await reader.query({ id: '1' });
      expect(result1.length).toBe(1);
      expect(result1[0].relations).toMatchObject([1, 2, 10]);

      const result2 = await reader.query({ id: '2' });
      expect(result2.length).toBe(1);
      expect(result2[0].relations).toMatchObject([1, 2, 4]);

      const result3 = await reader.query({ id: '3' });
      expect(result3.length).toBe(1);
      expect(result3[0].relations).toMatchObject([1, 10, 4, 10]);
    });

    it('appends plain array elements', async () => {
      const recordWithNoRelations = createRecord({ id: '1', relations: [] });
      const recordWithOneRelation = createRecord({ id: '2', relations: [8] });
      const recordWithMultipleRelations = createRecord({ id: '3', relations: [1, 0, 2, 4] });

      await applyMutations(
        { action: 'insert', values: recordWithNoRelations },
        { action: 'insert', values: recordWithOneRelation },
        { action: 'insert', values: recordWithMultipleRelations },
        {
          action: 'appendArrayElement',
          relations: 12,
          where: {},
        }
      );

      const result1 = await reader.query({ id: '1' });
      expect(result1.length).toBe(1);
      expect(result1[0].relations).toMatchObject([12]);

      const result2 = await reader.query({ id: '2' });
      expect(result2.length).toBe(1);
      expect(result2[0].relations).toMatchObject([8, 12]);

      const result3 = await reader.query({ id: '3' });
      expect(result3.length).toBe(1);
      expect(result3[0].relations).toMatchObject([1, 0, 2, 4, 12]);
    });

    it('appends plain array elements only to records matching the where clause', async () => {
      const matchingRecord = createRecord({ id: '1', relations: [] });
      const nonMatchingRecord = createRecord({ id: '2', relations: [8] });

      await applyMutations(
        { action: 'insert', values: matchingRecord },
        { action: 'insert', values: nonMatchingRecord },
        {
          action: 'appendArrayElement',
          relations: 12,
          where: { id: matchingRecord.id },
        }
      );

      const result1 = await reader.query({ id: matchingRecord.id });
      expect(result1.length).toBe(1);
      expect(result1[0].relations).toMatchObject([12]);

      const result2 = await reader.query({ id: nonMatchingRecord.id });
      expect(result2.length).toBe(1);
      expect(result2[0].relations).toMatchObject([8]);
    });

    it('replaces object array elements', async () => {
      const record = createRecord({
        id: '1',
        formerTitles: [
          { title: 'One', short: '1' },
          { title: 'Two', short: '2' },
        ],
      });
      const recordWithout = createRecord({
        id: '2',
        formerTitles: [
          { title: 'One', short: '1' },
          { title: 'Three', short: '3' },
        ],
      });
      const recordWithMultiple = createRecord({
        id: '3',
        formerTitles: [
          { title: 'Two', short: '2' },
          { title: 'Two', short: '2' },
        ],
      });

      await applyMutations(
        { action: 'insert', values: record },
        { action: 'insert', values: recordWithout },
        { action: 'insert', values: recordWithMultiple },
        {
          action: 'replaceArrayElement',
          columns: {
            formerTitles: {
              find: { short: '2' },
              replace: { title: 'Replaced', short: 'r' },
            },
          },
        }
      );

      const result1 = await reader.query({ id: '1' });
      expect(result1.length).toBe(1);
      expect(result1[0].formerTitles).toMatchObject([
        { title: 'One', short: '1' },
        { title: 'Replaced', short: 'r' },
      ]);

      const result2 = await reader.query({ id: '2' });
      expect(result2.length).toBe(1);
      expect(result2[0].formerTitles).toMatchObject([
        { title: 'One', short: '1' },
        { title: 'Three', short: '3' },
      ]);

      const result3 = await reader.query({ id: '3' });
      expect(result3.length).toBe(1);
      expect(result3[0].formerTitles).toMatchObject([
        { title: 'Replaced', short: 'r' },
        { title: 'Replaced', short: 'r' },
      ]);
    });

    it('queries on nested value json type', async () => {
      await applyMutations(
        {
          action: 'insert',
          values: createRecord({ title: { title: 'Master of Science', short: 'MSc' } }),
        },
        {
          action: 'insert',
          values: createRecord({ title: { title: 'Bachelor of Science', short: 'BSc' } }),
        }
      );

      const rows = await reader.query({ title: { key: 'short', value: 'BSc' } });
      expect(rows.length).toBe(1);
      expect(rows[0].title.short).toEqual('BSc');
    });

    it('updates a record', async () => {
      const transaction = await factory.create();

      const alice = createRecord({ id: '1', name: 'Alice', age: 30 });
      const bob = createRecord({ id: '2', name: 'Bob', age: 30 });

      const n = transaction.getGlobalEventNumber('default');
      transaction.updateTable({
        action: 'insert',
        values: alice,
      });
      transaction.updateTable({
        action: 'insert',
        values: bob,
      });
      transaction.updateTable({
        action: 'update',
        where: { id: '1' },
        values: { age: 31 },
      });
      transaction.updateGlobalEventNumber('default', n + 2n);

      await transaction.commit();

      const rows = await reader.query({ id: '1' });
      expect(rows[0].age).toBe(31);
      const rows2 = await reader.query({ id: '2' });
      expect(rows2[0].age).toBe(30);
    });

    it('updates without values', async () => {
      const transaction = await factory.create();
      const n = transaction.getGlobalEventNumber('default');

      const record = createRecord({ id: '1' });

      transaction.updateTable({
        action: 'insert',
        values: record,
      });
      transaction.updateTable({
        action: 'update',
        where: { id: '1' },
        values: {},
      });
      transaction.updateGlobalEventNumber('default', n + 2n);

      await transaction.commit();

      const rows = await reader.query({ id: '1' });
      expect(rows.length).toBe(1);
    });

    it('deletes a record', async () => {
      const transaction = await factory.create();
      const n = transaction.getGlobalEventNumber('default');

      const record = createRecord({ id: '1' });

      transaction.updateTable({
        action: 'insert',
        values: record,
      });

      transaction.updateTable({
        action: 'delete',
        where: { id: '1' },
      });
      transaction.updateGlobalEventNumber('default', n + 2n);

      await transaction.commit();

      const rows = await reader.query({});
      expect(rows.length).toBe(0);
    });

    it('query without where returns all records', async () => {
      const transaction = await factory.create();
      const n = transaction.getGlobalEventNumber('default');

      const record = createRecord({ id: '1' });
      const secondRecord = createRecord({ id: '2' });

      transaction.updateTable({
        action: 'insert',
        values: record,
      });
      transaction.updateTable({
        action: 'insert',
        values: secondRecord,
      });
      transaction.updateGlobalEventNumber('default', n + 2n);
      await transaction.commit();

      const rows = await reader.query({});
      expect(rows.length).toBe(2);
    });

    it('upsert record that does not exist yet', async () => {
      const transaction = await factory.create();
      const n = transaction.getGlobalEventNumber('default');
      const record = createRecord({ id: '1' });
      transaction.updateTable({
        action: 'upsert',
        values: record,
      });
      transaction.updateGlobalEventNumber('default', n + 1n);
      await transaction.commit();

      const rows = await reader.query({ id: '1' });
      expect(rows.length).toBe(1);
      expect(rows[0]).toMatchObject(record);
    });

    it('upsert record that already exists', async () => {
      const transaction = await factory.create();
      const n = transaction.getGlobalEventNumber('default');
      const record = createRecord({ id: '1', name: 'Alice' });
      const recordUpdated = createRecord({ id: '1', name: 'Alice updated' });
      transaction.updateTable({
        action: 'insert',
        values: record,
      });
      transaction.updateTable({
        action: 'upsert',
        values: recordUpdated,
      });
      transaction.updateGlobalEventNumber('default', n + 2n);
      await transaction.commit();
      const rows = await reader.query({ id: '1' });
      expect(rows.length).toBe(1);
      expect(rows[0]).toMatchObject(recordUpdated);
    });

    it('upserts twice', async () => {
      const transaction = await factory.create();
      const n = transaction.getGlobalEventNumber('default');
      const record = createRecord({ id: '1', name: 'Alice' });
      const recordUpdated = createRecord({ id: '1', name: 'Alice updated' });
      transaction.updateTable({
        action: 'upsert',
        values: record,
      });
      transaction.updateTable({
        action: 'upsert',
        values: recordUpdated,
      });
      transaction.updateGlobalEventNumber('default', n + 2n);
      await transaction.commit();
      const rows = await reader.query({ id: '1' });
      expect(rows.length).toBe(1);
      expect(rows[0]).toMatchObject(recordUpdated);
    });

    it('upserts many', async () => {
      const transaction = await factory.create();
      const n = transaction.getGlobalEventNumber('default');
      const record1 = createRecord({});
      const record2 = createRecord({});
      transaction.updateTable({
        action: 'upsert',
        values: record1,
      });
      transaction.updateTable({
        action: 'upsert',
        values: record2,
      });
      transaction.updateGlobalEventNumber('default', n + 2n);
      await transaction.commit();
      const rows = await reader.query({});
      expect(rows.length).toBe(2);
      expect(rows[0]).toMatchObject(record1);
      expect(rows[1]).toMatchObject(record2);
    });

    it('filters by string contains in where', async () => {
      const tx = await factory.create();
      tx.updateTable({
        action: 'insert',
        values: createRecord({ id: '1', name: 'Alice Johnson' }),
      });
      tx.updateTable({
        action: 'insert',
        values: createRecord({ id: '2', name: 'Alicia Keys' }),
      });
      tx.updateTable({
        action: 'insert',
        values: createRecord({ id: '3', name: 'Bob Marley' }),
      });
      tx.updateGlobalEventNumber('default', tx.getGlobalEventNumber('default') + 3n);
      await tx.commit();

      const rowsAli = await reader.query({ name: { contains: 'Ali' } });
      const namesAli = rowsAli.map((r) => r.name).sort();
      expect(namesAli).toEqual(['Alice Johnson', 'Alicia Keys']);

      const rowsSon = await reader.query({ name: { contains: 'son' } });
      expect(rowsSon.map((r) => r.name)).toEqual(['Alice Johnson']);

      const rowsNone = await reader.query({ name: { contains: 'zzz' } });
      expect(rowsNone.length).toBe(0);

      const rowsAll = await reader.query({ name: { contains: '' } });
      expect(rowsAll.length).toBe(3);
    });

    it('combines contains with other filters', async () => {
      const tx = await factory.create();
      const record1 = createRecord({ id: '1', name: 'Charlie Brown', age: 30, isEmployee: true });
      const record2 = createRecord({ id: '2', name: 'Charlotte Webb', age: 30, isEmployee: false });
      const record3 = createRecord({ id: '3', name: 'Charleston Chew', age: 25, isEmployee: true });
      tx.updateTable({
        action: 'insert',
        values: record1,
      });
      tx.updateTable({
        action: 'insert',
        values: record2,
      });
      tx.updateTable({
        action: 'insert',
        values: record3,
      });
      tx.updateGlobalEventNumber('default', tx.getGlobalEventNumber('default') + 3n);
      await tx.commit();

      const rowsAge30 = await reader.query({
        name: { contains: 'Charl' },
        age: 30,
      });
      const namesAge30 = rowsAge30.map((r) => r.name).sort();
      expect(namesAge30).toEqual(['Charlie Brown', 'Charlotte Webb']);

      const rowsEmployees = await reader.query({
        name: { contains: 'Charl' },
        isEmployee: true,
      });
      expect(rowsEmployees.map((r) => r.name).sort()).toEqual(['Charleston Chew', 'Charlie Brown']);
    });
    it('filters by containsAll in where', async () => {
      const tx = await factory.create();
      const record1 = createRecord({ id: '1', name: 'Anna Johnson' });
      const record2 = createRecord({ id: '2', name: 'Annabelle Jones' });
      const record3 = createRecord({ id: '3', name: 'Banana Split' });
      const record4 = createRecord({ id: '4', name: 'An Na Belle' });
      tx.updateTable({
        action: 'insert',
        values: record1,
      });
      tx.updateTable({
        action: 'insert',
        values: record2,
      });
      tx.updateTable({
        action: 'insert',
        values: record3,
      });
      tx.updateTable({
        action: 'insert',
        values: record4,
      });
      tx.updateGlobalEventNumber('default', tx.getGlobalEventNumber('default') + 4n);
      await tx.commit();

      const rowsAll = await reader.query({ name: { containsAll: ['Ann', 'bel'] } });
      const namesAll = rowsAll.map((r) => r.name).sort();
      expect(namesAll).toEqual(['Annabelle Jones']);

      const allRows = await reader.query({});
      const rowsEmpty = await reader.query({ name: { containsAll: [] } });
      expect(rowsEmpty.map((r) => r.id).sort()).toEqual(allRows.map((r) => r.id).sort());

      const rowsSingle = await reader.query({ name: { containsAll: ['Anna'] } });
      expect(rowsSingle.map((r) => r.name).sort()).toEqual(['Anna Johnson', 'Annabelle Jones']);
    });
    it('filters by containsElement in where', async () => {
      const tx = await factory.create();
      const record1 = createRecord({ id: '1', name: 'Anna Johnson', relations: ['a2'] });
      const record2 = createRecord({ id: '2', name: 'Annabelle Jones', relations: [99] });
      const record3 = createRecord({ id: '3', name: 'Banana Split', relations: ['a1', 'a2', 9] });
      const record4 = createRecord({ id: '4', name: 'An Na Belle', relations: ['a3'] });

      tx.updateTable({
        action: 'insert',
        values: record1,
      });
      tx.updateTable({
        action: 'insert',
        values: record2,
      });
      tx.updateTable({
        action: 'insert',
        values: record3,
      });
      tx.updateTable({
        action: 'insert',
        values: record4,
      });
      tx.updateGlobalEventNumber('default', tx.getGlobalEventNumber('default') + 4n);
      await tx.commit();

      const rowsAll = await reader.query({ relations: { containsElement: 'a1' } });
      const namesAll = rowsAll.map((r) => r.name).sort();
      expect(namesAll).toEqual(['Banana Split']);

      const matching9 = await reader.query({ relations: { containsElement: 9 } });
      expect(matching9.map((record) => record.name)).toEqual(['Banana Split']);

      const rowsSingle = await reader.query({ relations: { containsElement: 'a2' } });
      expect(rowsSingle.map((r) => r.name).sort()).toEqual(['Anna Johnson', 'Banana Split']);
    });
    it('filters by notEmpty in where', async () => {
      const tx = await factory.create();
      tx.updateTable({
        action: 'insert',
        values: createRecord({ id: '1', name: 'With Relations', relations: ['a1', 'a2'] }),
      });
      tx.updateTable({
        action: 'insert',
        values: createRecord({ id: '2', name: 'Also With Relations', relations: ['b1'] }),
      });
      tx.updateTable({
        action: 'insert',
        values: createRecord({ id: '3', name: 'Empty Relations', relations: [] }),
      });
      tx.updateGlobalEventNumber('default', tx.getGlobalEventNumber('default') + 3n);
      await tx.commit();

      const rows = await reader.query({ relations: { notEmpty: true } });
      expect(rows.map((r) => r.name).sort()).toEqual(['Also With Relations', 'With Relations']);
    });
    it('limits results with limit parameter', async () => {
      const tx = await factory.create();
      tx.updateTable({
        action: 'insert',
        values: createRecord({ id: '1' }),
      });
      tx.updateTable({
        action: 'insert',
        values: createRecord({ id: '2' }),
      });
      tx.updateTable({
        action: 'insert',
        values: createRecord({ id: '3' }),
      });
      tx.updateGlobalEventNumber('default', tx.getGlobalEventNumber('default') + 3n);
      await tx.commit();

      const rows = await reader.query({}, { limit: 2 });
      expect(rows.length).toBe(2);
    });
    it('offsets results when specified', async () => {
      const tx = await factory.create();
      tx.updateTable({
        action: 'insert',
        values: createRecord({ id: '1' }),
      });
      tx.updateTable({
        action: 'insert',
        values: createRecord({ id: '2' }),
      });
      tx.updateTable({
        action: 'insert',
        values: createRecord({ id: '3' }),
      });
      tx.updateGlobalEventNumber('default', tx.getGlobalEventNumber('default') + 3n);
      await tx.commit();

      const rows = await reader.query({}, { limit: 2, offset: 2 });
      expect(rows.length).toBe(1);
    });
    it('preserves ordering through pagination', async () => {
      const tx = await factory.create();
      tx.updateTable({
        action: 'insert',
        values: createRecord({ id: '1', name: 'Zed' }),
      });
      tx.updateTable({
        action: 'insert',
        values: createRecord({ id: '2', name: 'Amy' }),
      });
      tx.updateTable({
        action: 'insert',
        values: createRecord({ id: '3', name: 'Moe' }),
      });
      tx.updateTable({
        action: 'insert',
        values: createRecord({ id: '4', name: 'Pete' }),
      });
      tx.updateGlobalEventNumber('default', tx.getGlobalEventNumber('default') + 4n);
      await tx.commit();

      const rows = await reader.query({}, { limit: 2 }, { key: 'name', direction: 'asc' });
      expect(rows.map((r) => r.name)).toEqual(['Amy', 'Moe']);
      const nextRows = await reader.query(
        {},
        { limit: 2, offset: 2 },
        { key: 'name', direction: 'asc' }
      );
      expect(nextRows.map((r) => r.name)).toEqual(['Pete', 'Zed']);
    });
    it('orders results ascending by key', async () => {
      const tx = await factory.create();
      tx.updateTable({
        action: 'insert',
        values: createRecord({ id: '1', name: 'Zed' }),
      });
      tx.updateTable({
        action: 'insert',
        values: createRecord({ id: '2', name: 'Amy' }),
      });
      tx.updateTable({
        action: 'insert',
        values: createRecord({ id: '3', name: 'Moe' }),
      });
      tx.updateGlobalEventNumber('default', tx.getGlobalEventNumber('default') + 3n);
      await tx.commit();

      const rows = await reader.query({}, undefined, { key: 'name', direction: 'asc' });
      expect(rows.map((r) => r.name)).toEqual(['Amy', 'Moe', 'Zed']);
    });
    it('orders results descending by key', async () => {
      const tx = await factory.create();
      tx.updateTable({
        action: 'insert',
        values: createRecord({ name: 'Bravo' }),
      });
      tx.updateTable({
        action: 'insert',
        values: createRecord({ name: 'Alpha' }),
      });
      tx.updateTable({
        action: 'insert',
        values: createRecord({ name: 'Charlie' }),
      });
      tx.updateGlobalEventNumber('default', tx.getGlobalEventNumber('default') + 3n);
      await tx.commit();

      const rows = await reader.query({}, undefined, { key: 'name', direction: 'desc' });
      expect(rows.map((r) => r.name)).toEqual(['Charlie', 'Bravo', 'Alpha']);
    });
    it('applies ordering before limiting', async () => {
      const tx = await factory.create();
      tx.updateTable({
        action: 'insert',
        values: createRecord({ name: 'A' }),
      });
      tx.updateTable({
        action: 'insert',
        values: createRecord({ name: 'B' }),
      });
      tx.updateTable({
        action: 'insert',
        values: createRecord({ name: 'C' }),
      });
      tx.updateGlobalEventNumber('default', tx.getGlobalEventNumber('default') + 3n);
      await tx.commit();

      const rowsAsc = await reader.query({}, { limit: 2 }, { key: 'name', direction: 'asc' });
      expect(rowsAsc.map((r) => r.name)).toEqual(['A', 'B']);

      const rowsDesc = await reader.query({}, { limit: 2 }, { key: 'name', direction: 'desc' });
      expect(rowsDesc.map((r) => r.name)).toEqual(['C', 'B']);
    });

    it('filters by range gte (greater than or equal) on number', async () => {
      const tx = await factory.create();
      tx.updateTable({
        action: 'insert',
        values: createRecord({ id: '1', age: 25 }),
      });
      tx.updateTable({
        action: 'insert',
        values: createRecord({ id: '2', age: 30 }),
      });
      tx.updateTable({
        action: 'insert',
        values: createRecord({ id: '3', age: 35 }),
      });
      tx.updateGlobalEventNumber('default', tx.getGlobalEventNumber('default') + 3n);
      await tx.commit();

      const rows = await reader.query({ age: { gte: 30 } });
      expect(rows.length).toBe(2);
      expect(rows.map((r) => r.id).sort()).toEqual(['2', '3']);
    });

    it('filters by range lte (less than or equal) on number', async () => {
      const tx = await factory.create();
      tx.updateTable({
        action: 'insert',
        values: createRecord({ id: '1', age: 25 }),
      });
      tx.updateTable({
        action: 'insert',
        values: createRecord({ id: '2', age: 30 }),
      });
      tx.updateTable({
        action: 'insert',
        values: createRecord({ id: '3', age: 35 }),
      });
      tx.updateGlobalEventNumber('default', tx.getGlobalEventNumber('default') + 3n);
      await tx.commit();

      const rows = await reader.query({ age: { lte: 30 } });
      expect(rows.length).toBe(2);
      expect(rows.map((r) => r.id).sort()).toEqual(['1', '2']);
    });

    it('filters by range gt (greater than) on number', async () => {
      const tx = await factory.create();
      tx.updateTable({
        action: 'insert',
        values: createRecord({ id: '1', age: 25 }),
      });
      tx.updateTable({
        action: 'insert',
        values: createRecord({ id: '2', age: 30 }),
      });
      tx.updateTable({
        action: 'insert',
        values: createRecord({ id: '3', age: 35 }),
      });
      tx.updateGlobalEventNumber('default', tx.getGlobalEventNumber('default') + 3n);
      await tx.commit();

      const rows = await reader.query({ age: { gt: 30 } });
      expect(rows.length).toBe(1);
      expect(rows[0].id).toBe('3');
    });

    it('filters by range lt (less than) on number', async () => {
      const tx = await factory.create();
      tx.updateTable({
        action: 'insert',
        values: createRecord({ id: '1', age: 25 }),
      });
      tx.updateTable({
        action: 'insert',
        values: createRecord({ id: '2', age: 30 }),
      });
      tx.updateTable({
        action: 'insert',
        values: createRecord({ id: '3', age: 35 }),
      });
      tx.updateGlobalEventNumber('default', tx.getGlobalEventNumber('default') + 3n);
      await tx.commit();

      const rows = await reader.query({ age: { lt: 30 } });
      expect(rows.length).toBe(1);
      expect(rows[0].id).toBe('1');
    });

    it('filters by range gte and lte together (between)', async () => {
      const tx = await factory.create();
      tx.updateTable({
        action: 'insert',
        values: createRecord({ id: '1', age: 25 }),
      });
      tx.updateTable({
        action: 'insert',
        values: createRecord({ id: '2', age: 30 }),
      });
      tx.updateTable({
        action: 'insert',
        values: createRecord({ id: '3', age: 35 }),
      });
      tx.updateTable({
        action: 'insert',
        values: createRecord({ id: '4', age: 40 }),
      });
      tx.updateGlobalEventNumber('default', tx.getGlobalEventNumber('default') + 4n);
      await tx.commit();

      const rows = await reader.query({ age: { gte: 30, lte: 35 } });
      expect(rows.length).toBe(2);
      expect(rows.map((r) => r.id).sort()).toEqual(['2', '3']);
    });

    it('filters by range on string (ISO date format)', async () => {
      const tx = await factory.create();
      tx.updateTable({
        action: 'insert',
        values: createRecord({ id: '1', name: '2023-01-01T00:00:00.000Z' }),
      });
      tx.updateTable({
        action: 'insert',
        values: createRecord({ id: '2', name: '2023-06-15T00:00:00.000Z' }),
      });
      tx.updateTable({
        action: 'insert',
        values: createRecord({ id: '3', name: '2023-12-31T00:00:00.000Z' }),
      });
      tx.updateGlobalEventNumber('default', tx.getGlobalEventNumber('default') + 3n);
      await tx.commit();

      const rows = await reader.query({
        name: { gte: '2023-06-01T00:00:00.000Z', lte: '2023-12-31T23:59:59.999Z' },
      });
      expect(rows.length).toBe(2);
      expect(rows.map((r) => r.id).sort()).toEqual(['2', '3']);
    });

    it('filters by range gt and lt together (exclusive range)', async () => {
      const tx = await factory.create();
      tx.updateTable({
        action: 'insert',
        values: createRecord({ id: '1', age: 25 }),
      });
      tx.updateTable({
        action: 'insert',
        values: createRecord({ id: '2', age: 30 }),
      });
      tx.updateTable({
        action: 'insert',
        values: createRecord({ id: '3', age: 35 }),
      });
      tx.updateGlobalEventNumber('default', tx.getGlobalEventNumber('default') + 3n);
      await tx.commit();

      const rows = await reader.query({ age: { gt: 25, lt: 35 } });
      expect(rows.length).toBe(1);
      expect(rows[0].id).toBe('2');
    });

    it('combines range filter with other filters', async () => {
      const tx = await factory.create();
      tx.updateTable({
        action: 'insert',
        values: createRecord({ id: '1', name: 'Alice', age: 25 }),
      });
      tx.updateTable({
        action: 'insert',
        values: createRecord({ id: '2', name: 'Bob', age: 30 }),
      });
      tx.updateTable({
        action: 'insert',
        values: createRecord({ id: '3', name: 'Alice', age: 35 }),
      });
      tx.updateGlobalEventNumber('default', tx.getGlobalEventNumber('default') + 3n);
      await tx.commit();

      const rows = await reader.query({
        name: 'Alice',
        age: { gte: 30 },
      });
      expect(rows.length).toBe(1);
      expect(rows[0].id).toBe('3');
    });

    it('returns empty result when range filter matches nothing', async () => {
      const tx = await factory.create();
      tx.updateTable({
        action: 'insert',
        values: createRecord({ id: '1', age: 25 }),
      });
      tx.updateTable({
        action: 'insert',
        values: createRecord({ id: '2', age: 30 }),
      });
      tx.updateGlobalEventNumber('default', tx.getGlobalEventNumber('default') + 2n);
      await tx.commit();

      const rows = await reader.query({ age: { gt: 100 } });
      expect(rows.length).toBe(0);
    });

    it('querying on array operates as a natural or', async () => {
      const tx = await factory.create();
      tx.updateTable({
        action: 'insert',
        values: createRecord({ id: '1', age: 13 }),
      });
      tx.updateTable({
        action: 'insert',
        values: createRecord({ id: '2', age: 14 }),
      });
      tx.updateGlobalEventNumber('default', tx.getGlobalEventNumber('default') + 2n);
      await tx.commit();

      const rows = await reader.query({ id: ['1', '2'] });
      expect(rows.length).toBe(2);

      const oneRow = await reader.query({ id: ['1', '3'] });
      expect(oneRow.length).toBe(1);

      const ageRows = await reader.query({ age: [13, 14] });
      expect(ageRows.length).toBe(2);

      const noRows = await reader.query({ age: [] });
      expect(noRows.length).toBe(0);

      const withOtherKey = await reader.query({ id: ['1', '2'], age: 14 });
      expect(withOtherKey.length).toBe(1);
    });

    it('returns OutOfSync if other transaction committed earlier', async () => {
      const transaction1 = await factory.create();
      transaction1.updateGlobalEventNumber('default', 1n);

      const transaction2 = await factory.create();
      transaction2.updateGlobalEventNumber('default', 1n);

      const result1 = await transaction1.commit();
      const result2 = await transaction2.commit();
      expect(result1.isOk()).toBe(true);
      expect(result2.value).toBeInstanceOf(OutOfSync);
    });

    it('returns OutOfSync if other transaction committed earlier on different event store', async () => {
      const transaction1 = await factory.create();
      transaction1.updateGlobalEventNumber('other', 1n);

      const transaction2 = await factory.create();
      transaction2.updateGlobalEventNumber('default', 1n);

      const result1 = await transaction1.commit();
      const result2 = await transaction2.commit();
      expect(result1.isOk()).toBe(true);
      expect(result2.value).toBeInstanceOf(OutOfSync);
    });

    it('can update for multipe event stores', async () => {
      const transaction = await factory.create();
      transaction.updateGlobalEventNumber('first', 1n);
      transaction.updateGlobalEventNumber('second', 2n);
      await transaction.commit();

      const transaction2 = await factory.create();
      expect(transaction2.getGlobalEventNumber('first')).toBe(1n);
      expect(transaction2.getGlobalEventNumber('second')).toBe(2n);
    });
  });
}

const table: Table<TestRecord> = {
  columns: {
    id: { type: 'TEXT', primaryKey: true },
    employeeNumber: { type: 'BIGINTEGER' },
    name: { type: 'TEXT' },
    age: { type: 'INTEGER' },
    isEmployee: { type: 'BOOLEAN' },
    title: { type: 'JSON' },
    formerTitles: { type: 'JSON' },
    relations: { type: 'JSON' },
  },
};

const pool = Promise.resolve(
  new Pool({ connectionString: 'postgresql://guest:guest@localhost:5432/guest' })
);

createTableProjectionTest(
  'PostgresTableProjection [integration]',
  () => {
    return {
      factory: new PostgresProjectionTransactionFactory<TestRecord>(pool, 'proj1', table),
      reader: new PostgresTableProjectionReader<TestRecord>(pool, 'proj1', table),
    };
  },
  async () => {
    const pool = new Pool({ connectionString: 'postgresql://guest:guest@localhost:5432/guest' });
    try {
      await pool.query('DROP TABLE IF EXISTS proj1');
      await pool.query('DROP TABLE IF EXISTS projection_status');
    } finally {
      await pool.end();
    }
    PostgresProjectionTransactionFactory.createdTables = [];
  }
);

createTableProjectionTest(
  'InMemoryTableProjection [integration]',
  () => {
    const inMemoryTable = new InMemoryTable(table);
    const statusHolder = new ProjectionTrackStatusHolder();
    return {
      factory: new InMemoryProjectionTransactionFactory<TestRecord>(inMemoryTable, statusHolder),
      reader: new InMemoryProjectionReader<TestRecord>(inMemoryTable),
    };
  },
  async () => {}
);
