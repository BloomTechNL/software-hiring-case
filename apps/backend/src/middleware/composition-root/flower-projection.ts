import { RequestScope } from '@technical/composition';
import {
  DoesNotExist,
  FoldAndFormatMapper,
  SyncTableProjectionReader,
} from '@technical/event-store';
import { Context } from '../context-provider';
import { getProjectionId } from './projection-id';
import { flowerRecordMap, flowerTable } from '../../modules/flower-management/flower-projection';
import { tableProjectionReader, tableProjectionUpdater } from './projection-factories';
import { ProjectionRegistry } from './projection-registry';
import { organisatieEventStore } from './organisatie-event-store';
import { streamPath } from './stream-path';
import { deserializeFlowerStream } from '../../modules/flower-management/flower-serializers';
import { FlowerEvent } from '../../modules/flower-management/flower-events';
import { Flower, foldFlower } from '../../modules/flower-management/flower-domain';

export function syncFlowersProjection(scope: RequestScope<Context>) {
  return scope.resolve(
    () =>
      new SyncTableProjectionReader(
        tableProjectionReader(
          scope,
          getProjectionId(scope.context.organisationId.throwIfMissing(), 'flowers'),
          flowerTable
        ),
        writer(scope)
      )
  );
}

ProjectionRegistry.registerProjection(writer);

function writer(scope: RequestScope<Context>) {
  return tableProjectionUpdater(
    scope,
    'organisatie',
    new FoldAndFormatMapper(
      organisatieEventStore(scope),
      streamPath('flower-management', 'flower'),
      (state, envelope) =>
        deserializeFlowerStream(envelope.event as FlowerEvent)
          .map((event) => ({ ...envelope, event }))
          .reduce(foldFlower, state),
      (state: Flower | DoesNotExist) => flowerRecordMap(state)
    ),
    getProjectionId(scope.context.organisationId.throwIfMissing(), 'flowers'),
    flowerTable
  );
}
