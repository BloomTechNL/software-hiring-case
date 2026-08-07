import { EventEnvelope } from '../event-store/event-store';
import { EventHandler } from './event-handler';

export class NullEventHandler<E> implements EventHandler<E> {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  async handle(event: EventEnvelope<E>): Promise<void> {
    return undefined;
  }
}
