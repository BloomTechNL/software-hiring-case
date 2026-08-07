import { Ok, Result } from '@technical/result-monad';

import {
  EventAlreadyExistsError,
  EventEnvelope,
  EventFilter,
  EventStore,
  SerializedEvent,
  StoredEvent,
} from './event-store';

export class StagingEventStore implements EventStore<SerializedEvent> {
  constructor(
    private readonly eventStore: EventStore<SerializedEvent>,
    private readonly stagedEventQueue: EventEnvelope<SerializedEvent>[]
  ) {}

  async addEvents(
    events: EventEnvelope<SerializedEvent>[]
  ): Promise<Result<void, EventAlreadyExistsError>> {
    this.stagedEventQueue.push(...events);
    return Ok.empty();
  }

  async query(
    filter: EventFilter,
    maxNumberOfEvents: number
  ): Promise<StoredEvent<SerializedEvent>[]> {
    return await this.eventStore.query(filter, maxNumberOfEvents);
  }

  async getGlobalEventNumber(): Promise<bigint> {
    return await this.eventStore.getGlobalEventNumber();
  }
}
