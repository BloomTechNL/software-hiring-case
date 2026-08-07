/* eslint-disable @typescript-eslint/no-explicit-any */
import { UsesAbilities } from '@serenity-js/core';

export function hasAbility(actor: UsesAbilities, ability: any): boolean {
  try {
    ability.as(actor);
    return true;
  } catch {
    return false;
  }
}
