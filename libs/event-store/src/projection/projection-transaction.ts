import { Result } from '@technical/result-monad';
import { JSONObject } from '@technical/types';

import { TableMutation } from '../table';

class OutOfSync {}

interface ProjectionTransaction<T extends JSONObject> {
  getGlobalEventNumber(eventStoreName: string): bigint;
  updateGlobalEventNumber(eventStoreName: string, globalEventNumber: bigint): void;
  updateTable(query: TableMutation<T>): void;
  commit(): Promise<Result<void, OutOfSync>>;
}

export type { ProjectionTransaction };

interface ProjectionTransactionFactory<T extends JSONObject> {
  create(): Promise<ProjectionTransaction<T>>;
}

export { OutOfSync };
export type { ProjectionTransactionFactory };
