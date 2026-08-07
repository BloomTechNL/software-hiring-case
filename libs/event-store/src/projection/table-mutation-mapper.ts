import { JSONObject } from '@technical/types';

import { EventEnvelope } from '../event-store/event-store';
import { StreamPath } from '../event-store/stream-path';
import { TableMutation } from '../table';

interface TableMutationMapper<E, RecordType extends JSONObject> {
  eventPaths(): StreamPath[];
  map(event: EventEnvelope<E>): Promise<TableMutation<RecordType>[]>;
}

export type { TableMutationMapper };
