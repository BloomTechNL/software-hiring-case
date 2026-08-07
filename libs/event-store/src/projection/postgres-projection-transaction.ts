import { Err, Ok, Result } from '@technical/result-monad';
import { JSONObject } from '@technical/types';
import { Pool } from 'pg';

import { Table } from '../table';
import { TableMutation } from '../table';
import {
  AppendArrayElementMutation,
  Delete,
  Insert,
  PostgresSQLMutation,
  ReplaceArrayElementMutation,
  Update,
  Upsert,
} from './postgres-sql-mutation';
import { ProjectionTrackStatus } from './projection-track-status';
import { OutOfSync, ProjectionTransaction } from './projection-transaction';

class PostgresProjectionTransaction<
  RecordType extends JSONObject,
> implements ProjectionTransaction<RecordType> {
  private sqlQueue: PostgresSQLMutation[] = [];
  private newStatus: ProjectionTrackStatus;

  constructor(
    private readonly pool: Promise<Pool>,
    private readonly projectionId: string,
    private readonly table: Table<RecordType>,
    private readonly originalStatus: ProjectionTrackStatus
  ) {
    this.newStatus = originalStatus;
  }

  getGlobalEventNumber(eventStoreName: string): bigint {
    return this.originalStatus.getGlobalEventNumber(eventStoreName);
  }

  updateGlobalEventNumber(eventStoreName: string, globalEventNumber: bigint): void {
    this.newStatus = this.newStatus.updateGlobalEventNumber(eventStoreName, globalEventNumber);
  }

  updateTable(mutation: TableMutation<RecordType>): void {
    if (mutation.action === 'insert') {
      this.sqlQueue.push(new Insert(mutation, this.projectionId));
    } else if (mutation.action === 'update') {
      this.sqlQueue.push(new Update(mutation, this.projectionId));
    } else if (mutation.action === 'delete') {
      this.sqlQueue.push(new Delete(mutation, this.projectionId));
    } else if (mutation.action === 'replaceArrayElement') {
      this.sqlQueue.push(new ReplaceArrayElementMutation(mutation, this.projectionId));
    } else if (mutation.action === 'appendArrayElement') {
      this.sqlQueue.push(new AppendArrayElementMutation(mutation, this.projectionId));
    } else if (mutation.action === 'upsert') {
      const lastOperation = this.sqlQueue[this.sqlQueue.length - 1];
      if (lastOperation instanceof Upsert) {
        lastOperation.addMutation(mutation);
      } else {
        this.sqlQueue.push(Upsert.forMutation(mutation, this.table, this.projectionId));
      }
    }
  }

  async commit(): Promise<Result<void, OutOfSync>> {
    if (this.newStatus.equals(this.originalStatus)) {
      return Ok.empty();
    }

    const pool = await this.pool;
    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      if (this.originalStatus.isNew()) {
        const insertResult = await client.query(
          `INSERT INTO projection_status (projection_id, status)
           VALUES ($1, $2)
           ON CONFLICT (projection_id) DO NOTHING`,
          [this.projectionId, this.newStatus.serialize()]
        );

        if (insertResult.rowCount === 0) {
          await client.query('ROLLBACK');
          return new Err(new OutOfSync());
        }
      } else {
        const updateResult = await client.query(
          `UPDATE projection_status
           SET status = $1
           WHERE projection_id = $2 AND status = $3`,
          [this.newStatus.serialize(), this.projectionId, this.originalStatus.serialize()]
        );

        if (updateResult.rowCount === 0) {
          await client.query('ROLLBACK');
          return new Err(new OutOfSync());
        }
      }

      for (const sqlMutation of this.sqlQueue) {
        const statement = sqlMutation.getStatement();
        await client.query(statement.sql, statement.params);
      }

      await client.query('COMMIT');

      return Ok.empty();
    } finally {
      client.release();
    }
  }
}

export { PostgresProjectionTransaction };
