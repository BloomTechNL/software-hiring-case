import { EventFilter, EventId, EventStore, StoredEvent } from './event-store';

interface FoldResult<V> {
  value: V;
  lastEvent: {
    id: EventId;
  } | null;
}

class EventStoreFolder<T> {
  constructor(private readonly eventStore: EventStore<T>) {}

  async fold<S>(
    eventFilter: EventFilter,
    initialState: S,
    fn: (state: S, event: StoredEvent<T>) => S,
  ): Promise<FoldResult<S>> {
    let events: StoredEvent<T>[] = [];
    let fromGlobalEventNumber = eventFilter.fromGlobalEventNumber
      ? eventFilter.fromGlobalEventNumber
      : 0n;
    let result: FoldResult<S> = {
      value: initialState,
      lastEvent: null,
    };

    while (true) {
      if (events.length === 0) {
        const newEventsResult = await this.eventStore.query(
          { ...eventFilter, fromGlobalEventNumber: fromGlobalEventNumber },
          100,
        );
        events = newEventsResult;
      }
      const event = events.shift();
      if (!event) {
        return result;
      }
      result = {
        value: fn(result.value, event),
        lastEvent: { id: event.eventId },
      };
      fromGlobalEventNumber = event.globalEventNumber + 1n;
    }
  }
}

export { EventStoreFolder };
