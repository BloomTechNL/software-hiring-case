# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

### Workspace-wide
```sh
pnpm build          # Build all packages
pnpm test           # Run all tests
pnpm test:unit      # Run unit tests across workspace
pnpm check          # TypeScript compile + ESLint (run this regularly)
pnpm lint:fix       # Auto-fix lint issues
pnpm format         # Prettier format
```

### Per-package (preferred for focused work)
```sh
pnpm run -F @technical/<packagename> check       # typecheck + lint
pnpm run -F @technical/<packagename> test:unit   # run unit tests
pnpm run -F @technical/<packagename> build       # build single package
```

### Run a single test file
```sh
pnpm run -F @technical/<packagename> test:unit -- --reporter=verbose src/path/to/file.spec.ts
```

## Architecture

This is a **pnpm monorepo** of reusable TypeScript libraries under `libs/` and example apps under `examples/`. All packages are local workspace dependencies of each other where needed.

### Libraries (`libs/`)

| Package | Purpose |
|---|---|
| `@technical/types` | Rich branded types: `UUID`, `Email`, `Money`, `IBAN`, `BSN`, Dutch domain types, JSON utilities |
| `@technical/optional-monad` | `Present<T>` / `Missing<T>` — null-safe optional chaining without exceptions |
| `@technical/result-monad` | `Ok<T,E>` / `Err<T,E>` — typed error handling without throw |
| `@technical/composition` | Dependency injection: `AppScope` (singletons), `RequestScope` (per-request), `Resolver` |
| `@technical/clock` | Testable time abstraction using `temporal-polyfill` |
| `@technical/file-store` | Abstract file/blob storage: `FileSystemFileStore`, `InMemoryFileStore`, `AzureBlobFileStore` |
| `@technical/secrets-getter` | Azure Key Vault secrets integration |
| `@technical/event-store` | Event sourcing: `EventStore`, `EventStream`, `Repository`, `UnitOfWork`, `PostgresEventStore`, projections |
| `@technical/handlers` | `CommandHandler` / `QueryHandler` types (wraps event-store) |
| `@technical/tokenizer` | Text tokenization utilities |

### Dependency graph (simplified)
```
types ← optional-monad, result-monad
optional-monad, result-monad ← clock, file-store, event-store
clock, file-store ← secrets-getter, event-store
event-store ← handlers
composition  (standalone, no internal deps)
```

### Composition Root Pattern

`@technical/composition` follows a specific pattern (see `docs/composition-root.instrcutions.md` for full details):

- **`AppScope`** — singleton dependencies (DB connections, config, secrets)
- **`RequestScope<Context>`** — per-request dependencies; receives `AppScope` + a typed `Context`
- **`Resolver`** — resolves class tokens via registered factories

File layout for apps using this pattern:
```
src/middleware/composition-root/
├── dependencies.ts   # factory functions: fn(scope: RequestScope<Context>) => T
└── instances.ts      # Resolver.register() calls
```

Rules:
- `scope.resolve()` for request-scoped, `scope.appScope.resolve()` for singletons
- App-scoped dependencies must not depend on request-scoped ones
- Each class has exactly one `Resolver.register()` call

### Event Store Pattern

`@technical/event-store` uses an append-only event log with:
- `EventStream` — typed stream of domain events per aggregate
- `Repository` — loads/saves aggregates via event streams
- `UnitOfWork` — batches writes and dispatches side effects
- `PostgresEventStore` / in-memory store for tests

### Testing

- Test files: `src/**/*.spec.ts` (not `.test.ts`)
- Framework: Vitest
- Use `InMemoryFileStore`, `InMemoryEventStore`, and mock `AppScope`/`RequestScope` for unit tests

## Code Style

- No comments unless explicitly asked
- No `any` in production code (ESLint warns)
- Unused variables prefixed with `_` are allowed; others are errors
- Prettier: single quotes, 2-space indent, 100-char print width, trailing commas (ES5)
- Target: ES2024, strict TypeScript
