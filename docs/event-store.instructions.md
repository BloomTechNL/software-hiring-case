# Agent Instructions: Event Sourcing with @technical/event-store

## Overview

This codebase uses an **append-only event store** pattern. Aggregate state is derived by folding over a stream of domain events. Projections maintain read-optimised views by replaying those events into a queryable table.

The key building blocks are:

| Concept | Role |
|---|---|
| `EventStream<Event, State>` | Immutable stream of domain events for one aggregate instance |
| `Repository` | Loads / saves aggregates via `EventStream` |
| `FoldAndFormatMapper` | Folds a stream into a projection record |
| `TableProjectionUpdater` | Keeps a projection table in sync with the event store |
| `SyncTableProjectionReader` | Updates the projection on-demand and returns a reader |
| `CommandHandler` | Mutates state — loads a stream, appends events, saves |
| `QueryHandler` | Reads state — queries a projection reader |

---

## 1. Adding a New Event to an Existing Domain

The flower domain is in `examples/composition-root/src/modules/flower-management/`. Use it as the canonical reference.

### Step 1 — Add the serialized event shape

In `flower-events.ts`, add a new versioned interface and expand the union:

```typescript
export interface FlowerRenamedV1 {
  eventType: 'FlowerRenamedV1';
  payload: { newName: string };
}

export type FlowerEvent = FlowerAddedV1 | FlowerRenamedV1;
```

Always version event types (`V1`, `V2`, …). Never mutate existing versioned interfaces.

### Step 2 — Add the domain event class

In `flower-domain.ts`, add a class for the new event and expand the union type:

```typescript
export class FlowerRenamed {
  constructor(public readonly payload: { newName: string }) {}
}

export type FlowerDomainEvent = FlowerAdded | FlowerRenamed;
```

### Step 3 — Update the fold function

In `flower-domain.ts`, handle the new event in `foldFlower`:

```typescript
export function foldFlower(
  state: Flower | DoesNotExist,
  envelope: EventEnvelope<FlowerDomainEvent>
): Flower | DoesNotExist {
  if (state instanceof DoesNotExist) { ... }

  if (envelope.event instanceof FlowerRenamed) {
    return { ...state, name: envelope.event.payload.newName };
  }

  return state;
}
```

Rules:
- Always return the current `state` as the default (unknown future events are ignored)
- Derive the aggregate id from the stream path only once, typically on the first event that creates the aggregate

### Step 4 — Update the serializers

In `flower-serializers.ts`, handle the new event in both directions:

```typescript
export function deserializeFlowerStream(serializedEvent: FlowerEvent): FlowerDomainEvent[] {
  switch (serializedEvent.eventType) {
    case 'FlowerAddedV1': ...
    case 'FlowerRenamedV1':
      return [new FlowerRenamed({ newName: serializedEvent.payload.newName })];
    default:
      return [];
  }
}

export function serializeFlowerStream(event: FlowerDomainEvent): FlowerEvent[] {
  if (event instanceof FlowerAdded) { ... }
  if (event instanceof FlowerRenamed) {
    return [{ eventType: 'FlowerRenamedV1', payload: { newName: event.payload.newName } }];
  }
  return [];
}
```

The `default: return []` fallback in `deserializeFlowerStream` is intentional — unknown events from the store are silently ignored, enabling forward compatibility.

### Step 5 — Write a command handler that emits the new event

In `handlers/rename-flower.ts`:

```typescript
import { FlowerRenamed, FlowerRepository } from '../flower-domain';
import { CommandHandler } from '@technical/handlers';
import { DoesNotExist } from '@technical/event-store';
import { Err, Ok, Result } from '@technical/result-monad';
import { UUID } from '@technical/types';

export type RenameFlowerError = 'FlowerNotFound';

export class RenameFlowerHandler implements CommandHandler<
  { id: UUID; newName: string },
  Result<void, RenameFlowerError>
> {
  constructor(private readonly repository: FlowerRepository) {}

  async handle(request: { id: UUID; newName: string }): Promise<Result<void, RenameFlowerError>> {
    let eventStream = await this.repository.get(request.id);

    if (eventStream.currentState() instanceof DoesNotExist) {
      return new Err('FlowerNotFound');
    }

    eventStream = eventStream.addEvent(new FlowerRenamed({ newName: request.newName }));
    await this.repository.add(eventStream);
    return Ok.empty();
  }
}
```

Key pattern:
1. `repository.get(id)` — loads existing stream (or empty stream for new aggregates)
2. Check `eventStream.currentState()` for guard conditions
3. `eventStream.addEvent(...)` — returns a new immutable stream with the event appended
4. `repository.add(eventStream)` — persists the new events to the store

### Step 6 — Register the handler

In `middleware/composition-root/instances.ts`:

```typescript
Resolver.register<RenameFlowerHandler, Context>(
  RenameFlowerHandler,
  (scope) => new RenameFlowerHandler(flowerRepository(scope))
);
```

