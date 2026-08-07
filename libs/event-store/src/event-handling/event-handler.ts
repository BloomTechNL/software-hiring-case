import { EventEnvelope } from '../event-store/event-store';

export interface EventHandler<E> {
  handle(event: EventEnvelope<E>): Promise<void>;
}
