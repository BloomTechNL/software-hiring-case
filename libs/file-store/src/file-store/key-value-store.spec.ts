import { Naam } from '@technical/types';
import { describe, expect, it } from 'vitest';

import { InMemoryFileStore } from './in-memory-file-store';
import { KeyValueJsonStore } from './key-value-json-store';
import { KeyValueStore } from './key-value-store';

describe('Key value store tests', () => {
  const naam = Naam.parse('Jan Jansen').throw();

  it('should serialize and deserialize Naam correctly', async () => {
    const keyValueStore = new KeyValueStore(
      new KeyValueJsonStore<ReturnType<typeof serializeBetaalGegevens>>(
        new InMemoryFileStore(),
        'betaalgegevens'
      ),
      serializeBetaalGegevens,
      deserializeBetaalGegevens
    );

    const key = (await keyValueStore.insert({ rekeninghouder: naam })).throw();
    const retrieved = (await keyValueStore.get(key)).throw();
    expect(retrieved.rekeninghouder.equals(naam)).toBe(true);
  });
});

export function serializeBetaalGegevens(betaalgegevens: { rekeninghouder: Naam }) {
  return {
    rekeninghouder: betaalgegevens.rekeninghouder.toString(),
  };
}

export function deserializeBetaalGegevens(value: ReturnType<typeof serializeBetaalGegevens>) {
  return {
    rekeninghouder: Naam.parse(value.rekeninghouder).throw(),
  };
}
