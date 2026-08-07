import { FlowerAdded, FlowerDomainEvent, FlowerPutOnShelf } from './flower-domain';
import { FlowerEvent } from './flower-events';

export function deserializeFlowerStream(serializedEvent: FlowerEvent): FlowerDomainEvent[] {
  switch (serializedEvent.eventType) {
    case 'FlowerAddedV1':
      return [
        new FlowerAdded({
          name: serializedEvent.payload.name,
          color: serializedEvent.payload.color,
        }),
      ];
    case 'FlowerPutOnShelfV1':
      return [new FlowerPutOnShelf()];
    default:
      return [];
  }
}

export function serializeFlowerStream(event: FlowerDomainEvent): FlowerEvent[] {
  if (event instanceof FlowerAdded) {
    return [
      {
        eventType: 'FlowerAddedV1',
        payload: {
          name: event.payload.name,
          color: event.payload.color,
        },
      },
    ];
  }
  if (event instanceof FlowerPutOnShelf) {
    return [{ eventType: 'FlowerPutOnShelfV1', payload: {} }];
  }
  return [];
}
