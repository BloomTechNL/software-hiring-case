import { RequestScope } from '@technical/composition';
import { Context } from '../context-provider';
import { SerializedEvent, UnitOfWork } from '@technical/event-store';
import { organisatieDatabaseEventStore } from './organisatie-database-event-store';
import { stagedEventQueue } from './staged-event-queue';
import { eventHandlers } from './event-handlers';

export function stagedAfterCommitActions(scope: RequestScope<Context>) {
  return scope.resolve(() => [], 'stagedAfterCommitActions');
}

export function unitOfWork(scope: RequestScope<Context>): UnitOfWork<SerializedEvent> {
  return scope.resolve(() => {
    return new UnitOfWork(
      organisatieDatabaseEventStore(scope),
      eventHandlers(scope),
      stagedEventQueue(scope),
      stagedAfterCommitActions(scope)
    );
  });
}
