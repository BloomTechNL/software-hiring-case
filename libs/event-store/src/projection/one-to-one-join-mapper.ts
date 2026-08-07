import { JSONObject } from '@technical/types';

import { StoredEvent } from '../event-store/event-store';
import { StreamPath } from '../event-store/stream-path';
import { DoesNotExist } from '../repository/repository';
import { TableMutation, WhereClause } from '../table';
import { EventStreamMapper } from './fold-and-format-mapper';
import { TableMutationMapper } from './table-mutation-mapper';

export class OneToOneJoinMapper<
  EventType,
  LeftType extends JSONObject,
  RightType,
  ReferenceType,
  TargetKey extends string = string,
> implements TableMutationMapper<EventType, LeftType & Record<TargetKey, RightType | null>> {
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

  async fetchRightValue(reference: ReferenceType, eventNumber: bigint): Promise<RightType | null> {
    const streamPath = this.referenceToPath(reference);
    const value = await this.right.mapStream(streamPath, eventNumber);
    if (value instanceof DoesNotExist) {
      return null;
    }
    return value;
  }

  async fetchRightValues(reference: ReferenceType, eventNumber: bigint): Promise<RightType | null> {
    return this.fetchRightValue(reference, eventNumber);
  }

  async mapLeftMutation(
    mutation: TableMutation<LeftType>,
    eventNumber: bigint
  ): Promise<TableMutation<LeftType & Record<TargetKey, RightType | null>>> {
    switch (mutation.action) {
      case 'insert':
      case 'upsert': {
        const rightValue = await this.fetchRightValues(
          mutation.values[this.referenceKey] as ReferenceType,
          eventNumber
        );
        return {
          action: mutation.action,
          values: {
            ...mutation.values,
            [this.targetKey]: rightValue,
          },
        };
      }
      case 'delete':
        return {
          action: 'delete',
          where: mutation.where as WhereClause<LeftType & Record<TargetKey, RightType | null>>,
        };
      case 'update': {
        const reference = mutation.values[this.referenceKey];
        if (!reference) {
          return {
            action: 'update',
            values: mutation.values as Partial<LeftType & Record<TargetKey, RightType | null>>,
            where: mutation.where as WhereClause<LeftType & Record<TargetKey, RightType | null>>,
          };
        }
        const rightValue = await this.fetchRightValues(reference as ReferenceType, eventNumber);
        return {
          action: 'update',
          values: {
            ...mutation.values,
            [this.targetKey]: rightValue,
          } as Partial<LeftType & Record<TargetKey, RightType | null>>,
          where: mutation.where as WhereClause<LeftType & Record<TargetKey, RightType | null>>,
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
  ): Promise<TableMutation<LeftType & Record<TargetKey, RightType | null>>> {
    const record = await this.right.mapStream(streamId, eventNumber);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const where: any = {};
    where[this.referenceKey] = this.pathToReference(streamId);
    const rightValues = record instanceof DoesNotExist ? [] : [record];
    return {
      action: 'update',
      values: {
        [this.targetKey]: rightValues,
      } as unknown as Partial<LeftType & Record<TargetKey, RightType | null>>,
      where,
    };
  }

  async map(
    event: StoredEvent<EventType>
  ): Promise<TableMutation<LeftType & Record<TargetKey, RightType | null>>[]> {
    const result: TableMutation<LeftType & Record<TargetKey, RightType | null>>[] = [];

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
