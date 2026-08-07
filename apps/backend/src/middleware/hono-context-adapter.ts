import type { MiddlewareHandler } from 'hono';
import { getEnvironment } from '../environment';
import { SimpleContextProvider, type ContextProvider } from './context-provider';
import { Missing, Present } from '@technical/optional-monad';

export type HonoEnv = {
  Variables: {
    contextProvider: ContextProvider;
  };
};

export const honoContextAdapter = (): MiddlewareHandler<HonoEnv> => {
  return async (c, next) => {
    const environment = getEnvironment();
    console.log(`The environment is: ${environment}`);

    // Example: extract the organisation from headers (if any)
    const organisationId = parseOrganisationHeader(c.req.header('X-Organisatie-Id'));

    const contextProvider = new SimpleContextProvider({
      authToken: 'some-auth-token',
      context: {
        organisationId:
          organisationId !== null ? new Present(organisationId) : new Missing<number>(),
      },
    });

    c.set('contextProvider', contextProvider);

    await next();

    await contextProvider.commit();
  };
};

function parseOrganisationHeader(header: string | undefined): number | null {
  if (!header) {
    return null;
  }
  const orgId = Number(header);
  if (isNaN(orgId)) {
    return null;
  }
  return orgId;
}
