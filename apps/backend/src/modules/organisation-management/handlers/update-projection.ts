import { TableProjectionUpdaters, UpdateResult } from '@technical/event-store';
import { CommandHandler } from '@technical/handlers';

class UpdateProjection implements CommandHandler<void, UpdateResult> {
  public constructor(private readonly tableProjectionUpdaters: TableProjectionUpdaters) {}

  public async handle(): Promise<UpdateResult> {
    return await this.tableProjectionUpdaters.partiallyUpdate();
  }
}

export { UpdateProjection };
