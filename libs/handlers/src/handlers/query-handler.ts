import { UnitOfWork } from '@technical/event-store';

interface QueryHandler<X, Y> {
  handle(command: X, unitOfWork: UnitOfWork<unknown>): Promise<Y>;
}

export type { QueryHandler };
