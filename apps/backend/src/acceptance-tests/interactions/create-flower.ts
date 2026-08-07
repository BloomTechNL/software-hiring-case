import { Interaction, UsesAbilities } from '@serenity-js/core';
import { hasAbility } from '../abilities/has-ability';
import { UseApi } from '../abilities/useApi';

async function createAFlowerThroughAPI(
  actor: UsesAbilities,
  props: { name: string; color: string }
) {
  const client = UseApi.as(actor).getClient();
  await client.flower.$post({ json: props });
}

export function createAFlower(
  props: { name: string; color: string } = { name: 'Rose', color: '#FF00FF' }
) {
  return Interaction.where('Create a flower', async (actor: UsesAbilities) => {
    if (hasAbility(actor, UseApi)) {
      return createAFlowerThroughAPI(actor, props);
    }
    throw new Error('No ability to create a flower');
  });
}
