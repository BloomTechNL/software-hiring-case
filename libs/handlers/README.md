# @technical/handlers

Minimal interfaces for the command/query separation pattern. Commands mutate state; queries read state.

## Interfaces

```typescript
interface CommandHandler<Command, Result> {
  handle(command: Command): Promise<Result>;
}

interface QueryHandler<Query, Result> {
  handle(query: Query, unitOfWork: UnitOfWork<unknown>): Promise<Result>;
}
```

`UnitOfWork` comes from `@technical/event-store` and provides access to the event store within a query.

## Usage

### Implementing a command handler

```typescript
import { CommandHandler } from '@technical/handlers';

type CreateUserCommand = { name: string; email: string };
type CreateUserResult = { userId: string };

class CreateUserHandler implements CommandHandler<CreateUserCommand, CreateUserResult> {
  constructor(private userRepository: UserRepository) {}

  async handle(command: CreateUserCommand): Promise<CreateUserResult> {
    const user = User.create(command.name, command.email);
    await this.userRepository.add(user);
    return { userId: user.id };
  }
}
```

### Implementing a query handler

```typescript
import { QueryHandler } from '@technical/handlers';
import type { UnitOfWork } from '@technical/event-store';

type GetUserQuery = { userId: string };
type GetUserResult = { name: string; email: string } | null;

class GetUserHandler implements QueryHandler<GetUserQuery, GetUserResult> {
  async handle(query: GetUserQuery, uow: UnitOfWork<unknown>): Promise<GetUserResult> {
    // Use uow to read projections or event streams
    return await uow.query(query.userId);
  }
}
```

### Wiring handlers via composition root

```typescript
// In dependencies.ts:
export function createUserHandler(scope: RequestScope<Context>) {
  return scope.resolve(() => new CreateUserHandler(userRepository(scope)));
}
```
