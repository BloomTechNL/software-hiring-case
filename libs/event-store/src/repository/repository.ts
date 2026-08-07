import { Clock } from '@technical/clock';

import { EventEnvelope, EventStore } from '../event-store/event-store';
import { EventStoreFolder } from '../event-store/event-store-folder';
import { EventStream } from '../event-store/event-stream';
import { StreamPath } from '../event-store/stream-path';

class Repository<IdentityType, T, DomainEventType> {
  private readonly streams: Record<string, EventStream<DomainEventType, T>>;

  constructor(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    private readonly eventStore: EventStore<any>,
    private readonly idParse: (id: IdentityType) => StreamPath,
    private readonly initialState: (id: IdentityType) => T,
    private readonly fold: (state: T, envelope: EventEnvelope<DomainEventType>) => T,
    private readonly clock: Clock,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    private readonly deserialize: (event: any) => DomainEventType[],
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    private readonly serialize: (domainEvent: DomainEventType) => any[]
  ) {
    this.streams = {};
  }

  async get(id: IdentityType): Promise<EventStream<DomainEventType, T>> {
    const streamPath = this.idParse(id);

    if (streamPath.toString() in this.streams) {
      return this.streams[streamPath.toString()]!;
    }

    const eventNumber = await this.eventStore.getGlobalEventNumber();

    const result = await this.getUpToGlobalEventNumber(id, eventNumber);

    this.streams[streamPath.toString()] = result;

    return result;
  }

  async getUpToGlobalEventNumber(
    id: IdentityType,
    globalEventNumber: bigint
  ): Promise<EventStream<DomainEventType, T>> {
    const streamPath = this.idParse(id);

    const folder = new EventStoreFolder(this.eventStore);

    const foldResult = await folder.fold(
      {
        upToGlobalEventNumber: globalEventNumber,
        eventStreamPath: streamPath,
      },
      this.initialState(id),
      (state, envelope) =>
        this.deserialize(envelope.event)
          .map((event) => ({ ...envelope, event }))
          .reduce(this.fold, state)
    );

    return new EventStream<DomainEventType, T>(
      streamPath,
      foldResult.value,
      this.fold,
      foldResult.lastEvent ? foldResult.lastEvent.id.eventNumber : 0,
      [],
      await this.clock.now()
    );
  }

  async create(id: IdentityType): Promise<EventStream<DomainEventType, T>> {
    const streamPath = this.idParse(id);

    return new EventStream<DomainEventType, T>(
      streamPath,
      this.initialState(id),
      this.fold,
      0,
      [],
      await this.clock.now()
    );
  }

  async add(eventStream: EventStream<DomainEventType, T>) {
    this.streams[eventStream.getStreamPath().toString()] = eventStream.removeAddedEvents();
    const domainEvents = eventStream.getAddedEvents();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const events: EventEnvelope<any>[] = domainEvents.flatMap((envelope) =>
      this.serialize(envelope.event).map((event) => ({ ...envelope, event }))
    );
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (await this.eventStore.addEvents(events)).errMap((_: any) => 'AddEventError');
  }

  async getMany(ids: IdentityType[]): Promise<EventStream<DomainEventType, T>[]> {
    return Promise.all(ids.map((id) => this.get(id)));
  }
}

class DoesNotExist {}

export { Repository, DoesNotExist };
