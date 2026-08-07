import { JSONObject } from '@technical/types';

import { InMemoryTable } from './in-memory-table';
import { Ordering, TableProjectionReader, WhereClause } from './table-projection-reader';

class InMemoryProjectionReader<T extends JSONObject> implements TableProjectionReader<T> {
  constructor(private readonly table: InMemoryTable<T>) {}

  async query(
    where: WhereClause<T>,
    pagination?: { limit: number; offset?: number },
    ordering?: Ordering<T>
  ): Promise<T[]> {
    return this.table.query(where, pagination, ordering);
  }
}

export { InMemoryProjectionReader };
