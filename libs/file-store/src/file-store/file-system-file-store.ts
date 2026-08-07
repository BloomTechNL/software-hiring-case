import { Err, Ok, Result } from '@technical/result-monad';
import { promises as fs } from 'node:fs';
import path from 'path';

import {
  AbsoluteFilePath,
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
  UnknownError,
} from './file-store';

export class FileSystemFileStore implements FullFileStore {
  private readonly rootPath: AbsoluteFilePath;

  constructor(root: AbsoluteFilePath) {
    this.rootPath = root;
  }

  private absolute(path: RelativeFilePath): string {
    return this.rootPath.append(path).toString();
  }

  async insert(file: FileEnvelope): Promise<Result<void, FileStoreInsertError>> {
    if (file.filePath.isEmpty()) return new Err(new NotAllowedError());

    const abs = this.absolute(file.filePath);
    const dir = path.dirname(abs);

    try {
      await fs.mkdir(dir, { recursive: true });
    } catch (e: any) {
      if (e && (e.code === 'ENOTDIR' || e.code === 'EEXIST')) {
        return new Err(new NotADirectoryError());
      }
      return new Err(new UnknownError());
    }

    try {
      const targetStat = await fs.stat(abs);
      if (targetStat.isDirectory()) return new Err(new NotAFileError());
      return new Err(new FileAlreadyExists());
    } catch (e: any) {
      if (e.code !== 'ENOENT') return new Err(new UnknownError());
    }

    try {
      await fs.writeFile(abs, Buffer.from(file.content), { flag: 'wx' });
      return new Ok(undefined);
    } catch (e: any) {
      if (e.code === 'EEXIST') return new Err(new FileAlreadyExists());
      if (e.code === 'EISDIR') return new Err(new NotAFileError());
      if (e.code === 'ENOTDIR') return new Err(new NotADirectoryError());
      return new Err(new UnknownError());
    }
  }

  async get(filePath: RelativeFilePath): Promise<Result<FileEnvelope, FileStoreGetError>> {
    if (filePath.isEmpty()) return new Err(new NotAFileError());

    const abs = this.absolute(filePath);

    try {
      const buffer = await fs.readFile(abs);
      return new Ok({
        filePath,
        content: new Uint8Array(buffer),
      });
    } catch (e: any) {
      if (e.code === 'ENOENT') return new Err(new NotFoundError());
      if (e.code === 'EISDIR') return new Err(new NotAFileError());
      return new Err(new UnknownError());
    }
  }

  async delete(filePath: RelativeFilePath): Promise<Result<void, FileStoreDeleteError>> {
    if (filePath.isEmpty()) return new Err(new NotAllowedError());

    const abs = this.absolute(filePath);

    try {
      await fs.rm(abs, { recursive: true, force: false });
      return new Ok(undefined);
    } catch (e: any) {
      if (e.code === 'ENOENT') return new Err(new NotFoundError());
      return new Err(new UnknownError());
    }
  }

  async list(
    directory: RelativeFilePath
  ): Promise<Result<Set<RelativeFilePath>, FileStoreListError>> {
    const abs = this.absolute(directory);

    try {
      const stat = await fs.stat(abs);
      if (!stat.isDirectory()) return new Err(new NotADirectoryError());
    } catch (e: any) {
      if (e.code === 'ENOENT') return new Err(new NotFoundError());
      return new Err(new UnknownError());
    }

    let entries: string[];
    try {
      entries = await fs.readdir(abs);
    } catch {
      return new Err(new UnknownError());
    }

    const results = new Set<RelativeFilePath>();

    for (const entry of entries) {
      const parts = [...directory.getParts(), entry];
      results.add(new RelativeFilePath(parts));
    }

    return new Ok(results);
  }

  async upsert(file: FileEnvelope): Promise<Result<void, FileStoreUpsertError>> {
    if (file.filePath.isEmpty()) return new Err(new NotAllowedError());

    const abs = this.absolute(file.filePath);

    try {
      await fs.stat(abs);
    } catch {
      return await this.insert(file);
    }

    try {
      await fs.writeFile(abs, Buffer.from(file.content));
      return Ok.empty();
    } catch (e) {
      return new Err(this.parseUpsertError(e));
    }
  }

  private parseUpsertError(e: unknown): FileStoreUpsertError {
    if (!(e && typeof e === 'object' && 'code' in e)) return new UnknownError();
    if (e.code === 'EISDIR') return new NotAFileError();
    return new UnknownError();
  }
}
