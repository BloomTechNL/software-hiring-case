import { beforeEach, describe, it } from 'vitest';
import { Actor } from '@serenity-js/core';
import { Ensure, equals, isFalse, isTrue } from '@serenity-js/assertions';
import { ScenarioContext } from '../access-scenario-context';
import { flowerShopOwnerFlorence } from '../cast';
import { createAFlower } from '../interactions/create-flower';
import { seesFlowerOnShelf } from '../interactions/sees-flowers';
import { putFlowerOnShelf, putsTheFirstFlowerOnShelf } from '../interactions/put-flower-on-shelf';
import { isAbleTo } from '../interactions/is-able-to';

describe('Put flower on shelf', () => {
  let context: ScenarioContext;
  let florence: Actor;

  beforeEach(() => {
    context = new ScenarioContext();
    florence = flowerShopOwnerFlorence(context);
  });

  it('puts a flower on the shelf', async () => {
    await florence.attemptsTo(
      createAFlower({ name: 'Rose', color: '#FF0000' }),
      putsTheFirstFlowerOnShelf(),
      Ensure.that(seesFlowerOnShelf(), isTrue())
    );
  });

  it('cannot put a non-existent flower on the shelf', async () => {
    const nonExistentId = '00000000-0000-4000-8000-000000000001';
    await florence.attemptsTo(
      Ensure.that(isAbleTo(putFlowerOnShelf(nonExistentId)), equals(false))
    );
  });

  it('cannot put a flower on the shelf when it is already on the shelf', async () => {
    await florence.attemptsTo(
      createAFlower({ name: 'Rose', color: '#FF0000' }),
      putsTheFirstFlowerOnShelf(),
      Ensure.that(isAbleTo(putsTheFirstFlowerOnShelf()), isFalse())
    );
  });
});
