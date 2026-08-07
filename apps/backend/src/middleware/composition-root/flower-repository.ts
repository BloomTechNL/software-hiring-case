import { RequestScope } from '@technical/composition';
import { Context } from '../context-provider';
import { DoesNotExist, Repository } from '@technical/event-store';
import { organisatieEventStore } from './organisatie-event-store';
import { UUID } from '@technical/types';
import { streamPath } from './stream-path';
import { clock } from './clock';
import {
  Flower,
  FlowerDomainEvent,
  foldFlower,
} from '../../modules/flower-management/flower-domain';
import {
  deserializeFlowerStream,
  serializeFlowerStream,
} from '../../modules/flower-management/flower-serializers';

export function flowerRepository(scope: RequestScope<Context>) {
  return scope.resolve(
    () =>
      new Repository<UUID, Flower | DoesNotExist, FlowerDomainEvent>(
        organisatieEventStore(scope),
        (id: UUID) => streamPath('flower-management', 'flower', id.toString()),
        () => new DoesNotExist(),
        foldFlower,
        clock(scope),
        deserializeFlowerStream,
        serializeFlowerStream
      )
  );
}
