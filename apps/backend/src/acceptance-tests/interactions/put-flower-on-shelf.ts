import { Interaction, UsesAbilities } from '@serenity-js/core';
import { UseApi } from '../abilities/useApi';

export function putFlowerOnShelf(flowerId: string) {
  return Interaction.where(`put flower ${flowerId} on shelf`, async (actor: UsesAbilities) => {
    const client = UseApi.as(actor).getClient();
    await client.flower[':id']['put-on-shelf'].$post({ param: { id: flowerId } });
  });
}

export function putsTheFirstFlowerOnShelf() {
  return Interaction.where('puts the first flower on shelf', async (actor: UsesAbilities) => {
    const client = UseApi.as(actor).getClient();
    const listRes = await client.flowers.$get();
    const body = await listRes.json();
    const flowerId = body.flowers[0].id;
    await client.flower[':id']['put-on-shelf'].$post({ param: { id: flowerId } });
  });
}
