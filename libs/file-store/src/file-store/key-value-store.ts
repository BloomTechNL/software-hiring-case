import { Result } from '@technical/result-monad';
import { JSONValue, UUID } from '@technical/types';

import { KeyValueJsonStore, KeyValueJsonStoreError } from './key-value-json-store';

export class KeyValueStore<T, S extends JSONValue = any> {
  constructor(
    private readonly store: KeyValueJsonStore<S>,
    private readonly serialize: (arg: T) => S,
    private readonly deserialize: (arg: S) => T
  ) {}

  async insert(value: T): Promise<Result<UUID, KeyValueJsonStoreError>> {
    return await this.store.insert(this.serialize(value));
  }

  async put(id: string | UUID, value: T): Promise<Result<void, KeyValueJsonStoreError>> {
    return await this.store.put(id, this.serialize(value));
  }

  async get(id: string | UUID): Promise<Result<T, KeyValueJsonStoreError>> {
    const raw = await this.store.get(id);
    return raw.map((value) => this.deserialize(value));
  }
}
