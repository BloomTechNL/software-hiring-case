# @technical/composition

A lightweight dependency injection framework based on the Composition Root pattern. Provides three building blocks: `AppScope` (singletons), `RequestScope` (per-request), and `Resolver` (class token resolution).

## Concepts

| Class | Lifecycle | Use for |
|---|---|---|
| `AppScope` | Application lifetime | DB connections, config, shared services |
| `RequestScope<Context>` | Per request/operation | Request-specific services, access to context |
| `Resolver<Context>` | Per request/operation | Resolving services by class token |

## AppScope

A global singleton scope. Dependencies resolved here are cached for the life of the process.

```typescript
import { AppScope } from '@technical/composition';

// Access the singleton:
const appScope = AppScope.instance;

// Store secrets at startup:
appScope.secrets = { DATABASE_URL: process.env.DATABASE_URL };

// Resolve a singleton (factory is only called once):
const db = appScope.resolve(() => new Database(appScope.getSecrets().DATABASE_URL));
```

## RequestScope

Created per request, holds a reference to `AppScope` and a typed `Context`.

```typescript
import { RequestScope, AppScope } from '@technical/composition';

type Context = { userId: string; organisationId: number };

const scope = new RequestScope(AppScope.instance, { userId: 'u1', organisationId: 42 });

// Request-scoped (one instance per RequestScope):
const repo = scope.resolve(() => new UserRepository());

// App-scoped from within request:
const mailer = scope.appScope.resolve(() => new Mailer());

// Access context:
scope.context.userId; // 'u1'
```

## Resolver

Resolves services by class constructor token. Useful when handler code receives a class reference and needs an instance.

```typescript
import { Resolver, RequestScope, AppScope } from '@technical/composition';

// Register once (typically at app startup):
Resolver.register<UserService, Context>(
  UserService,
  (scope) => new UserService(scope.resolve(() => new UserRepository()), scope.context)
);

// Resolve later:
const resolver = new Resolver(requestScope, registerAllInstances);
const service = await resolver.resolve(UserService);
```

## File layout (recommended)

```
src/
└── middleware/
    └── composition-root/
        ├── dependencies.ts   # Factory functions — fn(scope: RequestScope<Context>) => T
        └── instances.ts      # Resolver.register() calls
```

**`dependencies.ts`**
```typescript
import { RequestScope } from '@technical/composition';
import type { Context } from '../context';

export function userRepository(scope: RequestScope<Context>) {
  return scope.resolve(() => new UserRepository());
}

export function emailService(scope: RequestScope<Context>) {
  return scope.appScope.resolve(() => new EmailService());
}
```

**`instances.ts`**
```typescript
import { Resolver } from '@technical/composition';
import { userRepository } from './dependencies';
import type { Context } from '../context';

export function registerAllInstances() {
  Resolver.register<UserService, Context>(
    UserService,
    (scope) => new UserService(userRepository(scope), scope.context)
  );
}
```

## Context provider pattern

```typescript
export class ContextProvider {
  private scope: RequestScope<Context>;
  private resolver: Resolver<Context>;

  constructor(context: Context) {
    this.scope = new RequestScope(AppScope.instance, context);
    this.resolver = new Resolver(this.scope, registerAllInstances);
  }

  resolve<T>(token: new (...args: any[]) => T): Promise<T> {
    return this.resolver.resolve(token);
  }
}
```

## Rules

- `scope.resolve()` for request-scoped dependencies
- `scope.appScope.resolve()` for singletons
- App-scoped dependencies must **not** depend on request-scoped ones
- Each class has exactly one `Resolver.register()` call
- Factory functions must be side-effect-free

## Testing

```typescript
const appScope = new AppScope();
const mockScope = new RequestScope(appScope, { userId: 'test', organisationId: 1 });
const service = userRepository(mockScope); // directly call factory with mock scope
```
