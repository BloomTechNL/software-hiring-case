# @technical/optional-monad

A Maybe/Optional monad for representing values that may or may not be present. Replaces `null` and `undefined` checks with a type-safe, chainable API.

## Types

```typescript
type Optional<T> = Present<T> | Missing<T>
```

- `Present<T>` — wraps a value that exists
- `Missing<T>` — represents absence of a value (no payload)

## API

### Constructors

```typescript
import { Present, Missing, toOptional } from '@technical/optional-monad';

const present = new Present(42);      // Optional<number> — has value
const missing = new Missing<number>(); // Optional<number> — no value

// From nullable:
const opt = toOptional(someNullableValue); // null/undefined → Missing, otherwise → Present
```

### Consuming

```typescript
opt.isPresent() // true | false
opt.isMissing() // true | false

// Unwrap:
toUndefined(opt)  // T | undefined
toNull(opt)       // T | null

// Throws if missing:
opt.throwIfMissing(new Error('not found')) // T (or throws)

assertPresent(opt) // narrows type to Present<T>, throws if Missing
```

### Transforming

```typescript
// map: transform the inner value if present
opt.map(x => x * 2)  // Optional<number>

// flatMap: chain operations that also return Optional
opt.flatMap(x => x > 0 ? new Present(x) : new Missing())

// fillMissing: provide a fallback Optional when missing
opt.fillMissing(() => new Present(0))  // Optional<number>

// thisOrFill: provide a fallback value when missing
opt.thisOrFill(() => 0)  // T
```

## Examples

### Chaining dependent lookups

```typescript
const street = findUser(userId)
  .flatMap(user => findAddress(user.addressId))
  .map(addr => addr.street)
  .throwIfMissing(new Error('User has no address'));
```

### With result monad

```typescript
// Optional integrates naturally with Result
const result: Result<string, Error> = findUser(id)
  .map(u => u.email)
  .throwIfMissing(new NotFoundError());
```
