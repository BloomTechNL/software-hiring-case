/* eslint-disable @typescript-eslint/no-explicit-any   */
/* eslint-disable @typescript-eslint/no-unsafe-function-type   */

import { RequestScope } from '../scopes/request-scope';

type Factory<T, CT> = (requestScope: RequestScope<CT>) => T;

export class Resolver<CT> {
  private static registry = new Map<Function, Factory<any, any>>();
  private static registered = false;
  private instances = new Map<Function, any>();

  constructor(
    private readonly requestScope: RequestScope<CT>,
    private readonly registerAll: () => void
  ) {}

  static register<T, CT>(token: new (...args: any[]) => T, factory: Factory<T, CT>): void {
    this.registry.set(token, factory);
  }

  async resolve<T>(token: new (...args: any[]) => T): Promise<T> {
    if (!Resolver.registered) {
      this.registerAll();
      Resolver.registered = true;
    }
    if (this.instances.has(token)) {
      return this.instances.get(token);
    }

    const factory = Resolver.registry.get(token);
    if (!factory) {
      throw new Error(`No provider found for ${token.name}`);
    }

    const instance = factory(this.requestScope);
    this.instances.set(token, instance);
    return instance;
  }
}
