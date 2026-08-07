import { Err, Ok, Result } from '@technical/result-monad';

import {
  FileAlreadyExists,
  FileEnvelope,
  FileStoreDeleteError,
  FileStoreGetError,
  FileStoreInsertError,
  FileStoreListError,
  FileStoreUpsertError,
  FullFileStore,
  NotADirectoryError,
  NotAFileError,
  NotAllowedError,
  NotFoundError,
  RelativeFilePath,
  UpsertableFileStore,
} from './file-store';

export class InMemoryFileStore implements FullFileStore, UpsertableFileStore {
  private readonly store = new Map<string, FileEnvelope>();
  private readonly directories = new Set<string>();

  private key(filePath: RelativeFilePath): string {
    return filePath.toString();
  }

  async insert(file: FileEnvelope): Promise<Result<void, FileStoreInsertError>> {
    if (file.filePath.isEmpty()) {
      return new Err(new NotAllowedError());
    }

    const k = this.key(file.filePath);

    if (this.store.has(k)) {
      return new Err(new FileAlreadyExists());
    }

    for (const existing of this.store.keys()) {
      if (k === existing) {
        return new Err(new FileAlreadyExists());
      }

      if (existing.startsWith(k + '/')) {
        return new Err(new NotAFileError());
      }

      if (k.startsWith(existing + '/')) {
        return new Err(new NotADirectoryError());
      }
    }

    this.store.set(k, file);
    // Record parent directories so we can later list empty directories
    const parts = file.filePath.getParts();
    for (let i = 1; i < parts.length; i++) {
      const parent = new RelativeFilePath(parts.slice(0, i));
      this.directories.add(this.key(parent));
    }
    return new Ok(undefined);
  }

  async get(filePath: RelativeFilePath): Promise<Result<FileEnvelope, FileStoreGetError>> {
    if (filePath.isEmpty()) return new Err(new NotAFileError());

    const k = this.key(filePath);

    const file = this.store.get(k);
    if (file !== undefined) {
      return new Ok(file);
    }

    for (const existing of this.store.keys()) {
      if (existing.startsWith(k + '/')) {
        return new Err(new NotAFileError());
      }
    }

    return new Err(new NotFoundError());
  }

  async delete(filePath: RelativeFilePath): Promise<Result<void, FileStoreDeleteError>> {
    if (filePath.isEmpty()) {
      return new Err(new NotAllowedError());
    }

    const k = this.key(filePath);

    const toDelete: string[] = [];
    for (const existing of this.store.keys()) {
      if (existing === k || existing.startsWith(k + '/')) {
        toDelete.push(existing);
      }
    }

    if (toDelete.length === 0) {
      return new Err(new NotFoundError());
    }

    for (const d of toDelete) {
      this.store.delete(d);
    }

    return new Ok(undefined);
  }

  async list(
    directory: RelativeFilePath
  ): Promise<Result<Set<RelativeFilePath>, FileStoreListError>> {
    const results = new Set<RelativeFilePath>();
    if (directory.isEmpty()) {
      for (const existing of this.store.keys()) {
        results.add(new RelativeFilePath([existing.split('/')[0] || '.']));
      }
      return new Ok(results);
    }

    const k = this.key(directory);

    if (this.store.has(k)) return new Err(new NotADirectoryError());

    for (const existing of this.store.keys()) {
      if (!existing.startsWith(k + '/')) continue;

      const rest = existing.substring(k.length + 1);
      const firstPart = rest.split('/')[0] || '.';
      results.add(new RelativeFilePath([...directory.getParts(), firstPart]));
    }

    if (results.size === 0 && !this.directories.has(k) && !directory.isEmpty()) {
      return new Err(new NotFoundError());
    }

    return new Ok(results);
  }

  async upsert(file: FileEnvelope): Promise<Result<void, FileStoreUpsertError>> {
    const k = this.key(file.filePath);
    if (this.directories.has(k)) return new Err(new NotAFileError());
    const deleteResult = await this.delete(file.filePath);
    if (deleteResult.isErr()) {
      if (!(deleteResult.value instanceof NotFoundError)) return deleteResult;
    }
    return await this.insert(file);
  }
}
