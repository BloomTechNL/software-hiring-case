import { SystemClock } from '@technical/clock';
import { JSONObject } from '@technical/types';
import { beforeEach, describe, expect, it } from 'vitest';

import { StoredEvent } from '../event-store/event-store';
import { StreamPath } from '../event-store/stream-path';
import { DoesNotExist } from '../repository/repository';
import { TableMutation, UpdateRow } from '../table';
import { EventStreamMapper } from './fold-and-format-mapper';
import { OneToOneJoinMapper } from './one-to-one-join-mapper';
import { TableMutationMapper } from './table-mutation-mapper';

interface LeftRecord extends JSONObject {
  id: string;
  name: string;
  organizationId: string;
}

interface RightRecord extends JSONObject {
  organizationName: string;
  location: string;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
class FakeLeftMapper implements TableMutationMapper<any, LeftRecord> {
  private mutations = new Map<string, TableMutation<LeftRecord>[]>();

  setMutationsForEvent(eventStreamId: StreamPath, mutations: TableMutation<LeftRecord>[]): void {
    this.mutations.set(eventStreamId.toString(), mutations);
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  async map(event: StoredEvent<any>): Promise<TableMutation<LeftRecord>[]> {
    return this.mutations.get(event.eventId.eventStreamId.toString()) || [];
  }

  eventPaths(): StreamPath[] {
    return [StreamPath.fromString('user')];
  }
}

class FakeExtensionMapper implements EventStreamMapper<RightRecord> {
  private store = new Map<string, RightRecord>();

  setRecord(streamPath: string, record: RightRecord): void {
    this.store.set(streamPath, record);
  }

  async mapStream(
    streamPath: StreamPath,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    eventNumber: bigint
  ): Promise<RightRecord | DoesNotExist> {
    const record = this.store.get(streamPath.toString());
    if (record) {
      return record;
    }
    return new DoesNotExist();
  }

  eventPaths(): StreamPath[] {
    return [StreamPath.fromString('organization')];
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function storedEventWithStreamId(streamId: StreamPath): Promise<StoredEvent<any>> {
  return {
    eventId: {
      eventStreamId: streamId,
      eventNumber: 1,
    },
    globalEventNumber: BigInt(100),
    event: { type: 'UserCreated' },
    eventTime: await new SystemClock().now(),
  };
}

describe('ExtensionMapper', () => {
  let fakeMapper: FakeLeftMapper;
  let fakeExtensionMapper: FakeExtensionMapper;
  let referenceToPath: (reference: string) => StreamPath;
  let pathToReference: (path: StreamPath) => string;
  let extensionMapperInstance: OneToOneJoinMapper<
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    any,
    LeftRecord,
    RightRecord,
    string,
    'organization'
  >;

  beforeEach(() => {
    fakeMapper = new FakeLeftMapper();
    fakeExtensionMapper = new FakeExtensionMapper();

    referenceToPath = (reference: string) => StreamPath.fromString(`organization/${reference}`);
    pathToReference = (path: StreamPath) => path.toString().split('/')[1];

    extensionMapperInstance = new OneToOneJoinMapper(
      fakeMapper,
      fakeExtensionMapper,
      'organizationId',
      'organization',
      referenceToPath,
      pathToReference
    );
  });

  it('should map left mutations when event is for left stream', async () => {
    fakeExtensionMapper.setRecord('organization/org-123', {
      organizationName: 'ACME',
      location: 'NYC',
    });

    const leftMutations: TableMutation<LeftRecord>[] = [
      {
        action: 'insert',
        values: {
          id: 'user-1',
          name: 'Alice',
          organizationId: 'org-123',
        },
      },
    ];
    fakeMapper.setMutationsForEvent(StreamPath.fromString('user/user-1'), leftMutations);

    const event = await storedEventWithStreamId(StreamPath.fromString('user/user-1'));

    const result = await extensionMapperInstance.map(event);

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      action: 'insert',
      values: {
        id: 'user-1',
        name: 'Alice',
        organizationId: 'org-123',
        organization: {
          organizationName: 'ACME',
          location: 'NYC',
        },
      },
    });
  });

  it('should map both left and right mutations when event is for right stream', async () => {
    fakeExtensionMapper.setRecord('organization/org-123', {
      organizationName: 'Updated Org',
      location: 'Chicago',
    });

    fakeMapper.setMutationsForEvent(StreamPath.fromString('organization/org-123'), []);

    const event = await storedEventWithStreamId(StreamPath.fromString('organization/org-123'));
    const result = await extensionMapperInstance.map(event);

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      action: 'update',
      values: {
        organization: [
          {
            organizationName: 'Updated Org',
            location: 'Chicago',
          },
        ],
      },
      where: { organizationId: 'org-123' },
    });
  });

