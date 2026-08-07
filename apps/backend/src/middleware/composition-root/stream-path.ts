import { StreamPath } from '@technical/event-store';

type AppModule = 'flower-management';

export function streamPath(module: AppModule, streamType: string, id?: string): StreamPath {
  if (id) {
    return StreamPath.fromString(`${module}/${streamType}/${id}`);
  }
  return StreamPath.fromString(`${module}/${streamType}`);
}
