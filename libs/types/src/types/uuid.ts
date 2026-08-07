import { Err, Ok, Result } from '@technical/result-monad';
import { v4, validate, version } from 'uuid';

export class UUID {
  private constructor(private readonly value: string) {}

  static parse(value: string): Result<UUID, 'InvalidUUID'> {
    if (!validate(value) || version(value) !== 4) return new Err('InvalidUUID');
    return new Ok(new UUID(value));
  }

  static generate(): UUID {
    return new UUID(v4());
  }

  equals(other: UUID): boolean {
    return this.value == other.value;
  }

  static fromString(uuidString: string): UUID {
    if (!validate(uuidString) || version(uuidString) !== 4) throw new Error();
    return new UUID(uuidString);
  }

  toString(): string {
    return this.value;
  }
}
