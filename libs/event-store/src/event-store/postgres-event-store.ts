import { Err, Ok, Result } from '@technical/result-monad';
import { JSONObject } from '@technical/types';
import { DatabaseError, Pool } from 'pg';
import { Temporal } from 'temporal-polyfill';

import {
  EventAlreadyExistsError,
  EventEnvelope,
  EventFilter,
  EventStore,
  SerializedEvent,
  StoredEvent,
} from './event-store';
import { isDuplicateError } from './postgres-errors';
import { StreamPath } from './stream-path';

class PostgresEventStore implements EventStore<SerializedEvent> {
  public static ensuredTables: string[] = [];

  public constructor(
    private readonly pool: Promise<Pool>,
    private readonly tableName = 'event_store'
  ) {}

  private async ensureTableExists() {
    if (PostgresEventStore.ensuredTables.includes(this.tableName)) {
      return;
    }
    const pool = await this.pool;
    try {
      await pool.query(`
      CREATE TABLE IF NOT EXISTS ${this.tableName} (
        global_event_number BIGSERIAL PRIMARY KEY,
        event_stream_id TEXT NOT NULL,
        event_number INTEGER NOT NULL,
        event_time BIGINT NOT NULL,
        event_type TEXT NOT NULL,
        payload JSONB NOT NULL,
        UNIQUE (event_stream_id, event_number)
      );
    `);
    } catch (error: unknown) {
      if (!isDuplicateError(error)) {
        throw error;
      }
    }

    try {
      await pool.query(
        `CREATE INDEX IF NOT EXISTS ${this.tableName}_stream_hierarchy ON ${this.tableName} (event_stream_id text_pattern_ops, global_event_number);`
      );
    } catch (error: unknown) {
      if (!isDuplicateError(error)) {
        throw error;
      }
    }
    PostgresEventStore.ensuredTables.push(this.tableName);
  }

  async addEvents(
    events: EventEnvelope<SerializedEvent>[]
  ): Promise<Result<void, EventAlreadyExistsError>> {
    const pool = await this.pool;
    await this.ensureTableExists();
    const client = await pool.connect();

    try {
      await client.query('BEGIN');
      await client.query(`LOCK TABLE ${this.tableName} IN EXCLUSIVE MODE`);

      const insertText = `
      INSERT INTO ${this.tableName} (
        event_stream_id,
        event_number,
        event_time,
        event_type,
        payload
      ) VALUES ($1, $2, $3, $4, $5)
    `;

      for (const event of events) {
        await client.query(insertText, [
          event.eventId.eventStreamId.toString(),
          event.eventId.eventNumber,
          event.eventTime.epochMilliseconds,
          event.event.eventType,
          JSON.stringify(event.event.payload),
        ]);
      }

      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      if (error instanceof DatabaseError && error.code === '23505') {
        return new Err<void, EventAlreadyExistsError>({
          message: 'Combination of event stream ID and event number already exists',
        });
      }
      throw error;
    } finally {
      client.release();
    }

    return Ok.empty();
  }

  async query(
    filter: EventFilter,
    maxNumberOfEvents: number
  ): Promise<StoredEvent<SerializedEvent>[]> {
    await this.ensureTableExists();
    const pool = await this.pool;

    const { query, parameters } = this.createQuery(filter, maxNumberOfEvents);
    const result = await pool.query(query, parameters);
    const rows = result.rows as StoredEventSQL[];

    return rows.map((row) => ({
      eventId: {
        eventStreamId: StreamPath.fromString(row.event_stream_id),
        eventNumber: row.event_number,
      },
      eventTime: Temporal.Instant.fromEpochMilliseconds(Number(row.event_time)),
      globalEventNumber: BigInt(row.global_event_number),
      event: {
        eventType: row.event_type,
        payload: row.payload,
      },
    }));
  }

  async getGlobalEventNumber(): Promise<bigint> {
    await this.ensureTableExists();
    const pool = await this.pool;
    const res = await pool.query<{ max: string | number | null }>(
      `SELECT MAX(global_event_number) as max FROM ${this.tableName}`
    );
    const max = res.rows[0]?.max;
    const value =
      max === null || max === undefined ? 0n : typeof max === 'number' ? BigInt(max) : BigInt(max);
    return value;
  }

  private createQuery(
    filter: EventFilter,
    maxNumberOfEvents: number
  ): { query: string; parameters: BindParameters } {
    let query = `SELECT * FROM ${this.tableName}`;
    const parameters: BindParameters = [];
    const conditions: string[] = [];

    if (
      filter.eventStreamPath &&
      !Array.isArray(filter.eventStreamPath) &&
      filter.eventStreamPath.toString() !== ''
    ) {
      conditions.push(
        `(event_stream_id = $${parameters.length + 1} OR event_stream_id LIKE $${parameters.length + 2})`
      );
      parameters.push(filter.eventStreamPath.toString());
      parameters.push(filter.eventStreamPath.toString() + '/%');
    }

    if (
      filter.eventStreamPath &&
      Array.isArray(filter.eventStreamPath) &&
      filter.eventStreamPath.length > 0
    ) {
      const nonEmptyPaths = filter.eventStreamPath.filter((path) => path.toString() !== '');
      if (nonEmptyPaths.length > 0) {
        const subConditions: string[] = [];
        nonEmptyPaths.forEach((path) => {
          subConditions.push(
            `(event_stream_id = $${parameters.length + 1} OR event_stream_id LIKE $${parameters.length + 2})`
          );
          parameters.push(path.toString());
          parameters.push(path.toString() + '/%');
        });
        conditions.push(`( ${subConditions.join(' OR ')} )`);
      }
    }

    if (filter.eventType) {
      conditions.push(`event_type = $${parameters.length + 1}`);
      parameters.push(filter.eventType);
    }

    if (filter.fromGlobalEventNumber) {
      conditions.push(`global_event_number >= $${parameters.length + 1}`);
      parameters.push(filter.fromGlobalEventNumber.toString());
    }

    if (filter.upToGlobalEventNumber) {
      conditions.push(`global_event_number <= $${parameters.length + 1}`);
      parameters.push(filter.upToGlobalEventNumber.toString());
    }

    if (conditions.length > 0) {
      query += ' WHERE ' + conditions.join(' AND ');
    }

    query += ` ORDER BY global_event_number ASC LIMIT $${parameters.length + 1}`;
    parameters.push(maxNumberOfEvents);

    return { query, parameters };
  }
}

interface StoredEventSQL {
  event_stream_id: string;
  event_number: number;
  event_time: string | number;
  event_type: string;
  payload: JSONObject;
  global_event_number: bigint;
}

type BindParameters = (string | number)[];

export { PostgresEventStore };
