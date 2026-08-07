export interface FlowerAddedV1 {
  eventType: 'FlowerAddedV1';
  payload: {
    name: string;
    color: string;
  };
}

export interface FlowerPutOnShelfV1 {
  eventType: 'FlowerPutOnShelfV1';
  payload: Record<string, never>;
}

export type FlowerEvent = FlowerAddedV1 | FlowerPutOnShelfV1;
