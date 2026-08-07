import { assertErr, assertOk } from '@technical/result-monad';
import { UUID } from '@technical/types';
import { beforeEach, describe, expect, it } from 'vitest';

import {
  AbsoluteFilePath,
  FileEnvelope,
  ListableFileStore,
  NotADirectoryError,
  NotAFileError,
  NotFoundError,
  RelativeFilePath,
} from './file-store';
import { FileSystemFileStore } from './file-system-file-store';
import { InMemoryFileStore } from './in-memory-file-store';

function createListableFileStoreTests(
  description: string,
  createStore: () => Promise<ListableFileStore> | ListableFileStore
) {
  describe(description, () => {
    let store: ListableFileStore;

    beforeEach(async () => {
      store = await createStore();
    });

    it('should list files in a directory', async () => {
      const files: FileEnvelope[] = [
        { filePath: new RelativeFilePath(['listdir', 'file1.txt']), content: new Uint8Array([1]) },
        { filePath: new RelativeFilePath(['listdir', 'file2.txt']), content: new Uint8Array([2]) },
        {
          filePath: new RelativeFilePath(['listdir', 'subdir', 'file3.txt']),
          content: new Uint8Array([3]),
        },
      ];

      for (const file of files) {
        await (store as any).insert(file);
      }
      await (store as any).insert({
        filePath: new RelativeFilePath(['file4.txt']),
        content: new Uint8Array([4]),
      });

      const listResult = await store.list(new RelativeFilePath(['listdir']));
      assertOk(listResult);
      expect(listResult.value).toEqual(
        new Set<RelativeFilePath>([
          new RelativeFilePath(['listdir', 'file1.txt']),
          new RelativeFilePath(['listdir', 'file2.txt']),
          new RelativeFilePath(['listdir', 'subdir']),
        ])
      );
    });

    it('should return empty set when listing an empty directory', async () => {
      await (store as any).insert({
        filePath: new RelativeFilePath(['emptydir', 'placeholder.txt']),
        content: new Uint8Array([0]),
      });
      await (store as any).delete(new RelativeFilePath(['emptydir', 'placeholder.txt']));

      const listResult = await store.list(new RelativeFilePath(['emptydir']));
      assertOk(listResult);
      expect(listResult.value).toEqual(new Set<RelativeFilePath>());
    });

    it('should return NotFoundError when listing a non-existing directory', async () => {
      const listResult = await store.list(new RelativeFilePath(['nonexistentdir']));
      assertErr(listResult);
      expect(listResult.value).toBeInstanceOf(NotFoundError);
    });

    it('should return NotADirectoryError when listing a path that is a file', async () => {
      const file: FileEnvelope = {
        filePath: new RelativeFilePath(['notadir.txt']),
        content: new Uint8Array([1, 2, 3]),
      };
      await (store as any).insert(file);

      const listResult = await store.list(new RelativeFilePath(['notadir.txt']));
      assertErr(listResult);
      expect(listResult.value).toBeInstanceOf(NotADirectoryError);
    });

    it('should return a NotAFileError when retrieving a directory', async () => {
      const file: FileEnvelope = {
        filePath: new RelativeFilePath(['some', 'directory', 'file.txt']),
        content: new Uint8Array([13, 14, 15]),
      };

      await store.insert(file);

      const getResult = await store.get(new RelativeFilePath(['some', 'directory']));
      assertErr(getResult);
      expect(getResult.value).toBeInstanceOf(NotAFileError);
    });

    it('should return the contents of the root directory', async () => {
      const files: FileEnvelope[] = [
        { filePath: new RelativeFilePath(['rootfile1.txt']), content: new Uint8Array([1]) },
        { filePath: new RelativeFilePath(['rootfile2.txt']), content: new Uint8Array([2]) },
        {
          filePath: new RelativeFilePath(['rootdir', 'file3.txt']),
          content: new Uint8Array([3]),
        },
      ];

      for (const file of files) {
        await (store as any).insert(file);
      }

      const listResult = await store.list(new RelativeFilePath([]));
      assertOk(listResult);
      expect(listResult.value).toEqual(
        new Set<RelativeFilePath>([
          new RelativeFilePath(['rootfile1.txt']),
          new RelativeFilePath(['rootfile2.txt']),
          new RelativeFilePath(['rootdir']),
        ])
      );
    });
  });
}

createListableFileStoreTests('InMemoryFileStore (Listable)', async () => new InMemoryFileStore());

createListableFileStoreTests('FileSystemFileStore (Listable) [integration]', async () => {
  const tmp = new AbsoluteFilePath(['tmp', 'file-store-test', UUID.generate().toString()]);
  return new FileSystemFileStore(tmp);
});
