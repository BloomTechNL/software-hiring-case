import { Ability } from '@serenity-js/core';
import { hc } from 'hono/client';
import { app } from '../../index';
import { flowerRouter } from '../../modules/flower-management/flower-router';

export class NotAllowedBySystem extends Error {}

export class UseApi extends Ability {
  private readonly client: ReturnType<typeof hc<typeof flowerRouter>>;

  constructor(orgId: string) {
    super();
    this.client = hc<typeof flowerRouter>('http://localhost', {
      fetch: async (input: string | Request | URL, init?: RequestInit) => {
        const res = await app.fetch(new Request(input, init));
        if (res.status >= 400 && res.status < 500) {
          throw new NotAllowedBySystem(`${res.status}`);
        }
        return res;
      },
      headers: { 'X-Organisatie-Id': orgId },
    });
  }

  getClient() {
    return this.client;
  }
}
