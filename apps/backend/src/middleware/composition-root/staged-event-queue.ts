import { RequestScope } from '@technical/composition';
import { EventEnvelope, SerializedEvent } from '@technical/event-store';
import { Context } from '../context-provider';

export function stagedEventQueue(scope: RequestScope<Context>): EventEnvelope<SerializedEvent>[] {
  return scope.resolve(() => [], 'stagedEventQueue');
}
