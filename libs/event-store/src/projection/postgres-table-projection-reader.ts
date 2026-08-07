import { JSONObject } from '@technical/types';
import { Pool } from 'pg';

import { Table } from '../table';
import { ArrayFilter, Ordering, RangeFilter, StringFilter, WhereClause } from '../table';
import { valueMap } from './postgres-sql-mutation';

class PostgresTableProjectionReader<RecordType extends JSONObject> {
  constructor(
    private readonly pool: Promise<Pool>,
    private readonly projectionId: string,
    private readonly table: Table<RecordType>
  ) {}

  async query(
    where: WhereClause<RecordType>,
    pagination?: { limit: number; offset?: number },
    ordering?: Ordering<RecordType>
  ): Promise<RecordType[]> {
    const pool = await this.pool;
    const client = await pool.connect();
    try {
      const clauses: string[] = [];
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const params: any[] = [];

      let paramIndex = 1;
      for (const [key, value] of Object.entries(where)) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        if (typeof value === 'object' && value !== null && 'containsCI' in (value as any)) {
          clauses.push(`${key} ILIKE $${paramIndex++}`);
          params.push(`%${(value as StringFilter).containsCI ?? ''}%`);
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
        } else if (typeof value === 'object' && value !== null && 'contains' in (value as any)) {
          clauses.push(`${key} LIKE $${paramIndex++}`);
          params.push(`%${(value as { contains?: string }).contains ?? ''}%`);
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
        } else if (typeof value === 'object' && value !== null && 'containsAll' in (value as any)) {
          (value as StringFilter).containsAll?.forEach((value) => {
            clauses.push(`${key} LIKE $${paramIndex++}`);
            params.push(`%${value}%`);
          });
        } else if (
          typeof value === 'object' &&
          value !== null &&
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          'containsElement' in (value as any)
        ) {
          if (Number.isInteger((value as ArrayFilter).containsElement)) {
            clauses.push(`${key} @> to_jsonb(ARRAY[$${paramIndex++}]::int[])`);
          } else {
            clauses.push(`${key} @> to_jsonb(ARRAY[$${paramIndex++}]::text[])`);
          }
          params.push((value as ArrayFilter).containsElement);
        } else if (
          typeof value === 'object' &&
          value !== null &&
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          'notEmpty' in (value as any) &&
          (value as ArrayFilter).notEmpty === true
        ) {
          clauses.push(`jsonb_array_length(${key}) > 0`);
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
        } else if (typeof value === 'object' && value !== null && 'key' in (value as any)) {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          clauses.push(`${key} ->> '${(value as any).key}' = $${paramIndex++} `);
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          params.push((value as any).value);
        } else if (
          typeof value === 'object' &&
          value !== null &&
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          ('gte' in (value as any) ||
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            'lte' in (value as any) ||
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            'gt' in (value as any) ||
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            'lt' in (value as any))
        ) {
          const rangeFilter = value as RangeFilter;
          if (rangeFilter.gte !== undefined) {
            clauses.push(`${key} >= $${paramIndex++}`);
            params.push(valueMap(rangeFilter.gte));
          }
          if (rangeFilter.lte !== undefined) {
            clauses.push(`${key} <= $${paramIndex++}`);
            params.push(valueMap(rangeFilter.lte));
          }
          if (rangeFilter.gt !== undefined) {
            clauses.push(`${key} > $${paramIndex++}`);
            params.push(valueMap(rangeFilter.gt));
          }
          if (rangeFilter.lt !== undefined) {
            clauses.push(`${key} < $${paramIndex++}`);
            params.push(valueMap(rangeFilter.lt));
          }
        } else if (Array.isArray(value)) {
          if (value.length === 0) {
            clauses.push('1=0');
          } else {
            clauses.push(value.map(() => `${key} = $${paramIndex++}`).join(' OR '));
            params.push(...value.map(valueMap));
          }
        } else {
          clauses.push(`${key} = $${paramIndex++}`);
          params.push(valueMap(value));
        }
      }

      const whereClause =
        clauses.length > 0 ? `WHERE ${clauses.map((x) => `(${x})`).join(' AND ')}` : '';
      const orderSql = ordering ? `ORDER BY ${ordering.key} ${ordering.direction}` : '';

      const limitSql = pagination?.limit ? `LIMIT ${pagination.limit}` : '';
      const offsetSql =
        pagination?.limit && pagination?.offset ? `OFFSET ${pagination.offset}` : '';

      const sql = `SELECT * FROM ${this.projectionId} ${whereClause} ${orderSql} ${limitSql} ${offsetSql}`;

      const res = await client.query(sql, params);
      return res.rows.map((row) => {
        const acc: Partial<RecordType> = {};

        for (const col of Object.keys(this.table.columns) as (keyof RecordType)[]) {
          if (this.table.columns[col].type === 'BIGINTEGER') {
            acc[col] = parseInt(row[col.toString().toLowerCase()]) as RecordType[typeof col];
          } else {
            acc[col] = row[col.toString().toLowerCase()] as RecordType[typeof col];
          }
        }

        return acc as RecordType;
      });
    } finally {
      client.release();
    }
  }
}

export { PostgresTableProjectionReader };
