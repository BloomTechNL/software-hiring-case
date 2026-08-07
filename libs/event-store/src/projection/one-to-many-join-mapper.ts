import { JSONObject, JSONValue } from '@technical/types';

import { StoredEvent } from '../event-store/event-store';
import { StreamPath } from '../event-store/stream-path';
import { DoesNotExist } from '../repository/repository';
import { TableMutation, WhereClause } from '../table';
import { EventStreamMapper } from './fold-and-format-mapper';
import { TableMutationMapper } from './table-mutation-mapper';

type ExtensionType<TargetKey extends string, RightType, ReferenceType> = Record<
  TargetKey,
  (RightType & { reference: ReferenceType })[]
>;

export class OneToManyJoinMapper<
  EventType,
  LeftType extends JSONObject,
  RightType,
  ReferenceType,
  TargetKey extends string = string,
> implements TableMutationMapper<
  EventType,
  LeftType & ExtensionType<TargetKey, RightType, ReferenceType>
> {
  constructor(
    private readonly left: TableMutationMapper<EventType, LeftType>,
    private readonly right: EventStreamMapper<RightType>,
    private readonly referenceKey: keyof LeftType,
    private readonly targetKey: TargetKey,
    private readonly referenceToPath: (reference: ReferenceType) => StreamPath,
    private readonly pathToReference: (path: StreamPath) => ReferenceType
  ) {}

  eventPaths(): StreamPath[] {
    return [...this.right.eventPaths(), ...this.left.eventPaths()];
  }

  async fetchRightValue(
    reference: ReferenceType,
    eventNumber: bigint
  ): Promise<(RightType & { reference: ReferenceType })[]> {
    const streamPath = this.referenceToPath(reference);
    const value = await this.right.mapStream(streamPath, eventNumber);
    if (value instanceof DoesNotExist) {
      return [];
    }
    return [{ reference, ...value }];
  }

  async fetchRightValues(
    reference: ReferenceType[],
    eventNumber: bigint
  ): Promise<(RightType & { reference: ReferenceType })[]> {
    const values = await Promise.all(
      reference.map((ref) => this.fetchRightValue(ref, eventNumber))
    );
    return values.flatMap((value) => value);
  }

  async mapLeftMutation(
    mutation: TableMutation<LeftType>,
    eventNumber: bigint
  ): Promise<TableMutation<LeftType & ExtensionType<TargetKey, RightType, ReferenceType>>> {
    switch (mutation.action) {
      case 'insert':
      case 'upsert': {
        const rightValues = await this.fetchRightValues(
          mutation.values[this.referenceKey] as ReferenceType[],
          eventNumber
        );
        return {
          action: mutation.action,
          values: {
            ...mutation.values,
            [this.targetKey]: rightValues,
          },
        };
      }
      case 'delete':
        return {
          action: 'delete',
          where: mutation.where as WhereClause<
            LeftType & ExtensionType<TargetKey, RightType, ReferenceType>
          >,
        };
      case 'update': {
        const reference = mutation.values[this.referenceKey];
        if (!reference) {
          return {
            action: 'update',
            values: mutation.values as Partial<
              LeftType & ExtensionType<TargetKey, RightType, ReferenceType>
            >,
            where: mutation.where as WhereClause<
              LeftType & ExtensionType<TargetKey, RightType, ReferenceType>
            >,
          };
        }
        const rightValue = await this.fetchRightValues(reference as ReferenceType[], eventNumber);
        return {
          action: 'update',
          values: {
            ...mutation.values,
            [this.targetKey]: rightValue,
          } as Partial<LeftType & ExtensionType<TargetKey, RightType, ReferenceType>>,
          where: mutation.where as WhereClause<LeftType & Record<TargetKey, RightType[]>>,
        };
      }
      case 'replaceArrayElement': {
        throw new Error('Not implemented');
      }
      case 'appendArrayElement': {
        throw new Error('Not implemented');
      }
    }
  }

  async mapRightMutation(
    streamId: StreamPath,
    eventNumber: bigint
  ): Promise<TableMutation<LeftType & ExtensionType<TargetKey, RightType, ReferenceType>>> {
    const record = await this.right.mapStream(streamId, eventNumber);
    if (record instanceof DoesNotExist) {
      throw new Error('Not implemented');
    }
    return {
      action: 'replaceArrayElement',
      columns: {
        [this.targetKey]: {
          find: { reference: this.pathToReference(streamId) } as JSONValue,
          replace: { reference: this.pathToReference(streamId), ...record } as RightType,
        },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      } as any,
    };
  }

  async map(
    event: StoredEvent<EventType>
  ): Promise<TableMutation<LeftType & ExtensionType<TargetKey, RightType, ReferenceType>>[]> {
    const result: TableMutation<LeftType & ExtensionType<TargetKey, RightType, ReferenceType>>[] =
      [];

    const leftMutations = await this.left.map(event);
    for (const leftMutation of leftMutations) {
      result.push(await this.mapLeftMutation(leftMutation, event.globalEventNumber));
    }

    if (this.right.eventPaths().some((path) => event.eventId.eventStreamId.isPartOf(path))) {
      result.push(
        await this.mapRightMutation(event.eventId.eventStreamId, event.globalEventNumber)
      );
    }

    return result;
  }
}
