# Agent Instructions: Implementing Composition Root

## Overview

When implementing dependency injection using the `@technical/composition` library, follow these patterns and guidelines to ensure consistent, maintainable code.

## Key Principles

### 🏗️ Architecture Patterns

1. **App Scope**: Use for singleton dependencies that live for the entire application lifecycle
2. **Request Scope**: Use for dependencies that should be scoped per request/operation
3. **Resolver**: Use for class-based services that need to be resolved via constructor tokens

### 📦 File Organization

Structure your composition root files as follows:

```
src/middleware/composition-root/
├── dependencies.ts    # Factory functions for dependencies
└── instances.ts       # Registration of class-based services
```

## Implementation Guidelines

### 1. Define Context Type

Always start by defining your context type that will be available to all request-scoped dependencies:

```typescript
export type Context = {
  organisationId: Optional<number>;
  userId: string;
  // Add other request-specific data
};
```

### 2. Create Dependency Factory Functions

In `dependencies.ts`, create factory functions for your dependencies:

```typescript
import { RequestScope } from '@technical/composition';
import { Context } from '../context-provider';

export function userRepository(scope: RequestScope<Context>) {
  return scope.resolve(() => new UserRepository());
}

export function emailService(scope: RequestScope<Context>) {
  return scope.appScope.resolve(() => new EmailService());
}
```

**Rules for dependencies:**

- Use `scope.resolve()` for request-scoped dependencies
- Use `scope.appScope.resolve()` for application-scoped singletons
- Always pass the RequestScope as parameter
- Return the resolved instance directly
- Dependencies MUST only be used by factory functions in `instances.ts`.

### 3. Register Class-Based Services

In `instances.ts`, register services that need to be resolved by class token:

```typescript
import { Resolver } from '@technical/composition';
import { Context } from '../context-provider';

export function registerAllInstances() {
  Resolver.register<UserService, Context>(
    UserService,
    (requestScope) => new UserService(userRepository(requestScope), requestScope.context)
  );
}
```

**Rules for registration:**

- Use `Resolver.register()` for class tokens
- First parameter is the class constructor
- Second parameter is a factory function that receives RequestScope
- Use dependency factory functions to resolve dependencies
- Access context via `requestScope.context`

### 4. Create Context Provider

```typescript
export class SimpleContextProvider implements ContextProvider {
  private readonly scope: RequestScope<Context>;
  private readonly resolver: Resolver<Context>;

  constructor({ authToken, context }: { authToken: string; context: Context }) {
    this.scope = new RequestScope(AppScope.instance, context);
    this.resolver = new Resolver(this.scope, registerAllInstances);
  }

  public async resolve<T>(token: new (...args: any[]) => T): Promise<T> {
    return await this.resolver.resolve(token);
  }
}
```

## Common Patterns

### ✅ Do's

- **Use factory functions for dependencies**: Makes testing easier and provides clear dependency graphs
- **Leverage AppScope for singletons**: Database connections, configuration, etc.
- **Pass context explicitly**: Don't hide context access, make it explicit
- **Keep registration functions pure**: No side effects in factory functions
- **Use meaningful names**: `userRepository()` not `getUserRepo()`

### ❌ Don'ts

- **Don't resolve in constructors**: Always use factory functions
- **Don't mix scopes incorrectly**: App-scoped dependencies shouldn't depend on request-scoped ones
- **Don't access AppScope directly in services**: Use dependency injection instead
- **Don't register the same class multiple times**: Each class should have one registration

### 🧪 Testing Patterns

For testing, create mock scopes:

```typescript
// In tests
const mockAppScope = new AppScope();
const mockRequestScope = new RequestScope(mockAppScope, mockContext);
const service = userService(mockRequestScope);
```

### 🔐 Secrets Management

Store application secrets in AppScope:

```typescript
// At application startup
AppScope.instance.secrets = {
  API_KEY: process.env.API_KEY,
  DATABASE_URL: process.env.DATABASE_URL,
};

// In dependencies that need secrets
export function databaseConnection(scope: RequestScope<Context>) {
  return scope.appScope.resolve(() => {
    const secrets = scope.appScope.getSecrets();
    return new Database(secrets.DATABASE_URL);
  });
}
```

## Middleware Integration

For web frameworks, create an adapter middleware:

```typescript
export const frameworkContextAdapter = (): MiddlewareHandler => {
  return async (request, next) => {
    const context = extractContextFromRequest(request);
    const contextProvider = new SimpleContextProvider({
      authToken: request.headers.authorization,
      context,
    });

    // Make available to handlers
    request.contextProvider = contextProvider;
    await next();
  };
};
```

## Error Handling

- Always handle missing registrations gracefully
- Provide meaningful error messages when dependencies can't be resolved
- Consider using Result types for operations that can fail

## Performance Considerations

- App-scoped dependencies are cached for the entire application lifetime
- Request-scoped dependencies are cached per request
- Factory functions should be lightweight
- Consider lazy loading for expensive dependencies

## Code Quality

- Keep dependency graphs shallow and clear
- Avoid circular dependencies
- Use TypeScript strictly - no `any` types in production code
- Document complex dependency relationships
