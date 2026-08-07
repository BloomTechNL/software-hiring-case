import { JSONObject } from '@technical/types';
import { Pool } from 'pg';

import { isDuplicateError } from '../event-store/postgres-errors';
import { Table } from '../table';
import { PostgresProjectionTransaction } from './postgres-projection-transaction';
import { ProjectionTrackStatus } from './projection-track-status';
import { ProjectionTransaction, ProjectionTransactionFactory } from './projection-transaction';

function pgColDefinition(type: 'TEXT' | 'BOOLEAN' | 'INTEGER' | 'BIGINTEGER' | 'JSON') {
  if (type === 'JSON') {
    return 'JSONB';
  }
  if (type === 'BIGINTEGER') {
    return 'BIGINT';
  }
  return type;
}

class PostgresProjectionTransactionFactory<
  T extends JSONObject,
> implements ProjectionTransactionFactory<T> {
  public static createdTables: string[] = [];

  constructor(
    private readonly pool: Promise<Pool>,
    private readonly projectionId: string,
    private readonly table: Table<T>
  ) {}

  private async ensureMetaTable() {
    if (PostgresProjectionTransactionFactory.createdTables.includes('projection_status')) {
      return;
    }

    const pool = await this.pool;
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(
        `CREATE TABLE IF NOT EXISTS projection_status (
          projection_id TEXT PRIMARY KEY,
          status JSONB
        )`
      );
      await client.query('COMMIT');
    } catch (error: unknown) {
      await client.query('ROLLBACK');
      if (!isDuplicateError(error)) {
        throw error;
      }
    } finally {
      client.release();
    }
    PostgresProjectionTransactionFactory.createdTables.push('projection_status');
  }

  private async ensureProjectionTable() {
    if (PostgresProjectionTransactionFactory.createdTables.includes(this.projectionId)) {
      return;
    }
    const columnsSql = Object.entries(this.table.columns)
      .map(
        ([colName, colDefinition]) =>
          `${colName} ${pgColDefinition(colDefinition.type)} ${colDefinition.primaryKey ? 'PRIMARY KEY' : ''}`
      )
      .join(', ');

    const pool = await this.pool;
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(`CREATE TABLE IF NOT EXISTS ${this.projectionId} (${columnsSql})`);
      await client.query('COMMIT');
    } catch (error: unknown) {
      await client.query('ROLLBACK');
      if (!isDuplicateError(error)) {
        throw error;
      }
    } finally {
      client.release();
    }

    PostgresProjectionTransactionFactory.createdTables.push(this.projectionId);
  }

  private async getCurrentStatus(): Promise<ProjectionTrackStatus> {
    const pool = await this.pool;
    const res = await pool.query<{ status: JSONObject }>(
      'SELECT status FROM projection_status WHERE projection_id = $1',
      [this.projectionId]
    );

    if (res.rowCount === 0) {
      return ProjectionTrackStatus.new();
    }

    if (!res.rows[0]) throw new Error();
    return ProjectionTrackStatus.deserialize(res.rows[0].status);
  }

  async create(): Promise<ProjectionTransaction<T>> {
    await this.ensureMetaTable();
    await this.ensureProjectionTable();
    const status = await this.getCurrentStatus();

    return new PostgresProjectionTransaction<T>(this.pool, this.projectionId, this.table, status);
  }
}

export { PostgresProjectionTransactionFactory };
