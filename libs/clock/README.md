# @technical/clock

A testable time abstraction using the [Temporal API](https://tc39.es/proposal-temporal/) (`temporal-polyfill`). Decouples code from `Date.now()` so time can be controlled in tests.

## Interface

```typescript
interface Clock {
  now(): Promise<Temporal.Instant>;
}

interface ChangeableClock extends Clock {
  changeTime(time: Temporal.Instant): Promise<void>;
}
```

## Implementations

### SystemClock

Uses the real system time. Use this in production.

```typescript
import { SystemClock } from '@technical/clock';

const clock = new SystemClock();
const now = await clock.now(); // Temporal.Instant at current time
```

### fixedClock

Creates an in-memory `ChangeableClock` fixed at a given instant. Use this in unit tests.

```typescript
import { fixedClock } from '@technical/clock';
import { Temporal } from 'temporal-polyfill';

const clock = fixedClock(Temporal.Now.instant());

const t1 = await clock.now();

// Fast-forward:
await clock.changeTime(t1.add({ hours: 1 }));

const t2 = await clock.now(); // t1 + 1 hour
```

### FileBasedClock

Persists the current time to a file. Survives process restarts. Useful for long-running simulation environments where time should advance independently.

```typescript
import { FileBasedClock } from '@technical/clock';
import { FileSystemFileStore } from '@technical/file-store';

const store = new FileSystemFileStore();
const clock = new FileBasedClock(store, '/path/to/clock.json');

await clock.now();              // reads from file, falls back to system time
await clock.changeTime(instant); // writes new time to file
```

## Usage pattern

Inject `Clock` into services that need the current time so they remain testable:

```typescript
class OrderService {
  constructor(private clock: Clock) {}

  async createOrder(data: OrderData) {
    const now = await this.clock.now();
    return { ...data, createdAt: now.toString() };
  }
}

// Production:
new OrderService(new SystemClock());

// Tests:
const clock = fixedClock(Temporal.Instant.from('2024-01-01T00:00:00Z'));
new OrderService(clock);
```
