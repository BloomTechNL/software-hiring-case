import { Err, Ok, Result } from '@technical/result-monad';

import {
  EventAlreadyExistsError,
  EventEnvelope,
  EventFilter,
  EventStore,
  SerializedEvent,
  StoredEvent,
} from './event-store';

class InMemoryEventStore<EventType extends SerializedEvent> implements EventStore<EventType> {
  private events: StoredEvent<EventType>[] = [];
  private nextGlobalEventNumber = 1n;

  async addEvents(
    events: EventEnvelope<EventType>[]
  ): Promise<Result<void, EventAlreadyExistsError>> {
    // Check for duplicates within the new events and existing events
    for (const event of events) {
      const duplicate = this.events.find(
        (stored) =>
          stored.eventId.eventStreamId.equals(event.eventId.eventStreamId) &&
          stored.eventId.eventNumber === event.eventId.eventNumber
      );

      if (duplicate) {
        return new Err<void, EventAlreadyExistsError>({
          message: `Event already exists: ${event.eventId.eventStreamId.toString()}:${event.eventId.eventNumber}`,
        });
      }
    }

    // Check for duplicates within the batch itself
    const eventKeys = new Set<string>();
    for (const event of events) {
      const key = `${event.eventId.eventStreamId.toString()}:${event.eventId.eventNumber}`;
      if (eventKeys.has(key)) {
        return new Err<void, EventAlreadyExistsError>({
          message: `Duplicate event in batch: ${key}`,
        });
      }
      eventKeys.add(key);
    }

    // Add events with global event numbers
    for (const event of events) {
      this.events.push({
        ...event,
        globalEventNumber: this.nextGlobalEventNumber++,
      });
    }

    return new Ok(undefined);
  }

  async query(filter: EventFilter, maxNumberOfEvents: number): Promise<StoredEvent<EventType>[]> {
    let filtered = [...this.events];

    // Filter by event stream path
    if (filter.eventStreamPath) {
      const paths = Array.isArray(filter.eventStreamPath)
        ? filter.eventStreamPath
        : [filter.eventStreamPath];

      if (paths.length > 0 && !paths.every((p) => p.toString() === '')) {
        filtered = filtered.filter((event) => {
          return paths.some((path) => {
            if (path.toString() === '') {
              return true;
            }
            return event.eventId.eventStreamId.isPartOf(path);
          });
        });
      }
    }

    // Filter by event type
    if (filter.eventType) {
      filtered = filtered.filter((event) => event.event.eventType === filter.eventType);
    }

    // Filter by global event number range
    if (filter.fromGlobalEventNumber !== undefined) {
      filtered = filtered.filter(
        (event) => event.globalEventNumber >= filter.fromGlobalEventNumber!
      );
    }

    if (filter.upToGlobalEventNumber !== undefined) {
      filtered = filtered.filter(
        (event) => event.globalEventNumber <= filter.upToGlobalEventNumber!
      );
    }

    // Limit results
    return filtered.slice(0, maxNumberOfEvents);
  }

  async getGlobalEventNumber(): Promise<bigint> {
    return this.nextGlobalEventNumber - 1n;
  }
}

export { InMemoryEventStore };
