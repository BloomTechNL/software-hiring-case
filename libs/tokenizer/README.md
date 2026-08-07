# @technical/tokenizer

Text tokenization for search indexing and comparison. Normalizes text to a consistent lowercase, diacritic-free, alphanumeric token array.

## Interface

```typescript
interface Tokenizer {
  tokenize(text: string): string[];
}
```

## Implementation: Normalizer

Applies the following pipeline:

1. NFKD Unicode normalization
2. Strip diacritical marks (accents, umlauts, etc.)
3. Lowercase
4. Keep only letters and numbers
5. Split on whitespace

```typescript
import { Normalizer } from '@technical/tokenizer';

const tokenizer = new Normalizer();

tokenizer.tokenize('Ångström Café')
// → ['angstrom', 'cafe']

tokenizer.tokenize('Jan de Vries')
// → ['jan', 'de', 'vries']

tokenizer.tokenize('Straße 42b')
// → ['strase', '42b']
```

## Use cases

### Full-text search indexing

```typescript
const tokens = tokenizer.tokenize(user.fullName);
// Store tokens in a search index or database array column for ILIKE/contains queries
```

### Fuzzy name matching

```typescript
function namesMatch(a: string, b: string): boolean {
  const tokensA = new Set(tokenizer.tokenize(a));
  const tokensB = new Set(tokenizer.tokenize(b));
  return [...tokensA].every(t => tokensB.has(t));
}

namesMatch('Müller', 'muller'); // true
namesMatch('José García', 'jose garcia'); // true
```
