import { assertErr, assertOk } from '@technical/result-monad';
import { UUID } from '@technical/types';
import { beforeEach, describe, expect, it } from 'vitest';

import {
  AbsoluteFilePath,
  DeletableFileStore,
  FileEnvelope,
  NotAllowedError,
  NotFoundError,
  RelativeFilePath,
} from './file-store';
import { FileSystemFileStore } from './file-system-file-store';
import { InMemoryFileStore } from './in-memory-file-store';

function createDeletableFileStoreTests(
  description: string,
  createStore: () => Promise<DeletableFileStore> | DeletableFileStore
) {
  describe(description, () => {
    let store: DeletableFileStore;

    beforeEach(async () => {
      store = await createStore();
    });

    it('should delete a file', async () => {
      const file: FileEnvelope = {
        filePath: new RelativeFilePath(['to', 'be', 'deleted.txt']),
        content: new Uint8Array([4, 5, 6]),
      };

      // insert via type cast since this interface only guarantees delete; implementations support insert
      await (store as any).insert(file);

      const deleteResult = await store.delete(file.filePath);
      assertOk(deleteResult);

      const getResult = await (store as any).get(file.filePath);
      assertErr(getResult);
      expect(getResult.value).toBeInstanceOf(NotFoundError);
    });

    it('should be able to delete a whole directory', async () => {
      const files: FileEnvelope[] = [
        { filePath: new RelativeFilePath(['dir', 'file1.txt']), content: new Uint8Array([1]) },
        { filePath: new RelativeFilePath(['dir', 'file2.txt']), content: new Uint8Array([2]) },
        {
          filePath: new RelativeFilePath(['dir', 'subdir', 'file3.txt']),
          content: new Uint8Array([3]),
        },
      ];

      for (const file of files) {
        await (store as any).insert(file);
      }

      const deleteDirectory = await store.delete(new RelativeFilePath(['dir']));
      assertOk(deleteDirectory);

      for (const file of files) {
        const getResult = await (store as any).get(file.filePath);
        assertErr(getResult);
        expect(getResult.value).toBeInstanceOf(NotFoundError);
      }
    });

    it('should return a NotFoundError when deleting a non-existing file', async () => {
      const filePath = new RelativeFilePath(['non', 'existent', 'file.txt']);
      const deleteResult = await store.delete(filePath);
      assertErr(deleteResult);
      expect(deleteResult.value).toBeInstanceOf(NotFoundError);
    });

    it('should return a NotAllowedError when deleting the root directory', async () => {
      const deleteResult = await store.delete(new RelativeFilePath([]));
      assertErr(deleteResult);
      expect(deleteResult.value).toBeInstanceOf(NotAllowedError);
    });

    it('should only delete files and directories under the specified path', async () => {
      const files: FileEnvelope[] = [
        {
          filePath: new RelativeFilePath(['dir1', 'subdir', 'file1.txt']),
          content: new Uint8Array([1]),
        },
        {
          filePath: new RelativeFilePath(['dir1', 'subdir', 'file2.txt']),
          content: new Uint8Array([2]),
        },
        { filePath: new RelativeFilePath(['dir1', 'file3.txt']), content: new Uint8Array([3]) },
      ];

      for (const file of files) {
        await (store as any).insert(file);
      }

      const deleteResult = await store.delete(new RelativeFilePath(['dir1', 'subdir']));
      assertOk(deleteResult);

      const getFile3 = await (store as any).get(new RelativeFilePath(['dir1', 'file3.txt']));
      assertOk(getFile3);
    });
  });
}

createDeletableFileStoreTests('InMemoryFileStore (Deletable)', async () => new InMemoryFileStore());

createDeletableFileStoreTests('FileSystemFileStore (Deletable) [integration]', async () => {
  const tmp = new AbsoluteFilePath(['tmp', 'file-store-test', UUID.generate().toString()]);
  return new FileSystemFileStore(tmp);
});
