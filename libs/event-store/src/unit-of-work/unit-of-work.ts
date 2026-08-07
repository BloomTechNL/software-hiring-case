import { Ok, Result } from '@technical/result-monad';

import { EventHandler } from '../event-handling/event-handler';
import { EventAlreadyExistsError, EventEnvelope, EventStore } from '../event-store/event-store';

class UnitOfWork<EventType> {
  private committed: boolean;

  constructor(
    private readonly eventStore: EventStore<EventType>,
    private readonly eventHandler: EventHandler<EventType>,
    private readonly stagedEventQueue: EventEnvelope<EventType>[],
    private readonly stagedActions: (() => Promise<void>)[]
  ) {
    this.committed = false;
  }

  private async performAfterCommitActions() {
    for (const action of this.stagedActions) {
      try {
        await action();
      } catch {
        // no empty block statements allowed
      }
    }
  }

  async commit(): Promise<Result<void, EventAlreadyExistsError>> {
    if (this.committed) {
      return Ok.empty();
    }
    for (const event of this.stagedEventQueue) {
      await this.eventHandler.handle(event);
    }
    const result = await this.eventStore.addEvents(this.stagedEventQueue);
    if (result.isOk()) {
      this.committed = true;
      await this.performAfterCommitActions();
    }
    return result;
  }
}

export { UnitOfWork };
