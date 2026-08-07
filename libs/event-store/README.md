# @technical/event-store

An event sourcing framework with PostgreSQL and in-memory backends. Covers the full event sourcing stack: event storage, aggregate repositories, unit of work, event-driven projections (read models), and event handler routing.

## Architecture overview

```
Domain events
      │
      ▼
  EventStore          ← append-only log of serialized events
      │
  Repository          ← loads/saves aggregates via EventStream
      │
  UnitOfWork          ← batches commits, dispatches to EventHandler
      │
  EventHandler        ← updates projections (read models)
      │
  TableProjection     ← queryable read model (in-memory or PostgreSQL)
```

---

## Core concepts

### StreamPath

A hierarchical, case-insensitive identifier for an event stream.

```typescript
import { StreamPath } from '@technical/event-store';

const path = StreamPath.fromString('organisations/42/orders');
path.getParts();          // ['organisations', '42', 'orders']
path.isPartOf(parent);    // true if this path starts with parent's parts
path.add('items');        // StreamPath('organisations/42/orders/items')
```

### EventStore

The append-only store interface. Two implementations: `InMemoryEventStore` (tests) and `PostgresEventStore` (production).

```typescript
import { InMemoryEventStore } from '@technical/event-store';

const store = new InMemoryEventStore<DomainEvent>();

await store.addEvents(streamPath, expectedEventCount, [
  { eventType: 'OrderCreated', payload: { orderId: '123', amount: 1000 } }
]);

const events = await store.query({ streamPath }, 100);
// StoredEvent<DomainEvent>[]
// Each event: { eventId, eventTime: Temporal.Instant, event, globalEventNumber: bigint }
```

`addEvents` uses optimistic concurrency — pass the current event count as `expectedEventCount`. Throws `EventAlreadyExistsError` on conflict.

### PostgresEventStore

```typescript
import { PostgresEventStore } from '@technical/event-store';
import { Pool } from 'pg';

const store = new PostgresEventStore<DomainEvent>(pgPool, 'event_store_table');
```

---

## EventStream

Accumulates domain events for an aggregate before persisting. Folds events into state via a reducer function.

```typescript
import { EventStream } from '@technical/event-store';

type OrderEvent = OrderCreated | ItemAdded | OrderShipped;
type OrderState = { status: string; items: string[] };

const reducer = (state: OrderState, event: OrderEvent): OrderState => {
  switch (event.type) {
    case 'OrderCreated': return { ...state, status: 'created' };
    case 'ItemAdded':    return { ...state, items: [...state.items, event.item] };
    default: return state;
  }
};

const initialState: OrderState = { status: '', items: [] };
const stream = new EventStream<OrderEvent, OrderState>([], initialState, reducer);

const updated = stream.addEvent({ type: 'OrderCreated', orderId: '1' });
updated.currentState(); // { status: 'created', items: [] }
updated.getAddedEvents(); // [{ type: 'OrderCreated', ... }]
```

---

## Repository

Loads and saves aggregates by ID using event streams.

```typescript
import { Repository } from '@technical/event-store';

class OrderRepository extends Repository<string, Order, OrderEvent> {
  protected streamPath(id: string): StreamPath {
    return StreamPath.fromString(`orders/${id}`);
  }
}

const repo = new OrderRepository(eventStore);

// Load existing:
const order = await repo.get('order-123');
// Throws DoesNotExist if not found

// Create new:
const newOrder = await repo.create('order-456', Order.create);

// Save (appends added events):
await repo.add(order);
```

---

## UnitOfWork

Coordinates a commit: saves events to the event store, then dispatches them to an `EventHandler` for projection updates.

```typescript
import { UnitOfWork } from '@technical/event-store';

const uow = new UnitOfWork(eventStore, eventHandler);

await uow.commit(async () => {
  const order = await repo.get(orderId);
  order.addItem(item);
  await repo.add(order);
});
```

Post-commit side effects (e.g. sending emails) can be registered:

```typescript
uow.addAfterCommitAction(async () => {
  await emailService.sendOrderConfirmation(orderId);
});
```

---

## Event handlers & routing

### EventHandler

```typescript
interface EventHandler<E> {
  handle(event: StoredEvent<E>): Promise<void>;
}
```

### EventHandlerRouter

Routes events to the correct handler based on stream path prefix.

```typescript
import { EventHandlerRouter } from '@technical/event-store';

const router = new EventHandlerRouter<DomainEvent>([
  { streamPath: StreamPath.fromString('orders'), handler: orderProjectionUpdater },
  { streamPath: StreamPath.fromString('customers'), handler: customerProjectionUpdater },
]);
```

