# @technical/file-store

An abstract file/blob storage API with interchangeable backends: file system, in-memory (for tests), and Azure Blob Storage. Also provides higher-level key-value and set stores built on top.

## Core interfaces

```typescript
interface FileStore {
  insert(envelope: FileEnvelope): Promise<Result<void, FileStoreError>>;
  get(path: AbsoluteFilePath): Promise<Result<FileEnvelope, FileStoreError>>;
}

interface DeletableFileStore extends FileStore {
  delete(path: AbsoluteFilePath): Promise<Result<void, FileStoreError>>;
}

interface UpsertableFileStore extends FileStore {
  upsert(envelope: FileEnvelope): Promise<Result<void, FileStoreError>>;
}

interface ListableFileStore extends FileStore {
  list(path: AbsoluteFilePath): Promise<Result<AbsoluteFilePath[], FileStoreError>>;
}

// All capabilities combined:
type FullFileStore = DeletableFileStore & UpsertableFileStore & ListableFileStore;
```

### Path types

```typescript
type AbsoluteFilePath  // path from root, e.g. '/data/users/123.json'
type RelativeFilePath  // path relative to cwd
```

### FileEnvelope

```typescript
type FileEnvelope = {
  filePath: AbsoluteFilePath;
  content: Uint8Array;
};
```

### Errors

```typescript
NotFoundError |
  FileAlreadyExists |
  NotAllowedError |
  NotAFileError |
  NotADirectoryError |
  UnknownError;
```

## Implementations

### FileSystemFileStore

Reads/writes to the local filesystem. Implements `FullFileStore`.

```typescript
import { FileSystemFileStore } from '@technical/file-store';

const store = new FileSystemFileStore();

await store.insert({ filePath: '/tmp/hello.txt', content: new TextEncoder().encode('hello') });
const result = await store.get('/tmp/hello.txt');

if (result.isOk()) {
  const text = new TextDecoder().decode(result.value.content);
}
```

### InMemoryFileStore

Backed by a `Map`. Implements `FullFileStore`. Use this in tests.

```typescript
import { InMemoryFileStore } from '@technical/file-store';

const store = new InMemoryFileStore();
// Same API as FileSystemFileStore
```

## Higher-level stores

### KeyValueStore

Stores typed values as JSON files. Wraps any `FileStore`.

```typescript
import { KeyValueStore } from '@technical/file-store';

type User = { name: string; age: number };

const kvStore = new KeyValueStore<User>(
  fileStore,
  '/data/users', // base path
  (u) => JSON.stringify(u),
  (s) => JSON.parse(s) as User
);

await kvStore.set('user-123', { name: 'Alice', age: 30 });
const user = await kvStore.get('user-123'); // Optional<User>
```

### SetStore

Stores a set of string members as a JSON array in a single file.

```typescript
import { SetStore } from '@technical/file-store';

const set = new SetStore(fileStore, '/data/active-ids.json');

await set.add('abc');
await set.has('abc'); // true
await set.remove('abc');
```
