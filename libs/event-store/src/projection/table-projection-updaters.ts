import { TableProjectionUpdater, UpdateResult } from './table-projection-updater';

class TableProjectionUpdaters {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  constructor(private readonly updaters: TableProjectionUpdater<any, any>[]) {}

  async partiallyUpdate(): Promise<UpdateResult> {
    const shuffled = [...this.updaters].sort(() => Math.random() - 0.5);

    let result = UpdateResult.empty();

    while (true) {
      for (const updater of shuffled) {
        const updateResult = await updater.partiallyUpdate();
        result = result.add(updateResult);
        if (result.eventsProcessed > 1000) {
          return result;
        }
      }
      if (result.upToDate) {
        return result;
      }
    }
  }
}

export { TableProjectionUpdaters };