  it('should map multiple left mutations', async () => {
    fakeExtensionMapper.setRecord('organization/org-1', {
      organizationName: 'Org1',
      location: 'NYC',
    });
    fakeExtensionMapper.setRecord('organization/org-2', {
      organizationName: 'Org2',
      location: 'LA',
    });

    const leftMutations: TableMutation<LeftRecord>[] = [
      {
        action: 'insert',
        values: {
          id: 'user-1',
          name: 'Alice',
          organizationId: 'org-1',
        },
      },
      {
        action: 'insert',
        values: { id: 'user-2', name: 'Bob', organizationId: 'org-2' },
      },
    ];
    fakeMapper.setMutationsForEvent(StreamPath.fromString('user/user-1'), leftMutations);

    const event = await storedEventWithStreamId(StreamPath.fromString('user/user-1'));

    const result = await extensionMapperInstance.map(event);

    expect(result).toHaveLength(2);
    expect(result[0]).toMatchObject({
      action: 'insert',
      values: { id: 'user-1', organization: { organizationName: 'Org1', location: 'NYC' } },
    });
    expect(result[1]).toMatchObject({
      action: 'insert',
      values: { id: 'user-2', organization: { organizationName: 'Org2', location: 'LA' } },
    });
  });

  it('should not create right mutation when event stream does not match extension paths', async () => {
    fakeMapper.setMutationsForEvent(StreamPath.fromString('other/stream-123'), []);

    const event = await storedEventWithStreamId(StreamPath.fromString('other/stream-123'));
    const result = await extensionMapperInstance.map(event);

    expect(result).toHaveLength(0);
  });

  it('should map left mutation with null organization when there is no matching right record', async () => {
    const leftMutations: TableMutation<LeftRecord>[] = [
      {
        action: 'insert',
        values: {
          id: 'user-1',
          name: 'Alice',
          organizationId: 'org-999',
        },
      },
    ];
    fakeMapper.setMutationsForEvent(StreamPath.fromString('user/user-1'), leftMutations);

    const event = await storedEventWithStreamId(StreamPath.fromString('user/user-1'));

    const result = await extensionMapperInstance.map(event);

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      action: 'insert',
      values: {
        id: 'user-1',
        name: 'Alice',
        organizationId: 'org-999',
        organization: null,
      },
    });
  });

  it('should map update mutation when the reference column changes to a different organization', async () => {
    fakeExtensionMapper.setRecord('organization/org-456', {
      organizationName: 'New Organization',
      location: 'Boston',
    });

    const leftMutations: TableMutation<LeftRecord>[] = [
      {
        action: 'update',
        values: { organizationId: 'org-456' },
        where: { id: 'user-1' },
      },
    ];
    fakeMapper.setMutationsForEvent(StreamPath.fromString('user/user-1'), leftMutations);

    const event = await storedEventWithStreamId(StreamPath.fromString('user/user-1'));

    const result = await extensionMapperInstance.map(event);

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      action: 'update',
      values: {
        organizationId: 'org-456',
        organization: {
          organizationName: 'New Organization',
          location: 'Boston',
        },
      },
      where: { id: 'user-1' },
    });
  });

  it('should map update mutation without extension when the reference column is not changed', async () => {
    const leftMutations: TableMutation<LeftRecord>[] = [
      {
        action: 'update',
        values: { name: 'Alice Updated' },
        where: { id: 'user-1' },
      },
    ];
    fakeMapper.setMutationsForEvent(StreamPath.fromString('user/user-1'), leftMutations);

    const event = await storedEventWithStreamId(StreamPath.fromString('user/user-1'));

    const result = await extensionMapperInstance.map(event);

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      action: 'update',
      values: {
        name: 'Alice Updated',
      },
      where: { id: 'user-1' },
    });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect((result[0] as UpdateRow<any>).values).not.toHaveProperty('organization');
  });

  it('should map upsert mutation with organization extension', async () => {
    fakeExtensionMapper.setRecord('organization/org-789', {
      organizationName: 'Upsert Org',
      location: 'Seattle',
    });

    const leftMutations: TableMutation<LeftRecord>[] = [
      {
        action: 'upsert',
        values: {
          id: 'user-3',
          name: 'Charlie',
          organizationId: 'org-789',
        },
      },
    ];
    fakeMapper.setMutationsForEvent(StreamPath.fromString('user/user-3'), leftMutations);

    const event = await storedEventWithStreamId(StreamPath.fromString('user/user-3'));

    const result = await extensionMapperInstance.map(event);

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      action: 'upsert',
      values: {
        id: 'user-3',
        name: 'Charlie',
        organizationId: 'org-789',
        organization: {
          organizationName: 'Upsert Org',
          location: 'Seattle',
        },
      },
    });
  });

  it('should map delete mutation without extension', async () => {
    const leftMutations: TableMutation<LeftRecord>[] = [
      {
        action: 'delete',
        where: { id: 'user-1' },
      },
    ];
    fakeMapper.setMutationsForEvent(StreamPath.fromString('user/user-1'), leftMutations);

    const event = await storedEventWithStreamId(StreamPath.fromString('user/user-1'));

    const result = await extensionMapperInstance.map(event);

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      action: 'delete',
      where: { id: 'user-1' },
    });
  });
});
