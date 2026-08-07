import { AppScope, RequestScope } from '@technical/composition';
import {
  EventStore,
  InMemoryEventStore,
  PostgresEventStore,
  SerializedEvent,
} from '@technical/event-store';
import { Context } from '../context-provider';
import { postgresPool } from './postgres-pool';
import { Environment, getEnvironment } from '../../environment';

function postgresOrganisatieEventStore(scope: RequestScope<Context>): EventStore<SerializedEvent> {
  const organisatieId = scope.context.organisationId;
  if (organisatieId.isMissing()) {
    throw new Error('Organisatie ID must be set before accessing organization event store');
  }

  return scope.resolve(
    () => new PostgresEventStore(postgresPool(scope.appScope), `event_store_${organisatieId.value}`)
  );
}

class InMemoryEventStores {
  private stores: Map<number, InMemoryEventStore<SerializedEvent>>;

  constructor() {
    this.stores = new Map();
  }

  getForOrganisatie(organisatieId: number): InMemoryEventStore<SerializedEvent> {
    if (!this.stores.has(organisatieId)) {
      this.stores.set(organisatieId, new InMemoryEventStore());
    }
    return this.stores.get(organisatieId)!;
  }
}

function inMemoryEventStores(scope: AppScope): InMemoryEventStores {
  return scope.resolve(() => new InMemoryEventStores());
}

function inMemoryEventStore(scope: RequestScope<Context>): EventStore<SerializedEvent> {
  return inMemoryEventStores(scope.appScope).getForOrganisatie(
    scope.context.organisationId.throwIfMissing()
  );
}

export function organisatieDatabaseEventStore(
  scope: RequestScope<Context>
): EventStore<SerializedEvent> {
  switch (getEnvironment()) {
    case Environment.LOCAL:
    case Environment.TEST:
    case Environment.PRODUCTION:
      return postgresOrganisatieEventStore(scope);
    case Environment.IN_MEMORY:
      return inMemoryEventStore(scope);
  }
}
