import { Err, Ok, Result } from '@technical/result-monad';

export class NonEmptyString {
  public readonly value: string;

  constructor(value: string) {
    if (value.trim().length === 0) {
      throw new Error('Value cannot be empty');
    }
    this.value = value;
  }

  public equals(other: NonEmptyString): boolean {
    return this.value === other.value;
  }

  public toString() {
    return this.value;
  }

  public static parse(value: string): Result<NonEmptyString, string> {
    if (value.trim().length === 0) {
      return new Err('IsLeeg');
    }
    return new Ok(new NonEmptyString(value));
  }

  public static orNull(value?: string | null) {
    if (!value) return null;
    return new NonEmptyString(value);
  }
}