---

## 2. Creating a New Event Stream (New Domain / Aggregate Type)

To add a completely new aggregate (e.g. `Garden`):

### File layout

```
src/modules/garden-management/
├── garden-events.ts        # Serialized event shapes (versioned interfaces)
├── garden-domain.ts        # Domain classes, fold function, repository type alias
├── garden-serializers.ts   # serialize / deserialize functions
├── garden-projection.ts    # Table schema (Table<RecordType>) + record map function
└── handlers/
    ├── create-garden.ts
    └── get-gardens.ts
```

### Stream path convention

Stream paths follow `<module>/<aggregate-type>/<id>`. Add the new module name to the union in `middleware/composition-root/stream-path.ts`:

```typescript
type AppModule = 'flower-management' | 'garden-management';

export function streamPath(module: AppModule, streamType: string, id?: string): StreamPath {
  if (id) return StreamPath.fromString(`${module}/${streamType}/${id}`);
  return StreamPath.fromString(`${module}/${streamType}`);
}
```

### Repository factory

Create `middleware/composition-root/garden-repository.ts`:

```typescript
import { RequestScope } from '@technical/composition';
import { Context } from '../context-provider';
import { DoesNotExist, Repository } from '@technical/event-store';
import { organisatieEventStore } from './organisatie-event-store';
import { UUID } from '@technical/types';
import { streamPath } from './stream-path';
import { clock } from './clock';
import { Garden, GardenDomainEvent, foldGarden } from '../../modules/garden-management/garden-domain';
import { deserializeGardenStream, serializeGardenStream } from '../../modules/garden-management/garden-serializers';

export function gardenRepository(scope: RequestScope<Context>) {
  return scope.resolve(
    () =>
      new Repository<UUID, Garden | DoesNotExist, GardenDomainEvent>(
        organisatieEventStore(scope),
        (id: UUID) => streamPath('garden-management', 'garden', id.toString()),
        () => new DoesNotExist(),
        foldGarden,
        clock(scope),
        deserializeGardenStream,
        serializeGardenStream
      )
  );
}
```

The `Repository` constructor parameters:
1. `eventStore` — the underlying store
2. `idParse` — maps the aggregate id to a `StreamPath`
3. `initialState` — factory for the empty/initial aggregate state
4. `fold` — the fold function from the domain
5. `clock` — for timestamping new events
6. `deserialize` — converts stored events to domain events
7. `serialize` — converts domain events to stored events

---

## 3. Creating a New Projection

Projections live in two places:
- **Domain definition**: `src/modules/<module>/garden-projection.ts` — table schema and record map
- **Composition wiring**: `src/middleware/composition-root/garden-projection.ts` — `SyncTableProjectionReader` + `ProjectionRegistry` side effect

### Step 1 — Define the table schema and record map

In `modules/garden-management/garden-projection.ts`:

```typescript
import { DoesNotExist, Table } from '@technical/event-store';
import { Garden } from './garden-domain';

export type GardenRecord = {
  id: string;
  name: string;
  size: number;
};

export function gardenRecordMap(state: Garden | DoesNotExist): GardenRecord {
  if (state instanceof DoesNotExist) throw new Error('Garden does not exist');
  return {
    id: state.id.toString(),
    name: state.name,
    size: state.size,
  };
}

export const gardenTable: Table<GardenRecord> = {
  columns: {
    id: { type: 'TEXT', primaryKey: true },
    name: { type: 'TEXT' },
    size: { type: 'INTEGER' },
  },
};
```

`Table` column types: `'TEXT'`, `'INTEGER'`, `'BOOLEAN'`, `'TIMESTAMP'`. One column must have `primaryKey: true`.

### Step 2 — Wire up the projection reader

In `middleware/composition-root/garden-projection.ts`:

```typescript
import { RequestScope } from '@technical/composition';
import { DoesNotExist, FoldAndFormatMapper, SyncTableProjectionReader } from '@technical/event-store';
import { Context } from '../context-provider';
import { getProjectionId } from './projection-id';
import { gardenRecordMap, gardenTable } from '../../modules/garden-management/garden-projection';
import { tableProjectionReader, tableProjectionUpdater } from './projection-factories';
import { ProjectionRegistry } from './projection-registry';
import { organisatieEventStore } from './organisatie-event-store';
import { streamPath } from './stream-path';
import { deserializeGardenStream } from '../../modules/garden-management/garden-serializers';
import { GardenEvent } from '../../modules/garden-management/garden-events';
import { Garden, foldGarden } from '../../modules/garden-management/garden-domain';

export function syncGardensProjection(scope: RequestScope<Context>) {
  return scope.resolve(
    () =>
      new SyncTableProjectionReader(
        tableProjectionReader(
          scope,
          getProjectionId(scope.context.organisationId.throwIfMissing(), 'gardens'),
          gardenTable
        ),
        writer(scope)
      )
  );
}

ProjectionRegistry.registerProjection(writer);

function writer(scope: RequestScope<Context>) {
  return tableProjectionUpdater(
    scope,
    'organisatie',
    new FoldAndFormatMapper(
      organisatieEventStore(scope),
      streamPath('garden-management', 'garden'),
      (state, envelope) =>
        deserializeGardenStream(envelope.event as GardenEvent)
          .map((event) => ({ ...envelope, event }))
          .reduce(foldGarden, state),
      (state: Garden | DoesNotExist) => gardenRecordMap(state)
    ),
    getProjectionId(scope.context.organisationId.throwIfMissing(), 'gardens'),
    gardenTable
  );
}
```

