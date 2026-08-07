import { assertErr } from '@technical/result-monad';
import { setTimeout } from 'node:timers/promises';
import { Pool } from 'pg';
import { Temporal } from 'temporal-polyfill';
import { SuiteCollector, afterEach, beforeEach, describe, expect, it } from 'vitest';

import { EventEnvelope, EventStore, SerializedEvent } from './event-store';
import { InMemoryEventStore } from './in-memory-event-store';
import { PostgresEventStore } from './postgres-event-store';
import { StreamPath } from './stream-path';

function randomEvent(
  eventNumber = 1,
  streamPath: StreamPath = StreamPath.fromString('internal/15'),
  eventType = 'basketCreated'
): EventEnvelope<SerializedEvent> {
  return {
    eventId: {
      eventStreamId: streamPath,
      eventNumber: eventNumber,
    },
    eventTime: Temporal.Instant.fromEpochMilliseconds(12345),
    event: {
      eventType,
      payload: {
        name: 'hoi',
      },
    },
  };
}

function createEventStoreTest(
  description: string,
  createStore: () => EventStore<SerializedEvent>,
  tearDown: () => Promise<void>
): SuiteCollector<object> {
  return describe(description, () => {
    let store: EventStore<SerializedEvent>;

    beforeEach(async () => {
      await tearDown();
      store = createStore();
    });

    afterEach(tearDown);

    it('should return no events before events are added', async () => {
      const result = await store.query({}, 1);
      const eventNumber = await store.getGlobalEventNumber();
      expect(result.length).toEqual(0);
      expect(eventNumber).toEqual(0n);
    });

    it('should return an added event', async () => {
      const event = randomEvent();
      await store.addEvents([event]);
      const result = await store.query({}, 1);
      expect(result[0]).toMatchObject(event);
    });

    it('should fail when trying to add events with duplicate event ID and number combinations', async () => {
      const events = [
        randomEvent(1, StreamPath.fromString('internal/15')),
        randomEvent(1, StreamPath.fromString('internal/15')),
      ];
      const result = await store.addEvents(events);
      assertErr(result);
    });

    it('should return many added events', async () => {
      const events = [randomEvent(), randomEvent(2), randomEvent(3)];
      await store.addEvents(events);

      const result = await store.query({}, 3);
      expect(result.length).toEqual(3);
    });

    it('should return increasing store timestamp', async () => {
      const events = [randomEvent(), randomEvent(2), randomEvent(3)];

      for (const event of events) {
        await store.addEvents([event]);
        await setTimeout(2);
      }

      const result = await store.query({}, 3);
      const globalNumber = await store.getGlobalEventNumber();
      expect(result[0].globalEventNumber).toBeLessThan(result[1].globalEventNumber);
      expect(result[1].globalEventNumber).toBeLessThan(result[2].globalEventNumber);
      expect(globalNumber).toEqual(3n);
    });

    it('should filter on event stream path', async () => {
      const events = [
        randomEvent(1, StreamPath.fromString('internal/5')),
        randomEvent(1, StreamPath.fromString('internal/20')),
        randomEvent(1, StreamPath.fromString('internal/32')),
        randomEvent(2, StreamPath.fromString('internal/20')),
        randomEvent(2, StreamPath.fromString('internal/32')),
      ];
      await store.addEvents(events);

      const result = await store.query(
        {
          eventStreamPath: StreamPath.fromString('internal/20'),
        },
        5
      );
      expect(result.length).toEqual(2);
      expect(result[0]).toMatchObject(events[1]);
    });

    it('should filter on event partial paths', async () => {
      const events = [
        randomEvent(1, StreamPath.fromString('internal/5')),
        randomEvent(2, StreamPath.fromString('external/20')),
        randomEvent(3, StreamPath.fromString('internal/hey/32')),
        randomEvent(4, StreamPath.fromString('internal/hey/20')),
        randomEvent(5, StreamPath.fromString('external')),
      ];
      await store.addEvents(events);

      const allResult = await store.query(
        {
          eventStreamPath: new StreamPath([]),
        },
        5
      );
      expect(allResult.length).toEqual(5);

      const onePartResult = await store.query(
        {
          eventStreamPath: StreamPath.fromString('external'),
        },
        5
      );
      expect(onePartResult.length).toEqual(2);

      const result = await store.query(
        {
          eventStreamPath: StreamPath.fromString('internal/hey'),
        },
        5
      );

      expect(result.length).toEqual(2);

      const partialResult = await store.query(
        {
          eventStreamPath: StreamPath.fromString('internal/h'),
        },
        5
      );

      expect(partialResult.length).toEqual(0);
    });

    it('should filter on multiple paths', async () => {
      const events = [
        randomEvent(1, StreamPath.fromString('internal/5')),
        randomEvent(2, StreamPath.fromString('external/20')),
        randomEvent(2, StreamPath.fromString('another/20')),
      ];
      await store.addEvents(events);

      const result = await store.query(
        {
          eventStreamPath: [StreamPath.fromString('internal'), StreamPath.fromString('external')],
        },
        5
      );

      expect(result.length).toEqual(2);
    });

    it('should filter on event type', async () => {
      const events = [
        randomEvent(1, StreamPath.fromString('a')),
        randomEvent(2, StreamPath.fromString('a'), 'other-type'),
        randomEvent(3, StreamPath.fromString('a')),
        randomEvent(4, StreamPath.fromString('a'), 'other-type'),
        randomEvent(5, StreamPath.fromString('a')),
      ];
      await store.addEvents(events);

      const result = await store.query(
        {
          eventType: 'other-type',
        },
        3
      );

      expect(result.length).toEqual(2);
      expect(result[0]).toMatchObject(events[1]);
      expect(result[1]).toMatchObject(events[3]);
    });

    it('should respect the maxNumberOfRecords filter', async () => {
      const eventHead = [randomEvent(1), randomEvent(2)];
      const eventTail = [randomEvent(3), randomEvent(4)];
      const events = [...eventHead, ...eventTail];
      await store.addEvents(events);

      const result = await store.query({}, eventHead.length);

      expect(result.length).toEqual(eventHead.length);
      expect(result[0]).toMatchObject(eventHead[0]);
      expect(result[1]).toMatchObject(eventHead[1]);
    });

    it('should respect the upToGlobalEventNumber filter', async () => {
      const eventHead = [randomEvent(1), randomEvent(2)];
      const eventTail = [randomEvent(3), randomEvent(4)];
      const events = [...eventHead, ...eventTail];
      await store.addEvents(events);

      const result = await store.query(
        {
          upToGlobalEventNumber: 2n,
        },
        4
      );

      expect(result.length).toEqual(eventHead.length);
      expect(result[0]).toMatchObject(eventHead[0]);
      expect(result[1]).toMatchObject(eventHead[1]);
    });

    it('should filter from global event number', async () => {
      const events = [randomEvent(1), randomEvent(2), randomEvent(3)];
      for (const event of events) {
        await store.addEvents([event]);
      }

      const storedEvents = await store.query({}, 10);

      const secondEventNumber = storedEvents[1].globalEventNumber;
      const result = await store.query(
        {
          fromGlobalEventNumber: secondEventNumber,
        },
        3
      );

      expect(result.length).toEqual(2);
      expect(result[0]).toEqual({
        globalEventNumber: storedEvents[1].globalEventNumber,
        ...events[1],
      });
      expect(result[1]).toEqual({
        globalEventNumber: storedEvents[2].globalEventNumber,
        ...events[2],
      });
    });
  });
}

createEventStoreTest(
  'InMemoryEventStore',
  () => new InMemoryEventStore(),
  async () => {}
);

createEventStoreTest(
  'PostgresEventStore [integration]',
  () => {
    PostgresEventStore.ensuredTables = [];
    return new PostgresEventStore(
      Promise.resolve(
        new Pool({ connectionString: 'postgresql://guest:guest@localhost:5432/guest' })
      ),
      'event_store'
    );
  },
  async () => {
    const pool = new Pool({ connectionString: 'postgresql://guest:guest@localhost:5432/guest' });
    try {
      await pool.query('DROP TABLE IF EXISTS event_store');
    } finally {
      await pool.end();
    }
  }
);
