import { Result } from '@technical/result-monad';
import { JSONObject } from '@technical/types';

import { EventStore } from '../event-store/event-store';
import {
  OutOfSync,
  ProjectionTransaction,
  ProjectionTransactionFactory,
} from './projection-transaction';
import { TableMutationMapper } from './table-mutation-mapper';

export class UpdateResult {
  constructor(
    public readonly upToDate: boolean,
    public readonly eventsProcessed: number
  ) {}

  public static empty() {
    return new UpdateResult(true, 0);
  }

  public add(other: UpdateResult): UpdateResult {
    return new UpdateResult(
      this.upToDate && other.upToDate,
      this.eventsProcessed + other.eventsProcessed
    );
  }
}

class TableProjectionUpdater<E, RecordType extends JSONObject> {
  constructor(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    private readonly eventStores: Record<string, EventStore<any>>,
    private readonly tableMutationMapper: TableMutationMapper<E, RecordType>,
    private readonly transactionFactory: ProjectionTransactionFactory<RecordType>,
    private readonly batchSize: number,
    private readonly maxRetries: number
  ) {}

  async update(): Promise<void> {
    let result;
    do {
      result = await this.partiallyUpdate();
    } while (!result.upToDate);
  }

  async partiallyUpdate(): Promise<UpdateResult> {
    let result = UpdateResult.empty();

    for (const [eventStoreName, eventStore] of Object.entries(this.eventStores)) {
      const eventStoreResult = await this.partiallyUpdateForEventStore(
        eventStore,
        eventStoreName,
        this.batchSize - result.eventsProcessed
      );
      result = result.add(eventStoreResult);
    }

    return result;
  }

  async partiallyUpdateForEventStore(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    eventStore: EventStore<any>,
    eventStoreName: string,
    batchSize: number
  ): Promise<UpdateResult> {
    for (let attempt = 1; attempt <= this.maxRetries; attempt++) {
      const eventStoreResult = await this.attemptPartialUpdate(
        eventStore,
        eventStoreName,
        batchSize
      );
      if (eventStoreResult.isOk()) {
        return eventStoreResult.throw();
      }
    }
    throw new Error(
      `Max number of retries exceeded when updating projection for event store ${eventStoreName}`
    );
  }

  private async attemptPartialUpdate(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    eventStore: EventStore<any>,
    eventStoreName: string,
    batchSize: number
  ): Promise<Result<UpdateResult, OutOfSync>> {
    const transaction: ProjectionTransaction<RecordType> = await this.transactionFactory.create();

    const projectionNumber = transaction.getGlobalEventNumber(eventStoreName);
    const maxEventStoreNumber = await eventStore.getGlobalEventNumber();
    const queryResult = await eventStore.query(
      {
        fromGlobalEventNumber: projectionNumber + 1n,
        upToGlobalEventNumber: maxEventStoreNumber,
        eventStreamPath: this.tableMutationMapper.eventPaths(),
      },
      batchSize
    );

    for (const event of queryResult) {
      const mutations = await this.tableMutationMapper.map(event);
      mutations.forEach((mutation) => transaction.updateTable(mutation));
    }

    const seenGlobalEventNumber =
      queryResult.length < batchSize ? maxEventStoreNumber : queryResult.at(-1)!.globalEventNumber;

    transaction.updateGlobalEventNumber(eventStoreName, seenGlobalEventNumber);
    const updateResult = new UpdateResult(
      maxEventStoreNumber === seenGlobalEventNumber,
      queryResult.length
    );

    const commitResult = await transaction.commit();
    return commitResult.map(() => updateResult);
  }
}

export { TableProjectionUpdater };
