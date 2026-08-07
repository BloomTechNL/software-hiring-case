import { SystemClock } from '@technical/clock';
import { Pool } from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { PostgresEventStore } from './postgres-event-store';
import { StreamPath } from './stream-path';

describe('PostgresEventStore concurrency [integration]', () => {
  let pool: Pool;
  let store: PostgresEventStore;
  const tableName = 'another_event_store';

  beforeAll(async () => {
    pool = new Pool({
      connectionString: process.env.TEST_DB_URL || 'postgresql://guest:guest@localhost:5432/guest',
    });
    store = new PostgresEventStore(
      Promise.resolve(
        new Pool({
          connectionString:
            process.env.TEST_DB_URL || 'postgresql://guest:guest@localhost:5432/guest',
        })
      ),
      tableName
    );
    await pool.query(`DROP TABLE IF EXISTS ${tableName}`);
  });

  beforeEach(() => (PostgresEventStore.ensuredTables = []));

  afterAll(async () => {
    await pool.end();
  });

  it('should commit events concurrently without gaps in global_event_number', async () => {
    const NUM_WRITERS = 1000;
    const EVENTS_PER_WRITER = 3;

    const makeEvents = async (writer: number) => {
      const clock = new SystemClock();

      return Promise.all(
        Array.from({ length: EVENTS_PER_WRITER }, async (_, i) => ({
          eventId: {
            eventStreamId: StreamPath.fromString(`stream-${writer}`),
            eventNumber: i + 1,
          },
          eventTime: await clock.now(),
          event: {
            eventType: `writer-${writer}`,
            payload: { i },
          },
        }))
      );
    };

    await store.addEvents(await makeEvents(1));

    await Promise.all(
      Array.from({ length: NUM_WRITERS }, async (_, w) => {
        const events = await makeEvents(w);
        return store.addEvents(events);
      })
    );

    const result = await store.query({}, NUM_WRITERS * EVENTS_PER_WRITER);
    expect(result.length).toBe(NUM_WRITERS * EVENTS_PER_WRITER);
  });
});
