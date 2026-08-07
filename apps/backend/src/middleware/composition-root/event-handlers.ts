import { RequestScope } from '@technical/composition';
import { EventHandler, SerializedEvent, EventHandlerRouter } from '@technical/event-store';
import { Context } from '../context-provider';

export function eventHandlers(scope: RequestScope<Context>): EventHandler<SerializedEvent> {
  return scope.resolve(() => new EventHandlerRouter([]));
}
