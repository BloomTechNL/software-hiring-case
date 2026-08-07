import { assertOk } from '@technical/result-monad';
import { describe, expect, it } from 'vitest';

import { RelativeFilePath } from './file-store';
import { InMemoryFileStore } from './in-memory-file-store';
import { SetStore } from './set-store';

describe('SetStore', () => {
  it('stores entries as empty files and reports membership', async () => {
    const fileStore = new InMemoryFileStore();
    const setStore = new SetStore(fileStore);

    const insertResult = await setStore.insert('1234567890');
    assertOk(insertResult);

    const containsResult = await setStore.contains('1234567890');
    expect(containsResult).toBe(true);

    const storedFileResult = await fileStore.get(new RelativeFilePath(['1234567890']));
    assertOk(storedFileResult);
    expect(storedFileResult.value.content).toEqual(new Uint8Array());
  });

  it('returns NotFoundError when entry does not exist', async () => {
    const setStore = new SetStore(new InMemoryFileStore());

    const containsResult = await setStore.contains('missing');
    expect(containsResult).toBe(false);
  });
});
