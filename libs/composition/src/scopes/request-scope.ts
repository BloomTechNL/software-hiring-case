import { AppScope } from './app-scope';

type Factory<T> = () => T;

export class RequestScope<CT> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private instances = new Map<string, any>();

  constructor(
    public readonly appScope: AppScope,
    public readonly context: CT
  ) {}

  resolve<T>(factory: Factory<T>, key?: string): T {
    const id = factory.toString() + (key || '');
    if (!this.instances.has(id)) {
      const instance = factory();
      this.instances.set(id, instance);
    }
    return this.instances.get(id);
  }
}
