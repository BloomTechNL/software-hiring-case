import { DoesNotExist, EventEnvelope, Repository } from '@technical/event-store';
import { UUID } from '@technical/types';
import { Color } from '@technical/types';

export type FlowerId = UUID;
export type FlowerName = string;
export type FlowerColor = string;
export type FlowerStatus = 'InStorage' | 'OnShelf';

export interface Flower {
  id: FlowerId;
  name: FlowerName;
  color: Color;
  status: FlowerStatus;
}

export class FlowerAdded {
  constructor(public readonly payload: { name: FlowerName; color: FlowerColor }) {}
}

export class FlowerPutOnShelf {}

export type FlowerDomainEvent = FlowerAdded | FlowerPutOnShelf;

export function foldFlower(
  state: Flower | DoesNotExist,
  envelope: EventEnvelope<FlowerDomainEvent>
): Flower | DoesNotExist {
  const deriveIdFromStream = (): FlowerId => {
    const streamIdAsString = envelope.eventId.eventStreamId.toString();
    const uuidStr = streamIdAsString.split('/').pop() as string;
    return UUID.fromString(uuidStr);
  };

  if (state instanceof DoesNotExist) {
    if (envelope.event instanceof FlowerAdded) {
      return {
        id: deriveIdFromStream(),
        name: envelope.event.payload.name,
        color: Color.parse(envelope.event.payload.color).throw(),
        status: 'InStorage',
      };
    }
  }

  if (!(state instanceof DoesNotExist)) {
    if (envelope.event instanceof FlowerPutOnShelf) {
      return { ...state, status: 'OnShelf' };
    }
  }

  return state;
}

export type FlowerRepository = Repository<FlowerId, Flower | DoesNotExist, FlowerDomainEvent>;
