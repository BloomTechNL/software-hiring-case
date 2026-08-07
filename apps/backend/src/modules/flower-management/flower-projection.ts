import { DoesNotExist, Table } from '@technical/event-store';
import { Flower } from './flower-domain';

export type FlowerRecord = {
  id: string;
  name: string;
  color: string;
  status: string;
};

export function flowerRecordMap(state: Flower | DoesNotExist): FlowerRecord {
  if (state instanceof DoesNotExist) {
    throw new Error('Flower does not exist');
  }
  return {
    id: state.id.toString(),
    name: state.name,
    color: state.color.toString(),
    status: state.status,
  };
}

export const flowerTable: Table<FlowerRecord> = {
  columns: {
    id: { type: 'TEXT', primaryKey: true },
    name: { type: 'TEXT' },
    color: { type: 'TEXT' },
    status: { type: 'TEXT' },
  },
};
