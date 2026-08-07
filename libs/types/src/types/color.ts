import { Err, Ok, Result } from '@technical/result-monad';

type ParseError = 'InvalidColor';

export class Color {
  private static COLOR_HEX_REGEX = /^#?([a-fA-F0-9]{6}|[a-fA-F0-9]{3})$/;
  private constructor(private readonly value: string) {}

  static parse(value: string): Result<Color, ParseError> {
    if (!Color.COLOR_HEX_REGEX.test(value)) {
      return new Err('InvalidColor');
    }
    return new Ok(new Color(value.startsWith('#') ? value : `#${value}`));
  }

  toString(): string {
    return this.value;
  }

  equals(other: Color): boolean {
    return this.value.toLowerCase() === other.value.toLowerCase();
  }
}
