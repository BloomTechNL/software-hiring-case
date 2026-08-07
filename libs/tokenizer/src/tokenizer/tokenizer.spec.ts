import { Normalizer } from './tokenizer';
import { describe, it, expect } from 'vitest';

describe('Normalizer.tokenize', () => {
  it('returns empty array for empty string', () => {
    const n = new Normalizer();
    expect(n.tokenize('')).toEqual([]);
  });

  it('returns empty array for string with only separators', () => {
    const n = new Normalizer();
    expect(n.tokenize('   \n\t  ---  … ,,,  ')).toEqual([]);
  });

  it('lowercases text', () => {
    const n = new Normalizer();
    expect(n.tokenize('Hello WORLD')).toEqual(['hello', 'world']);
  });

  it('removes diacritics (NFKD + strip marks)', () => {
    const n = new Normalizer();
    expect(n.tokenize('Café naïve coöperate façade São Tomé')).toEqual([
      'cafe',
      'naive',
      'cooperate',
      'facade',
      'sao',
      'tome',
    ]);
  });

  it('keeps letters and numbers, replaces other chars with single spaces', () => {
    const n = new Normalizer();
    expect(n.tokenize('foo-123_bar,baz!qux')).toEqual(['foo', '123', 'bar', 'baz', 'qux']);
  });

  it('collapses multiple spaces/tabs/newlines to single separators', () => {
    const n = new Normalizer();
    expect(n.tokenize(' one\t\t two \n\n three   four ')).toEqual(['one', 'two', 'three', 'four']);
  });

  it('handles unicode letters (e.g., Greek) and strips combining marks', () => {
    const n = new Normalizer();
    const input = 'Ελληνικά α\u0301λφα';
    expect(n.tokenize(input)).toEqual(['ελληνικα', 'αλφα']);
  });

  it('trims leading and trailing separators', () => {
    const n = new Normalizer();
    expect(n.tokenize(',,, hello world !!!')).toEqual(['hello', 'world']);
  });

  it('returns single token for single alphanumeric word', () => {
    const n = new Normalizer();
    expect(n.tokenize('Token123')).toEqual(['token123']);
  });

  it('handles long punctuation runs as single separator', () => {
    const n = new Normalizer();
    expect(n.tokenize('a---b___c;;;d')).toEqual(['a', 'b', 'c', 'd']);
  });
});
