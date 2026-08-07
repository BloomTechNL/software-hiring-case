import { fixedClock } from '@technical/clock';
import { assertOk } from '@technical/result-monad';
import { Temporal } from 'temporal-polyfill';
import { describe, expect, it } from 'vitest';

import { EventEnvelope, EventStore, SerializedEvent } from '../event-store/event-store';
import { EventStream } from '../event-store/event-stream';
import { InMemoryEventStore } from '../event-store/in-memory-event-store';
import { StreamPath } from '../event-store/stream-path';
import { Repository } from './repository';

describe('Repository', () => {
  it('create() returns a fresh EventStream with initial state and does not cache it', async () => {
    const eventStore = new InMemoryEventStore() as unknown as EventStore<number>;
    const repo = new Repository<string, number[], number>(
      eventStore,
      (id) => StreamPath.fromString(id),
      () => [],
      (state, envelope) => [...state, envelope.event],
      await fixedClock(Temporal.Instant.from('1970-01-01T08:00:00.000Z')),
      (x) => [x],
      (x) => [x]
    );

    const stream = await repo.create('stream-1');

    expect(stream).toBeInstanceOf(EventStream);
    expect(stream.getStreamPath().toString()).toBe('stream-1');
  });

  it('get() returns an EventStream and caches it for subsequent calls', async () => {
    const eventStore = new InMemoryEventStore() as unknown as EventStore<number>;
    const repo = new Repository<string, number[], number>(
      eventStore,
      (id) => StreamPath.fromString(id),
      () => [],
      (state, envelope) => [...state, envelope.event],
      await fixedClock(Temporal.Instant.from('1970-01-01T08:00:00.000Z')),
      (x) => [x],
      (x) => [x]
    );

    let first = await repo.get('my-stream');

    first = await first.addEvent(42);
    await repo.add(first);

    const second = await repo.get('my-stream');

    const stream2 = second;
    expect(stream2.currentState()).toEqual([42]);
    expect(stream2.getAddedEvents().length).toBe(0);
  });

  it('getUpToGlobalEventNumber() returns stream state up to global event number', async () => {
    const eventStore = new InMemoryEventStore() as unknown as EventStore<number>;
    const repo = new Repository<string, number[], number>(
      eventStore,
      (id) => StreamPath.fromString(id),
      () => [],
      appendFold,
      await fixedClock(Temporal.Instant.from('1970-01-01T08:00:00.000Z')),
      (serializedEvent) => {
        return [serializedEvent.payload.value as number];
      },
      formatNumberToSerializedEvent
    );
    const first = await repo.get('my-stream');

    const stream1 = first;
    const stream2 = await (await stream1.addEvent(1)).addEvent(2);
    assertOk(await repo.add(stream2));
    const resultStream = await repo.getUpToGlobalEventNumber('my-stream', 1n);

    expect(resultStream.currentState()).toEqual([1]);
  });
});

function appendFold(acc: number[], x: EventEnvelope<number>) {
  return [...acc, x.event];
}

function formatNumberToSerializedEvent(value: number): SerializedEvent[] {
  return [
    {
      eventType: 'hoobydooby',
      payload: { value },
    },
  ];
}
