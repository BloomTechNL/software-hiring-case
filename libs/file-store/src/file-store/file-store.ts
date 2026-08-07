import { Result } from '@technical/result-monad';
import path from 'path';

export class AbsoluteFilePath {
  constructor(private readonly parts: string[]) {}

  toString(): string {
    return path.join('/', ...this.parts);
  }

  append(path: RelativeFilePath): AbsoluteFilePath {
    return new AbsoluteFilePath([...this.parts, ...path.getParts()]);
  }
}

export class RelativeFilePath {
  constructor(private readonly parts: string[]) {}

  toString(): string {
    return path.join(...this.parts);
  }

  toAbsoluteFilePath(): AbsoluteFilePath {
    // the slice is there because the leading string is always empty
    const workingDir = new AbsoluteFilePath(process.cwd().split('/').slice(1));
    return workingDir.append(this);
  }

  isEmpty(): boolean {
    return this.parts.length === 0;
  }

  getParts(): string[] {
    return this.parts;
  }
}

// Envelope containing both metadata and raw file content
interface FileEnvelope {
  filePath: RelativeFilePath;
  content: Uint8Array;
}

export class NotFoundError {
  public readonly message: string = 'Not found';
}

export class FileAlreadyExists {
  public readonly message: string = 'File already exists';
}

export class NotAllowedError {
  public readonly message: string = 'Not allowed';
}

export class NotAFileError {
  public readonly message: string = 'Not a file';
}

export class NotADirectoryError {
  public readonly message: string = 'Not a directory';
}

export class UnknownError {
  constructor(public readonly message = 'Unknown error') {}
}

export type FileStoreGetError = NotFoundError | NotAFileError | UnknownError;

export type FileStoreDeleteError = NotFoundError | NotAllowedError | UnknownError;

export type FileStoreListError = NotFoundError | NotADirectoryError | UnknownError;

export type FileStoreInsertError =
  | FileAlreadyExists
  | NotAllowedError
  | NotAFileError
  | NotADirectoryError
  | UnknownError;

export type FileStoreUpsertError = NotAllowedError | NotAFileError | UnknownError;

interface FileStore {
  insert(file: FileEnvelope): Promise<Result<void, FileStoreInsertError>>;

  get(filePath: RelativeFilePath): Promise<Result<FileEnvelope, FileStoreGetError>>;
}

interface DeletableFileStore extends FileStore {
  delete(filePath: RelativeFilePath): Promise<Result<void, FileStoreDeleteError>>;
}

interface ListableFileStore extends FileStore {
  list(directory: RelativeFilePath): Promise<Result<Set<RelativeFilePath>, FileStoreListError>>;
}

export interface UpsertableFileStore extends FileStore {
  upsert(file: FileEnvelope): Promise<Result<void, FileStoreUpsertError>>;
}

type FullFileStore = FileStore & DeletableFileStore & ListableFileStore & UpsertableFileStore;

export type { DeletableFileStore, FileEnvelope, FileStore, FullFileStore, ListableFileStore };
