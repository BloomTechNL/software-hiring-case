import { Temporal } from 'temporal-polyfill';

import { EventEnvelope } from './event-store';
import { StreamPath } from './stream-path';

class EventStream<Event, State> {
  constructor(
    private readonly streamPath: StreamPath,
    private readonly snapshot: State,
    private readonly fold: (state: State, envelope: EventEnvelope<Event>) => State,
    private readonly snapshotEventNumber: number,
    private readonly addedEvents: EventEnvelope<Event>[],
    private readonly timeStamp: Temporal.Instant,
  ) {}

  getStreamPath(): StreamPath {
    return this.streamPath;
  }

  addEvent(event: Event): EventStream<Event, State> {
    const eventEnvelope: EventEnvelope<Event> = {
      eventId: {
        eventStreamId: this.streamPath,
        eventNumber: this.snapshotEventNumber + this.addedEvents.length + 1,
      },
      eventTime: this.timeStamp,
      event,
    };

    return new EventStream<Event, State>(
      this.streamPath,
      this.snapshot,
      this.fold,
      this.snapshotEventNumber,
      [...this.addedEvents, eventEnvelope],
      this.timeStamp,
    );
  }

  getAddedEvents(): EventEnvelope<Event>[] {
    return this.addedEvents;
  }

  currentState(): State {
    return [...this.addedEvents].reduce(this.fold, this.snapshot);
  }

  removeAddedEvents(): EventStream<Event, State> {
    return new EventStream<Event, State>(
      this.streamPath,
      this.currentState(),
      this.fold,
      this.snapshotEventNumber + this.addedEvents.length,
      [],
      this.timeStamp,
    );
  }
}

export { EventStream };
