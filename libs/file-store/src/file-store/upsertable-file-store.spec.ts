import { assertErr, assertOk } from '@technical/result-monad';
import { UUID } from '@technical/types';
import { beforeEach, describe, expect, it } from 'vitest';

import {
  AbsoluteFilePath,
  FileEnvelope,
  FullFileStore,
  NotADirectoryError,
  NotAFileError,
  NotAllowedError,
  RelativeFilePath,
  UpsertableFileStore,
} from './file-store';
import { FileSystemFileStore } from './file-system-file-store';
import { InMemoryFileStore } from './in-memory-file-store';

function createUpsertableFileStoreTests(
  description: string,
  createStore: () => Promise<FullFileStore & UpsertableFileStore>
) {
  describe(description, () => {
    let store: FullFileStore & UpsertableFileStore;

    beforeEach(async () => {
      store = await createStore();
    });

    it('should upsert a file', async () => {
      const file = {
        filePath: new RelativeFilePath(['to', 'be', 'upsertd.txt']),
        content: new Uint8Array([4, 5, 6]),
      };
      const upsertdFile = {
        filePath: new RelativeFilePath(['to', 'be', 'upsertd.txt']),
        content: new Uint8Array([6, 7]),
      };

      await store.insert(file);
      await store.upsert(upsertdFile);

      const getResult = await store.get(file.filePath);
      assertOk(getResult);
      expect(getResult.value).to.deep.equal(upsertdFile);
    });

    it('should not be able to treat a file as a directory', async () => {
      const file: FileEnvelope = {
        filePath: new RelativeFilePath(['some', 'file.txt']),
        content: new Uint8Array([16, 17, 18]),
      };

      await store.insert(file);

      const putResult = await store.upsert({
        filePath: new RelativeFilePath(['some', 'file.txt', 'nested.txt']),
        content: new Uint8Array([19, 20, 21]),
      });
      assertErr(putResult);
      expect(putResult.value).toBeInstanceOf(NotADirectoryError);
    });

    it('should return a NotFoundError when the file does not exist', async () => {
      const file = {
        filePath: new RelativeFilePath(['to', 'be', 'upsertd.txt']),
        content: new Uint8Array([4, 5, 6]),
      };

      await store.upsert(file);
      const getResult = await store.get(file.filePath);
      assertOk(getResult);
      expect(getResult.value).to.deep.equal(file);
    });

    it('should return a NotAllowed when updating the root directory', async () => {
      const file = {
        filePath: new RelativeFilePath([]),
        content: new Uint8Array([4, 5, 6]),
      };

      const result = await store.upsert(file);
      assertErr(result);
      expect(result.value).toBeInstanceOf(NotAllowedError);
    });

    it('should return a NotAFileError when trying to upsert a directory', async () => {
      const dirPath = new RelativeFilePath(['to', 'be']);
      const filePath = new RelativeFilePath(['to', 'be', 'inserted.txt']);
      const fileToInsert: FileEnvelope = {
        filePath: filePath,
        content: new Uint8Array([4, 5, 6]),
      };
      const dirToUpsert: FileEnvelope = {
        filePath: dirPath,
        content: new Uint8Array([6, 7]),
      };

      await store.insert(fileToInsert);
      const result = await store.upsert(dirToUpsert);
      assertErr(result);
      expect(result.value).toBeInstanceOf(NotAFileError);
    });
  });
}

createUpsertableFileStoreTests(
  'InMemoryFileStore (Upsertable)',
  async () => new InMemoryFileStore()
);

createUpsertableFileStoreTests('FileSystemFileStore (Upsertable) [integration]', async () => {
  const tmp = new AbsoluteFilePath(['tmp', 'file-store-test', UUID.generate().toString()]);
  return new FileSystemFileStore(tmp);
});
