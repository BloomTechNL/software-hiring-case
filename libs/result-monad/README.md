# @technical/result-monad

A Result/Either monad for typed error handling without `throw`. Operations that can fail return `Ok<T, E>` or `Err<T, E>` instead of throwing exceptions.

## Types

```typescript
interface Result<OkValue, ErrValue> // Ok<OkValue, ErrValue> | Err<OkValue, ErrValue>
```

- `Ok<T, E>` — success case, wraps a value of type `T`
- `Err<T, E>` — failure case, wraps an error of type `E`

## API

### Constructors

```typescript
import { Ok, Err, pure } from '@technical/result-monad';

const ok  = new Ok<number, string>(42);
const err = new Err<number, string>('something went wrong');

// Alias for new Ok:
const result = pure(42); // Ok<number, never>
```

### Inspecting

```typescript
result.isOk()  // true | false
result.isErr() // true | false

assertOk(result)  // narrows to Ok<T,E>, throws if Err
assertErr(result) // narrows to Err<T,E>, throws if Ok
```

### Transforming

```typescript
// map: transform the ok value
result.map(x => x * 2)  // Result<number, string>

// errMap: transform the error value
result.errMap(e => new Error(e))  // Result<number, Error>

// flatMap: chain operations that also return Result
result.flatMap(x => x > 0 ? new Ok(x) : new Err('negative'))

// asyncFlatMap: same but async
await result.asyncFlatMap(async x => {
  const y = await fetchSomething(x);
  return new Ok(y);
})
```

### Extracting

```typescript
// Throw the wrapped error if Err:
result.throw()              // throws ErrValue as-is
result.throwAs(e => new Error(String(e)))  // throws mapped error

// Access value directly (only safe after type narrowing):
if (result.isOk()) result.value   // T
if (result.isErr()) result.error  // E
```

## Examples

### Parsing with typed errors

```typescript
type ParseError = 'invalid-format' | 'out-of-range';

function parseAge(input: string): Result<number, ParseError> {
  const n = parseInt(input, 10);
  if (isNaN(n)) return new Err('invalid-format');
  if (n < 0 || n > 150) return new Err('out-of-range');
  return new Ok(n);
}

const result = parseAge('25')
  .map(age => ({ age, isAdult: age >= 18 }));

if (result.isErr()) {
  console.error(result.error); // 'invalid-format' | 'out-of-range'
}
```

### Chaining async operations

```typescript
const result = await parseAge(input)
  .asyncFlatMap(age => fetchUserByAge(age))
  .then(r => r.map(users => users.length));
```

### Propagating errors

```typescript
function riskyOperation(): Result<Data, AppError> {
  const validated = validate(input);
  if (validated.isErr()) return validated; // propagate

  return process(validated.value);
}
```
