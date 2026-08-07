/* eslint-disable @typescript-eslint/no-explicit-any */
import { Err, Ok, Result } from '@technical/result-monad';
import { JSONObject } from '@technical/types';

import { TableMutation } from '../table';
import { InMemoryTable } from './in-memory-table';
import { ProjectionTrackStatus } from './projection-track-status';
import {
  OutOfSync,
  ProjectionTransaction,
  ProjectionTransactionFactory,
} from './projection-transaction';

class InMemoryProjectionTransaction<
  RecordType extends JSONObject,
> implements ProjectionTransaction<RecordType> {
  private originalStatus: ProjectionTrackStatus;
  private newStatus: ProjectionTrackStatus;
  private mutations: TableMutation<RecordType>[];

  constructor(
    private readonly table: InMemoryTable<RecordType>,
    private readonly projectionTrackStatusHolder: ProjectionTrackStatusHolder
  ) {
    this.originalStatus = this.projectionTrackStatusHolder.getStatus();
    this.newStatus = this.projectionTrackStatusHolder.getStatus();
    this.mutations = [];
  }

  getGlobalEventNumber(eventStoreName: string): bigint {
    return this.originalStatus.getGlobalEventNumber(eventStoreName);
  }

  updateGlobalEventNumber(eventStoreName: string, globalEventNumber: bigint): void {
    this.newStatus = this.newStatus.updateGlobalEventNumber(eventStoreName, globalEventNumber);
  }

  updateTable(mutation: TableMutation<RecordType>): void {
    this.mutations = [...this.mutations, mutation];
  }

  async commit(): Promise<Result<void, OutOfSync>> {
    if (!this.projectionTrackStatusHolder.getStatus().equals(this.originalStatus)) {
      return new Err(new OutOfSync());
    }
    for (const mutation of this.mutations) {
      this.table.update(mutation);
    }
    this.projectionTrackStatusHolder.setStatus(this.newStatus);

    return Ok.empty();
  }
}

class ProjectionTrackStatusHolder {
  private status: ProjectionTrackStatus;

  constructor() {
    this.status = ProjectionTrackStatus.new();
  }

  setStatus(status: ProjectionTrackStatus) {
    this.status = status;
  }

  getStatus() {
    return this.status;
  }
}

class InMemoryProjectionTransactionFactory<
  T extends JSONObject,
> implements ProjectionTransactionFactory<T> {
  constructor(
    private readonly table: InMemoryTable<T>,
    private readonly projectionTrackStatusHolder: ProjectionTrackStatusHolder
  ) {}

  async create(): Promise<ProjectionTransaction<T>> {
    return new InMemoryProjectionTransaction(this.table, this.projectionTrackStatusHolder);
  }
}

export { InMemoryProjectionTransactionFactory, ProjectionTrackStatusHolder };
