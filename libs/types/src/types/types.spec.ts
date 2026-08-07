import { describe, it, expect } from 'vitest';
import { NonEmptyString } from './non-empty-string';

describe('NonEmptyString', () => {
  it('should throw an error if the value is empty', () => {
    expect(() => new NonEmptyString('')).toThrow('Value cannot be empty');
  });
});
