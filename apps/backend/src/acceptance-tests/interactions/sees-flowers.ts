import { Question, UsesAbilities } from '@serenity-js/core';
import { UseApi } from '../abilities/useApi';

export function seesFlowers() {
  return Question.about<number>('flowers', async (actor: UsesAbilities) => {
    const client = UseApi.as(actor).getClient();
    const res = await client.flowers.$get();
    const body = await res.json();
    return body.flowers.length;
  });
}

export function seesFlowerOnShelf() {
  return Question.about<boolean>('flower on shelf', async (actor: UsesAbilities) => {
    const client = UseApi.as(actor).getClient();
    const res = await client.flowers.$get();
    const body = await res.json();
    return body.flowers[0]?.status === 'OnShelf';
  });
}
