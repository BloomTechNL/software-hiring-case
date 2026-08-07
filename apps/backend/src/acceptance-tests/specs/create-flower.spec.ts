import { beforeEach, describe, it } from 'vitest';
import { ScenarioContext } from '../access-scenario-context';
import { flowerShopOwnerFlorence } from '../cast';
import { Actor } from '@serenity-js/core';
import { createAFlower } from '../interactions/create-flower';
import { seesFlowers } from '../interactions/sees-flowers';
import { Ensure, equals } from '@serenity-js/assertions';

describe('Create flower', () => {
  let context: ScenarioContext;
  let florence: Actor;

  beforeEach(() => {
    context = new ScenarioContext();
    florence = flowerShopOwnerFlorence(context);
  });

  it('returns an empty list when no flowers exist', async () => {
    await florence.attemptsTo(Ensure.that(seesFlowers(), equals(0)));
  });

  it('creates a flower and returns it in the list', async () => {
    await florence.attemptsTo(
      createAFlower({ name: 'Rose', color: '#FF0000' }),
      createAFlower({ name: 'Tulip', color: '#FFFF00' }),
      Ensure.that(seesFlowers(), equals(2))
    );
  });
});
