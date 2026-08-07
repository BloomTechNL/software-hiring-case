import { actorCalled } from '@serenity-js/core';
import { AccessScenarioContext, ActorContext, ScenarioContext } from './access-scenario-context';
import { UseApi } from './abilities/useApi';
import { Wait } from './abilities/wait';

export function flowerShopOwnerFlorence(context: ScenarioContext) {
  const actorName = 'Florence';
  let actor = actorCalled(actorName);
  context.getActorContexts().set(actor, new ActorContext().setName(actorName));
  actor = actor
    .whoCan(new UseApi(context.getOrganisatieContext().id.toString()))
    .whoCan(new AccessScenarioContext(context))
    .whoCan(new Wait());
  return actor;
}
