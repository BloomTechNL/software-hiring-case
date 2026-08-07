import { JSONObject } from '@technical/types';

import { EventEnvelope, EventStore, StoredEvent } from '../event-store/event-store';
import { EventStoreFolder } from '../event-store/event-store-folder';
import { StreamPath } from '../event-store/stream-path';
import { DoesNotExist } from '../repository/repository';
import { TableMutation } from '../table';
import { TableMutationMapper } from './table-mutation-mapper';

export interface EventStreamMapper<T> {
  eventPaths(): StreamPath[];
  mapStream(streamId: StreamPath, upToGlobalEventNumber: bigint): Promise<T | DoesNotExist>;
}

export class FoldAndFormatMapper<E, StateType, RecordType extends JSONObject>
  implements TableMutationMapper<E, RecordType>, EventStreamMapper<RecordType | DoesNotExist>
{
  constructor(
    private readonly eventStore: EventStore<E>,
    private readonly targetEventStream: StreamPath,
    private readonly fold: (
      state: StateType | DoesNotExist,
      envelope: EventEnvelope<E>
    ) => StateType | DoesNotExist,
    private readonly format: (state: StateType) => RecordType | Promise<RecordType>
  ) {}

  eventPaths(): StreamPath[] {
    return [this.targetEventStream];
  }

  async mapStream(
    streamId: StreamPath,
    upToGlobalEventNumber: bigint
  ): Promise<RecordType | DoesNotExist> {
    const folder = new EventStoreFolder(this.eventStore);

    const foldResult = await folder.fold(
      {
        upToGlobalEventNumber,
        eventStreamPath: streamId,
      },
      new DoesNotExist(),
      this.fold
    );

    if (foldResult.value instanceof DoesNotExist) {
      return foldResult.value;
    }
    return this.format(foldResult.value);
  }

  async map(event: StoredEvent<E>): Promise<TableMutation<RecordType>[]> {
    const streamId = event.eventId.eventStreamId;
    if (!streamId.isPartOf(this.targetEventStream)) {
      return [];
    }

    const record = await this.mapStream(streamId, event.globalEventNumber);

    if (record instanceof DoesNotExist) {
      return [];
    }
    return [{ action: 'upsert', values: record }];
  }
}
