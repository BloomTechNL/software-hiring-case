import { RequestScope, Resolver, AppScope } from '@technical/composition';
import { Optional } from '@technical/optional-monad';
import { Environment, getEnvironment } from '../environment';
import { registerAllInstances } from './composition-root/instances';
import { EventAlreadyExistsError } from '@technical/event-store';
import { unitOfWork } from './composition-root/unit-of-work';
import { Result } from '@technical/result-monad';

export interface ContextProvider {
  isProduction(): boolean;
  organisatieId(): Optional<number>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  resolve<T>(token: new (...args: any[]) => T): Promise<T>;
  commit(): Promise<Result<void, EventAlreadyExistsError>>;
}

export type Context = {
  organisationId: Optional<number>;
};

export class SimpleContextProvider implements ContextProvider {
  private readonly scope: RequestScope<Context>;
  private readonly resolver: Resolver<Context>;
  private readonly selectedOrganisatieId: Optional<number>;
  private readonly authToken: string;

  constructor({ authToken, context }: { authToken: string; context: Context }) {
    this.scope = new RequestScope(AppScope.instance, context);
    this.resolver = new Resolver(this.scope, registerAllInstances);
    this.selectedOrganisatieId = context.organisationId;
    this.authToken = authToken;
  }

  public isProduction(): boolean {
    return getEnvironment() === Environment.PRODUCTION;
  }

  public organisatieId(): Optional<number> {
    return this.selectedOrganisatieId;
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  public async resolve<T>(token: new (...args: any[]) => T): Promise<T> {
    console.log('Context Provider resolve called', token);
    return await this.resolver.resolve(token);
  }

  async commit(): Promise<Result<void, EventAlreadyExistsError>> {
    return await unitOfWork(this.scope).commit();
  }
}
