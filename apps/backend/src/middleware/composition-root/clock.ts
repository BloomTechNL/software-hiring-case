import { RequestScope, AppScope } from "@technical/composition";
import { assertOk } from "@technical/result-monad";
import { OrganisatieId } from "@technical/types";
import { Environment, getEnvironment } from "../../environment";
import { Context } from "../context-provider";
import { ChangeableClock, FileBasedClock, SystemClock } from "@technical/clock";
import { FileSystemFileStore, FullFileStore, InMemoryFileStore, NotFoundError, RelativeFilePath, UpsertableFileStore } from "@technical/file-store";
import { sharedFileSystemPath } from "./shared-file-system-path";

export function clock(scope: RequestScope<Context>) {
  switch (getEnvironment()) {
    case Environment.PRODUCTION:
      return systemClock(scope);
    default:
      return fixedClock(scope);
  }
}

export function systemClock(scope: RequestScope<Context>): SystemClock {
  return scope.resolve(() => new SystemClock());
}

export function fixedClock(scope: RequestScope<Context>): ChangeableClock {
  const clockStoreInstance = clockStore(scope.appScope);
  if (scope.context.organisationId.isMissing()) {
    return clockStoreInstance.getPlatformClock();
  }
  return clockStoreInstance.getOrCreateClockForOrganisatie(scope.context.organisationId.value);
}

export function clockStore(scope: AppScope): ClockStore {
  return scope.resolve(() => new ClockStore(getFileStore(scope)));
}

function getFileStore(scope: AppScope): FullFileStore & UpsertableFileStore {
  switch (getEnvironment()) {
    case Environment.LOCAL:
    case Environment.IN_MEMORY:
      return scope.resolve(() => new InMemoryFileStore());
    case Environment.TEST:
      return scope.resolve(
        () => new FileSystemFileStore(sharedFileSystemPath.append(new RelativeFilePath(['clock']))),
      );
    case Environment.PRODUCTION:
      throw new Error('FileBasedClock is not supported in PRODUCTION environment');
  }
}

class ClockStore {
  constructor(private readonly fileStore: FullFileStore & UpsertableFileStore) {}

  getOrCreateClockForOrganisatie(id: OrganisatieId): ChangeableClock {
    return new FileBasedClock(this.fileStore, new RelativeFilePath([id.toString()]));
  }

  getPlatformClock(): ChangeableClock {
    return new FileBasedClock(this.fileStore, new RelativeFilePath(['platform']));
  }

  async clear(): Promise<void> {
    const allFiles = await this.fileStore.list(new RelativeFilePath([]));
    if (allFiles.isErr()) {
      if (allFiles.value instanceof NotFoundError) {
        return;
      }
      throw new Error(allFiles.value.message);
    }
    assertOk(allFiles);
    for (const file of allFiles.value) {
      await this.fileStore.delete(file);
    }
  }
}
