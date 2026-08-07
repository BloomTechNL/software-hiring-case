import { Ability, UsesAbilities } from '@serenity-js/core';

const usedOrganisatieIds = new Set<number>();

function generateUniqueOrganisatieId(): number {
  let id: number;
  do {
    id = Math.floor(Math.random() * 100000000);
  } while (usedOrganisatieIds.has(id));
  usedOrganisatieIds.add(id);
  return id;
}

export class ScenarioContext {
  private organisatie: OrganisatieContext;
  private actorContexts: Map<UsesAbilities, ActorContext>;

  constructor() {
    this.actorContexts = new Map<UsesAbilities, ActorContext>();
    const organisatieId = generateUniqueOrganisatieId();
    const organisatieName = `Organisatie ${organisatieId}`;
    const organisatieCode = `ORG-${organisatieId}`;
    this.organisatie = {
      id: organisatieId,
      name: organisatieName,
      code: organisatieCode,
    };
  }

  getOrganisatieContext(): OrganisatieContext {
    if (!this.organisatie) {
      throw new Error('Organisatie context is not set');
    }
    return this.organisatie;
  }

  setOrganisatieContext(organisatie: OrganisatieContext): ScenarioContext {
    this.organisatie = organisatie;
    return this;
  }

  getActorContexts(): Map<UsesAbilities, ActorContext> {
    return this.actorContexts;
  }
}

interface OrganisatieContext {
  id: number;
  name: string;
  code: string;
}

export class AccessScenarioContext extends Ability {
  constructor(public context: ScenarioContext) {
    super();
  }

  public getActorContext(actor: UsesAbilities): ActorContext {
    const actorContext = this.context.getActorContexts().get(actor);
    if (!actorContext) {
      throw new Error('ActorContext not found for actor');
    }
    return actorContext;
  }
}

export class ActorContext {
  private name?: string;

  public setName(name: string): ActorContext {
    this.name = name;
    return this;
  }

  public getName(): string {
    if (!this.name) throw new Error('Name is not set');
    return this.name;
  }
}
