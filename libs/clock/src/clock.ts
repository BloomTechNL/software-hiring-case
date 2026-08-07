import {
  FullFileStore,
  InMemoryFileStore,
  NotFoundError,
  RelativeFilePath,
  UpsertableFileStore,
} from '@technical/file-store';
import { assertOk } from '@technical/result-monad';
import { Temporal } from 'temporal-polyfill';

export interface Clock {
  now(): Promise<Temporal.Instant>;
}

export interface ChangeableClock extends Clock {
  changeTime(newDate: Temporal.Instant): Promise<void>;
}

export class SystemClock implements Clock {
  async now() {
    return Temporal.Now.instant();
  }
}

export class FileBasedClock implements ChangeableClock {
  private static DEFAULT_DATETIME = '2002-02-20T20:02:02.000Z';

  constructor(
    private readonly fileStore: FullFileStore & UpsertableFileStore,
    private readonly filePath: RelativeFilePath
  ) {}

  private async getStoredDateTimeString() {
    const fileResult = await this.fileStore.get(this.filePath);
    if (fileResult.isErr()) {
      if (!(fileResult.value instanceof NotFoundError)) {
        throw new Error(fileResult.value.message);
      }
      return FileBasedClock.DEFAULT_DATETIME;
    }
    assertOk(fileResult);
    return new TextDecoder().decode(fileResult.value.content);
  }

  async changeTime(newDate: Temporal.Instant) {
    const newTime = {
      filePath: this.filePath,
      content: new TextEncoder().encode(newDate.toString()),
    };
    await this.fileStore.upsert(newTime);
  }

  async now() {
    return Temporal.Instant.from(await this.getStoredDateTimeString());
  }
}

export async function fixedClock(datetime: Temporal.Instant): Promise<ChangeableClock> {
  const clock = new FileBasedClock(new InMemoryFileStore(), new RelativeFilePath(['fixed-clock']));
  await clock.changeTime(datetime);
  return clock;
}