Important:
- `ProjectionRegistry.registerProjection(writer)` is called at **module load time** (top level, outside any function). This is intentional — it registers the projection so `UpdateProjection` knows about it.
- `streamPath('garden-management', 'garden')` without an id is the **prefix** — `FoldAndFormatMapper` uses `isPartOf` to match all streams under that prefix.
- The projection id must be unique per organisation: `getProjectionId(organisationId, '<name>')`.

### Step 3 — Register the query handler

In `middleware/composition-root/instances.ts`:

```typescript
Resolver.register<GetGardensHandler, Context>(
  GetGardensHandler,
  (scope) => new GetGardensHandler(syncGardensProjection(scope))
);
```

---

## 4. Event Stream Patterns and Rules

### EventStream is immutable

`addEvent()` returns a **new** `EventStream` — always reassign:

```typescript
// CORRECT
eventStream = eventStream.addEvent(new FlowerRenamed({ newName: 'Rose' }));

// WRONG — original stream is unchanged
eventStream.addEvent(new FlowerRenamed({ newName: 'Rose' }));
```

### Creating vs loading

```typescript
// For a new aggregate that doesn't exist yet
const newStream = await repository.create(newId);

// For an existing aggregate (returns DoesNotExist state if not found)
const existingStream = await repository.get(existingId);
```

Use `create()` only when you know the id is new. `get()` is safe for both new and existing ids.

### Reading current state

```typescript
const state = eventStream.currentState();
if (state instanceof DoesNotExist) { /* not yet created */ }
```

`currentState()` replays all added (unsaved) events on top of the snapshot — it always reflects the in-memory state including pending events.

### StreamPath structure

`StreamPath` parts are `/`-separated, lowercased, and restricted to `[a-z0-9-_]`. Convention:

```
<module>/<aggregate-type>/<uuid>   → individual stream
<module>/<aggregate-type>          → prefix for all streams of that type
```

---

## 5. Testing Patterns

Use `InMemoryEventStore` and construct `Repository` directly — no mocks needed for the domain layer:

```typescript
import { InMemoryEventStore, Repository, DoesNotExist } from '@technical/event-store';
import { RealClock } from '@technical/clock';
import { StreamPath } from '@technical/event-store';
import { UUID } from '@technical/types';

const eventStore = new InMemoryEventStore();
const clock = new RealClock();

const repository = new Repository(
  eventStore,
  (id: UUID) => StreamPath.fromString(`flower-management/flower/${id}`),
  () => new DoesNotExist(),
  foldFlower,
  clock,
  deserializeFlowerStream,
  serializeFlowerStream
);
```

For projection tests, use `InMemoryTable` and `InMemoryProjectionReader` — see `libs/event-store/src/projection/table-projection.spec.ts` for reference.

---

## 6. Checklist for a New Event

- [ ] Add versioned interface to `<domain>-events.ts` and expand the `DomainEvent` union
- [ ] Add domain event class to `<domain>-domain.ts` and expand the domain event union
- [ ] Handle new event in `fold<Domain>` in `<domain>-domain.ts`
- [ ] Handle new event in `deserialize<Domain>Stream` (serialized → domain)
- [ ] Handle new event in `serialize<Domain>Stream` (domain → serialized)
- [ ] Write a `CommandHandler` that calls `eventStream.addEvent(...)` and `repository.add(...)`
- [ ] Register the handler in `middleware/composition-root/instances.ts`
- [ ] Update the projection's `RecordType` and `recordMap` if the new event changes read-model fields
- [ ] Add route in the relevant router file

## 7. Checklist for a New Domain / Aggregate Type

- [ ] Create the six domain files listed in section 2
- [ ] Add the module name to the `AppModule` union in `middleware/composition-root/stream-path.ts`
- [ ] Create the repository factory in `middleware/composition-root/<domain>-repository.ts`
- [ ] Create the projection file in `middleware/composition-root/<domain>-projection.ts` (registers itself via `ProjectionRegistry.registerProjection`)
- [ ] Register all handlers in `middleware/composition-root/instances.ts`
- [ ] Add a router and mount it in `index.ts`
