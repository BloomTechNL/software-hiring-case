import { Resolver } from '@technical/composition';
import { Context } from '../context-provider';
import { CreateNewFlowerHandler } from '../../modules/flower-management/handlers/create-new-flower';
import { flowerRepository } from './flower-repository';
import { GetFlowersHandler } from '../../modules/flower-management/handlers/get-flowers';
import { syncFlowersProjection } from './flower-projection';
import { UpdateProjection } from '../../modules/organisation-management/handlers/update-projection';
import { ProjectionRegistry } from './projection-registry';
import { PutFlowerOnShelfHandler } from '../../modules/flower-management/handlers/put-flower-on-shelf';

export function registerAllInstances() {
  Resolver.register<CreateNewFlowerHandler, Context>(
    CreateNewFlowerHandler,
    (scope) => new CreateNewFlowerHandler(flowerRepository(scope))
  );

  Resolver.register<GetFlowersHandler, Context>(
    GetFlowersHandler,
    (scope) => new GetFlowersHandler(syncFlowersProjection(scope))
  );

  Resolver.register<PutFlowerOnShelfHandler, Context>(
    PutFlowerOnShelfHandler,
    (scope) => new PutFlowerOnShelfHandler(flowerRepository(scope))
  );

  Resolver.register<UpdateProjection, Context>(
    UpdateProjection,
    (scope) => new UpdateProjection(ProjectionRegistry.getForScope(scope))
  );
}
