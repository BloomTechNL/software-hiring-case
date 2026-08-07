import { RequestScope } from '@technical/composition';
import { Context } from '../context-provider';
import { EventStore, SerializedEvent, StagingEventStore } from '@technical/event-store';
import { organisatieDatabaseEventStore } from './organisatie-database-event-store';
import { stagedEventQueue } from './staged-event-queue';

export function organisatieEventStore(scope: RequestScope<Context>): EventStore<SerializedEvent> {
  return new StagingEventStore(organisatieDatabaseEventStore(scope), stagedEventQueue(scope));
}
