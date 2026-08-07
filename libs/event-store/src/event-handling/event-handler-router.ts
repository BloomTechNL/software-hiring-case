import { EventEnvelope } from '../event-store/event-store';
import { StreamPath } from '../event-store/stream-path';
import { EventHandler } from './event-handler';

export type EventHandlerRegistry = {
  streamPaths: StreamPath[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  handler: EventHandler<any>;
};

export class EventHandlerRouter<E> implements EventHandler<E> {
  constructor(private readonly registries: EventHandlerRegistry[]) {}

  async handle(event: EventEnvelope<E>): Promise<void> {
    for (const registry of this.registries) {
      if (registry.streamPaths.some((path) => event.eventId.eventStreamId.isPartOf(path))) {
        await registry.handler.handle(event);
      }
    }
  }
}
