/* eslint-disable @typescript-eslint/no-explicit-any */

type Factory<T> = () => T;

export class AppScope {
  public static instance = new AppScope();
  private instances = new Map<string, any>();

  resolve<T>(factory: Factory<T>): T {
    const key = factory.toString();
    if (!this.instances.has(key)) {
      const instance = factory();
      this.instances.set(key, instance);
    }
    return this.instances.get(key);
  }
}
