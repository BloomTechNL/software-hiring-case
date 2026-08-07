import { JSONObject } from '@technical/types';

import { Ordering, WhereClause } from '../table';
import { TableProjectionUpdater } from './table-projection-updater';

interface TableProjectionReader<RecordType> {
  query(
    where: WhereClause<RecordType>,
    pagination?: { limit: number; offset?: number },
    ordering?: Ordering<RecordType>
  ): Promise<RecordType[]>;
}

export type { TableProjectionReader };

class SyncTableProjectionReader<
  E,
  RecordType extends JSONObject,
> implements TableProjectionReader<RecordType> {
  private updated: boolean;

  constructor(
    private readonly reader: TableProjectionReader<RecordType>,
    private readonly updater: TableProjectionUpdater<E, RecordType>
  ) {
    this.updated = false;
  }

  async query(
    where: WhereClause<RecordType>,
    pagination?: { limit: number; offset?: number },
    ordering?: Ordering<RecordType>
  ): Promise<RecordType[]> {
    if (!this.updated) {
      try {
        await this.updater.update();
      } catch (error) {
        console.error(error);
      }
      this.updated = true;
    }
    return await this.reader.query(where, pagination, ordering);
  }
}

export { SyncTableProjectionReader };
export type { WhereClause, Ordering };
