import { RequestScope } from '@technical/composition';
import { Context } from '../context-provider';
import { TableProjectionUpdater, TableProjectionUpdaters } from '@technical/event-store';

export class ProjectionRegistry {
  private static factories: ((scope: RequestScope<Context>) => TableProjectionUpdater<any, any>)[] =
    [];
  private static platformFactories: ((
    scope: RequestScope<Context>
  ) => TableProjectionUpdater<any, any>)[] = [];

  public static registerProjection(
    factory: (scope: RequestScope<Context>) => TableProjectionUpdater<any, any>
  ) {
    ProjectionRegistry.factories.push(factory);
  }

  public static numberOfProjections(): number {
    return this.factories.length;
  }

  public static registerPlatformProjection(
    factory: (scope: RequestScope<Context>) => TableProjectionUpdater<any, any>
  ) {
    ProjectionRegistry.platformFactories.push(factory);
  }

  public static getForScope(scope: RequestScope<Context>): TableProjectionUpdaters {
    if (scope.context.organisationId.isPresent()) {
      return new TableProjectionUpdaters(
        ProjectionRegistry.factories.map((factory) => factory(scope))
      );
    }
    return new TableProjectionUpdaters(
      ProjectionRegistry.platformFactories.map((factory) => factory(scope))
    );
  }
}
