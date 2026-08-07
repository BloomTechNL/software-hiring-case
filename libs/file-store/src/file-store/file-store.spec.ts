import { assertErr, assertOk } from '@technical/result-monad';
import { beforeEach, describe, expect, it } from 'vitest';

import {
  FileAlreadyExists,
  FileEnvelope,
  FileStore,
  NotADirectoryError,
  NotAFileError,
  NotFoundError,
  RelativeFilePath,
} from './file-store';
import { InMemoryFileStore } from './in-memory-file-store';

function createFileStoreTests(
  description: string,
  createStore: () => Promise<FileStore> | FileStore
) {
  describe(description, () => {
    let store: FileStore;

    beforeEach(async () => {
      store = await createStore();
    });

    describe('FileStore', () => {
      it('should store and retrieve a file', async () => {
        const file: FileEnvelope = {
          filePath: new RelativeFilePath(['test', 'file.txt']),
          content: new Uint8Array([1, 2, 3]),
        };

        const putResult = await store.insert(file);
        assertOk(putResult);

        const getResult = await store.get(file.filePath);
        assertOk(getResult);
        expect(getResult.value).toEqual(file);
      });

      it('should return not found for non-existent file', async () => {
        const filePath = new RelativeFilePath(['non', 'existent', 'file.txt']);
        const getResult = await store.get(filePath);
        assertErr(getResult);
        expect(getResult.value).toBeInstanceOf(NotFoundError);
      });

      it('should return a ConflictError when storing a file that already exists', async () => {
        const file: FileEnvelope = {
          filePath: new RelativeFilePath(['conflict', 'file.txt']),
          content: new Uint8Array([7, 8, 9]),
        };

        const firstPutResult = await store.insert(file);
        assertOk(firstPutResult);

        const secondPutResult = await store.insert(file);
        assertErr(secondPutResult);
        expect(secondPutResult.value).toBeInstanceOf(FileAlreadyExists);
      });

      it('should not be able to treat a file as a directory', async () => {
        const file: FileEnvelope = {
          filePath: new RelativeFilePath(['some', 'file.txt']),
          content: new Uint8Array([16, 17, 18]),
        };

        await store.insert(file);

        const putResult = await store.insert({
          filePath: new RelativeFilePath(['some', 'file.txt', 'nested.txt']),
          content: new Uint8Array([19, 20, 21]),
        });
        assertErr(putResult);
        expect(putResult.value).toBeInstanceOf(NotADirectoryError);
      });

      it('should not be able to overwrite existing directories', async () => {
        const file: FileEnvelope = {
          filePath: new RelativeFilePath(['some', 'directory', 'file.txt']),
          content: new Uint8Array([22, 23, 24]),
        };

        await store.insert(file);

        const putResult = await store.insert({
          filePath: new RelativeFilePath(['some', 'directory']),
          content: new Uint8Array([25, 26, 27]),
        });
        assertErr(putResult);
        expect(putResult.value).toBeInstanceOf(NotAFileError);
      });

      it('should not be able to get the root directory', async () => {
        const getResult = await store.get(new RelativeFilePath([]));
        assertErr(getResult);
        expect(getResult.value).toBeInstanceOf(NotAFileError);
      });
    });
  });
}

createFileStoreTests('InMemoryFileStore', async () => new InMemoryFileStore());

// createFileStoreTests('FileSystemFileStore [integration]', async () => {
//   const tmp = new AbsoluteFilePath(['tmp', 'file-store-test', UUID.generate().toString()]);
//   return new FileSystemFileStore(tmp);
// });