---

## Projections (read models)

Projections are queryable views built by replaying events. The framework provides a two-sided API: an **updater** (write side) and a **reader** (query side).

### Table & mutations

Define the shape of your projection table:

```typescript
import { Table, TableMutation } from '@technical/event-store';

type OrderRow = { id: string; status: string; total: number; tags: string[] };

const OrderTable: Table<OrderRow> = {
  name: 'orders',
  columns: { id: 'string', status: 'string', total: 'number', tags: 'string[]' },
  primaryKey: 'id',
};
```

Mutations describe changes declaratively:

```typescript
// Insert
{ type: 'Insert', record: { id: '1', status: 'created', total: 0, tags: [] } }

// Update
{ type: 'Update', where: { id: '1' }, set: { status: 'shipped' } }

// Upsert
{ type: 'Upsert', record: orderRow }

// Delete
{ type: 'Delete', where: { id: '1' } }

// Array element operations
{ type: 'AppendArrayElement', where: { id: '1' }, column: 'tags', element: 'express' }
{ type: 'ReplaceArrayElement', where: { id: '1' }, column: 'tags', from: 'express', to: 'standard' }
```

### TableMutationMapper (event → mutations)

Maps domain events to table mutations:

```typescript
import { TableMutationMapper } from '@technical/event-store';

const mapper = new TableMutationMapper<DomainEvent, OrderRow>(
  OrderTable,
  (event): TableMutation<OrderRow>[] => {
    if (event.event.type === 'OrderCreated') {
      return [{ type: 'Insert', record: { id: event.event.orderId, status: 'created', total: 0, tags: [] } }];
    }
    if (event.event.type === 'OrderShipped') {
      return [{ type: 'Update', where: { id: event.event.orderId }, set: { status: 'shipped' } }];
    }
    return [];
  }
);
```

### In-memory projection

```typescript
import { InMemoryTableProjectionFactory, InMemoryProjectionReader } from '@technical/event-store';

const factory = new InMemoryTableProjectionFactory<OrderRow>();
const reader = new InMemoryProjectionReader<OrderRow>(factory);

// Updater (used by event handler):
const updater = new TableProjectionUpdater(mapper, factory);

// Query:
const orders = await reader.query({
  where: { status: 'created' },
  orderBy: { column: 'total', direction: 'DESC' },
  limit: 10,
});
```

### PostgreSQL projection

```typescript
import {
  PostgresProjectionTransactionFactory,
  PostgresTableProjectionReader
} from '@technical/event-store';

const factory = new PostgresProjectionTransactionFactory(pgPool, OrderTable);
await factory.initialise(); // creates table + meta table if not exists

const reader = new PostgresTableProjectionReader<OrderRow>(pgPool, OrderTable);

// WhereClause operators:
const results = await reader.query({
  where: {
    status: 'created',
    // string: exact match
    // { contains: 'express' } — ILIKE %express%
    // { startsWith: 'ord' } — ILIKE ord%
    // { arrayContains: ['tag1'] } — @> array
    // { range: { from: 0, to: 100 } } — BETWEEN
  },
});
```

---

## Join mappers

Build composite read models that join two projections:

```typescript
import { OneToOneJoinMapper, OneToManyJoinMapper } from '@technical/event-store';

// One order → one customer record
const withCustomer = new OneToOneJoinMapper<OrderRow, CustomerRow, OrderWithCustomer>(
  orderReader,
  customerReader,
  (order, customer) => ({ ...order, customerName: customer?.name ?? '' })
);

// One order → many items
const withItems = new OneToManyJoinMapper<OrderRow, ItemRow, OrderWithItems>(
  orderReader,
  itemReader,
  (order, items) => ({ ...order, items })
);
```

---

## Projection tracking

When running multiple event stores or projection instances, track which global event number each projection has processed:

```typescript
import { ProjectionTrackStatus } from '@technical/event-store';

const tracker = new ProjectionTrackStatus(pgPool);
const lastProcessed = await tracker.getGlobalEventNumber('orders-projection');
await tracker.updateGlobalEventNumber('orders-projection', newNumber);
```

---

## Testing

Use `InMemoryEventStore` and `InMemoryTableProjectionFactory` for unit tests — no database required.

```typescript
const store = new InMemoryEventStore<DomainEvent>();
const projectionFactory = new InMemoryTableProjectionFactory<OrderRow>();
const reader = new InMemoryProjectionReader<OrderRow>(projectionFactory);
const uow = new UnitOfWork(store, new NullEventHandler());
```
