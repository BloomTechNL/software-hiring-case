import { describe, it, expect } from 'vitest';
import { Naam } from './naam';

describe('Name', () => {
  describe('parse', () => {
    it('should successfully parse valid name', () => {
      const result = Naam.parse('John Doe');

      expect(result.isOk()).toBe(true);
      if (result.isOk()) {
        expect(result.value.value).toBe('John Doe');
      }
    });

    it('should trim whitespace', () => {
      const result = Naam.parse('  John Doe  ');

      expect(result.isOk()).toBe(true);
      if (result.isOk()) {
        expect(result.value.value).toBe('John Doe');
      }
    });

    it('should normalize to NFC', () => {
      // é can be represented as single character (U+00E9) or combining chars (U+0065 U+0301)
      const combining = 'Jose\u0301'; // José with combining accent
      const result = Naam.parse(combining);

      expect(result.isOk()).toBe(true);
      if (result.isOk()) {
        expect(result.value.value).toBe('José'); // NFC normalized
        expect(result.value.value.length).toBe(4);
      }
    });

    it('should reject empty string', () => {
      const result = Naam.parse('');

      expect(result.isErr()).toBe(true);
      if (result.isErr()) {
        expect(result.value).toBe('IsLeeg');
      }
    });

    it('should reject whitespace-only string', () => {
      const result = Naam.parse('   ');

      expect(result.isErr()).toBe(true);
      if (result.isErr()) {
        expect(result.value).toBe('IsLeeg');
      }
    });

    it('should reject string longer than 100 characters', () => {
      const longName = 'a'.repeat(101);
      const result = Naam.parse(longName);

      expect(result.isErr()).toBe(true);
      if (result.isErr()) {
        expect(result.value).toBe('TeLang');
      }
    });

    it('should accept string with exactly 100 characters', () => {
      const name = 'a'.repeat(100);
      const result = Naam.parse(name);

      expect(result.isOk()).toBe(true);
      if (result.isOk()) {
        expect(result.value.value.length).toBe(100);
      }
    });

    it('should accept string with 1 character', () => {
      const result = Naam.parse('a');

      expect(result.isOk()).toBe(true);
      if (result.isOk()) {
        expect(result.value.value).toBe('a');
      }
    });
  });
});
