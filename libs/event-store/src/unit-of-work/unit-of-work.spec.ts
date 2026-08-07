import { Missing, Optional, Present } from '@technical/optional-monad';
import { Temporal } from 'temporal-polyfill';
import { beforeEach, describe, expect, it } from 'vitest';

import { EventHandler } from '../event-handling/event-handler';
import { EventHandlerRouter } from '../event-handling/event-handler-router';
import { EventEnvelope, EventStore, SerializedEvent } from '../event-store/event-store';
import { InMemoryEventStore } from '../event-store/in-memory-event-store';
import { StagingEventStore } from '../event-store/staging-event-store';
import { StreamPath } from '../event-store/stream-path';
import { UnitOfWork } from './unit-of-work';

class TestHandler implements EventHandler<SerializedEvent> {
  public handledEvent: boolean;

  constructor(
    private readonly eventTypeToHandle: string,
    private readonly eventStore: EventStore<SerializedEvent>,
    private readonly eventTypeToEmit: Optional<string>
  ) {
    this.handledEvent = false;
  }
  async handle(event: EventEnvelope<SerializedEvent>): Promise<void> {
    if (event.event.eventType !== this.eventTypeToHandle) {
      return;
    }
    this.handledEvent = true;
    if (!this.eventTypeToEmit.isPresent()) return;

    await this.eventStore.addEvents([createEventOfType(this.eventTypeToEmit.value)]);
  }
}

function createEventOfType(type: string) {
  return {
    eventId: {
      eventStreamId: new StreamPath(['my', 'streampath']),
      eventNumber: Math.floor(Math.random() * 1000),
    },
    eventTime: Temporal.Instant.fromEpochMilliseconds(0),
    event: { eventType: type, payload: {} },
  };
}

describe('Unit of work', () => {
  let store: EventStore<SerializedEvent>;
  let stagingStore: StagingEventStore;
  let eventCollection: EventEnvelope<SerializedEvent>[];
  let uow: UnitOfWork<unknown>;
  let firstHandler: TestHandler;
  let finalHandler: TestHandler;

  beforeEach(() => {
    store = new InMemoryEventStore();
    eventCollection = [];
    stagingStore = new StagingEventStore(store, eventCollection);
    firstHandler = new TestHandler('firstEventType', stagingStore, new Present('finalEventType'));
    finalHandler = new TestHandler('finalEventType', stagingStore, new Missing());
  });

  it('should handle cascading events', async () => {
    uow = new UnitOfWork(
      store,
      new EventHandlerRouter([
        { streamPaths: [StreamPath.fromString('')], handler: firstHandler },
        { streamPaths: [StreamPath.fromString('')], handler: finalHandler },
      ]),
      eventCollection,
      []
    );
    await stagingStore.addEvents([createEventOfType('firstEventType')]);
    await uow.commit();
    expect(finalHandler.handledEvent).toBeTruthy();
  });

  it('should suppress errors from after commit actions, but perform other actions anyway', async () => {
    const afterCommitSpy: string[] = [];
    uow = new UnitOfWork(
      store,
      new EventHandlerRouter([
        { streamPaths: [StreamPath.fromString('')], handler: firstHandler },
        { streamPaths: [StreamPath.fromString('')], handler: finalHandler },
      ]),
      eventCollection,
      [
        async () => {
          throw new Error('oops');
        },
        async () => {
          afterCommitSpy.push('handled');
        },
      ]
    );
    await stagingStore.addEvents([createEventOfType('firstEventType')]);
    await uow.commit();
    expect(finalHandler.handledEvent).toBeTruthy();
    expect(afterCommitSpy.includes('handled')).toBeTruthy();
  });
});
