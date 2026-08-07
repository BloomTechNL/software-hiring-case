import { JSONObject } from '@technical/types';

export class ProjectionTrackStatus {
  private readonly numberPerEventStore: Map<string, bigint>;

  constructor(numberPerEventStore: Map<string, bigint>) {
    this.numberPerEventStore = new Map(
      Array.from(numberPerEventStore.entries()).filter(([_, value]) => value !== BigInt(0))
    );
  }

  public isNew(): boolean {
    return this.numberPerEventStore.size === 0;
  }

  public static new(): ProjectionTrackStatus {
    return new ProjectionTrackStatus(new Map());
  }

  public getGlobalEventNumber(eventStoreName: string): bigint {
    return this.numberPerEventStore.get(eventStoreName) ?? BigInt(0);
  }

  public updateGlobalEventNumber(eventStoreName: string, newNumber: bigint): ProjectionTrackStatus {
    const updated = new Map(this.numberPerEventStore);
    updated.set(eventStoreName, newNumber);
    return new ProjectionTrackStatus(updated);
  }

  public serialize(): JSONObject {
    const obj: JSONObject = {};
    const sortedKeys = Array.from(this.numberPerEventStore.keys()).sort();
    for (const key of sortedKeys) {
      obj[key] = this.numberPerEventStore.get(key)!.toString();
    }
    return obj;
  }

  public static deserialize(obj: JSONObject): ProjectionTrackStatus {
    const map = new Map<string, bigint>();
    for (const [key, value] of Object.entries(obj)) {
      map.set(key, BigInt(value as string));
    }
    return new ProjectionTrackStatus(map);
  }

  public equals(other: ProjectionTrackStatus): boolean {
    if (this.numberPerEventStore.size !== other.numberPerEventStore.size) {
      return false;
    }
    for (const [key, value] of this.numberPerEventStore.entries()) {
      if (other.numberPerEventStore.get(key) !== value) {
        return false;
      }
    }
    return true;
  }
}
