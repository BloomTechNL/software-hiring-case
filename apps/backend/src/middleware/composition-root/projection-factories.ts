import { AppScope, RequestScope } from '@technical/composition';
import { Context } from '../context-provider';
import { JSONObject } from '@technical/types';
import {
  InMemoryProjectionReader,
  InMemoryProjectionTransactionFactory,
  InMemoryTable,
  PostgresProjectionTransactionFactory,
  PostgresTableProjectionReader,
  ProjectionTrackStatusHolder,
  ProjectionTransactionFactory,
  Table,
  TableMutationMapper,
  TableProjectionUpdater,
} from '@technical/event-store';
import { getEnvironment, Environment } from '../../environment';
import { postgresPool } from './postgres-pool';
import { organisatieEventStore } from './organisatie-event-store';

export function tableProjectionUpdater<RecordType extends JSONObject, E>(
  scope: RequestScope<Context>,
  type: 'organisatie',
  tableMutationMapper: TableMutationMapper<E, RecordType>,
  projectionId: string,
  table: Table<RecordType>
) {
  let eventStores = {};
  switch (type) {
    case 'organisatie':
      eventStores = { organisatie: organisatieEventStore(scope) };
      break;
  }
  return new TableProjectionUpdater(
    eventStores,
    tableMutationMapper,
    projectionTransactionFactory(scope, projectionId, table),
    1000,
    10
  );
}

export function projectionTransactionFactory<RecordType extends JSONObject>(
  scope: RequestScope<Context>,
  projectionId: string,
  table: Table<RecordType>
): ProjectionTransactionFactory<RecordType> {
  switch (getEnvironment()) {
    case Environment.IN_MEMORY:
      return new InMemoryProjectionTransactionFactory<RecordType>(
        inMemoryTables(scope.appScope).get(projectionId, table),
        inMemoryTables(scope.appScope).getStatusHolder(projectionId)
      );
    case Environment.LOCAL:
    case Environment.TEST:
    case Environment.PRODUCTION:
      return new PostgresProjectionTransactionFactory<RecordType>(
        postgresPool(scope.appScope),
        projectionId,
        table
      );
  }
}

class InMemoryTables {
  private tables: Map<string, InMemoryTable<any>>;
  private statusHolders: Map<string, ProjectionTrackStatusHolder>;

  constructor() {
    this.tables = new Map<string, InMemoryTable<any>>();
    this.statusHolders = new Map<string, ProjectionTrackStatusHolder>();
  }
  get<T extends JSONObject>(projectionId: string, table: Table<T>): InMemoryTable<T> {
    if (!this.tables.has(projectionId)) {
      this.tables.set(projectionId, new InMemoryTable(table));
    }
    return this.tables.get(projectionId) as InMemoryTable<T>;
  }

  getStatusHolder(projectionId: string): ProjectionTrackStatusHolder {
    if (!this.statusHolders.has(projectionId)) {
      this.statusHolders.set(projectionId, new ProjectionTrackStatusHolder());
    }
    return this.statusHolders.get(projectionId)!;
  }
}

function inMemoryTables(scope: AppScope) {
  return scope.resolve(() => new InMemoryTables());
}

export function tableProjectionReader<RecordType extends JSONObject>(
  scope: RequestScope<Context>,
  projectionId: string,
  table: Table<RecordType>
) {
  switch (getEnvironment()) {
    case Environment.IN_MEMORY:
      return new InMemoryProjectionReader<RecordType>(
        inMemoryTables(scope.appScope).get(projectionId, table)
      );
    case Environment.LOCAL:
    case Environment.TEST:
    case Environment.PRODUCTION:
      return new PostgresTableProjectionReader<RecordType>(
        postgresPool(scope.appScope),
        projectionId,
        table
      );
    default:
      throw new Error();
  }
}
