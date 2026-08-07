import { Result } from '@technical/result-monad';
import { JSONObject } from '@technical/types';
import { Temporal } from 'temporal-polyfill';

import { StreamPath } from './stream-path';

interface EventId {
  eventStreamId: StreamPath;
  eventNumber: number;
}

interface SerializedEvent {
  eventType: string;
  payload: JSONObject;
}

interface EventEnvelope<T> {
  eventId: EventId;
  eventTime: Temporal.Instant;
  event: T;
}

type StoredEvent<T> = EventEnvelope<T> & {
  globalEventNumber: bigint;
};

interface EventFilter {
  eventStreamPath?: StreamPath | StreamPath[];
  eventType?: string;
  fromGlobalEventNumber?: bigint;
  upToGlobalEventNumber?: bigint;
}

class EventAlreadyExistsError {}

interface EventStore<T> {
  addEvents(events: EventEnvelope<T>[]): Promise<Result<void, EventAlreadyExistsError>>;
  query(filter: EventFilter, maxNumberOfEvents: number): Promise<StoredEvent<T>[]>;
  getGlobalEventNumber(): Promise<bigint>;
}

export { EventAlreadyExistsError };
export type { EventEnvelope, EventFilter, EventId, EventStore, StoredEvent, SerializedEvent };
