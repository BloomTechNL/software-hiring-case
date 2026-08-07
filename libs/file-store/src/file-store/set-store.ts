import { Result } from '@technical/result-monad';

import {
  FileEnvelope,
  FileStore,
  FileStoreGetError,
  FileStoreInsertError,
  NotFoundError,
  RelativeFilePath,
} from './file-store';

export class SetStore {
  constructor(private readonly store: FileStore) {}

  async insert(entry: string): Promise<Result<void, FileStoreInsertError>> {
    const envelope = this.envelopeFor(entry);
    return await this.store.insert(envelope);
  }

  async contains(entry: string): Promise<boolean | FileStoreGetError> {
    const raw = await this.store.get(this.pathFor(entry));
    if (raw.isErr()) {
      if (raw.value instanceof NotFoundError) {
        return false;
      }
      raw.throw();
    }

    return true;
  }

  private pathFor(entry: string): RelativeFilePath {
    return new RelativeFilePath([entry]);
  }

  private envelopeFor(entry: string): FileEnvelope {
    const filePath = this.pathFor(entry);
    const content = new Uint8Array();
    return { filePath, content };
  }
}
