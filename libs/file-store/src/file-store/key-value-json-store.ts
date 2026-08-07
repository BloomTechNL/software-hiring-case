import { Result } from '@technical/result-monad';
import { UUID } from '@technical/types';

import { FileEnvelope, FileStore, RelativeFilePath, UpsertableFileStore } from './file-store';

// Generic typed JSON key-value store backed by FileStore
export class KeyValueJsonStore<T> {
  constructor(
    private readonly fileStore: FileStore & UpsertableFileStore,
    private readonly folder: string
  ) {}

  async insert(value: T): Promise<Result<UUID, KeyValueJsonStoreError>> {
    const id = UUID.generate();
    const env = this.envelopeFor(id, value);
    return (await this.fileStore.insert(env))
      .map(() => id)
      .errMap(constant('UnknownKeyValueJsonStoreError'));
  }

  async put(id: string | UUID, value: T): Promise<Result<void, KeyValueJsonStoreError>> {
    const env = this.envelopeFor(id, value);
    return (await this.fileStore.upsert(env))
      .map(() => undefined)
      .errMap(constant('UnknownKeyValueJsonStoreError'));
  }

  async get(id: string | UUID): Promise<Result<T, KeyValueJsonStoreError>> {
    const filePath = this.pathFor(id);
    return (await this.fileStore.get(filePath))
      .map(this.deserialize)
      .errMap(constant('KeyValueJsonStoreNotFoundError'));
  }

  private pathFor(id: string | UUID): RelativeFilePath {
    return new RelativeFilePath([this.folder, id.toString()]);
  }

  private envelopeFor(id: string | UUID, value: T): FileEnvelope {
    const filePath = this.pathFor(id);
    const content = new TextEncoder().encode(JSON.stringify(value));
    return { filePath, content };
  }

  private deserialize(file: FileEnvelope): T {
    return JSON.parse(new TextDecoder().decode(file.content));
  }
}

export type KeyValueJsonStoreError =
  | 'KeyValueJsonStoreNotFoundError'
  | 'UnknownKeyValueJsonStoreError';

function constant<T>(value: T): () => T {
  return () => value;
}
