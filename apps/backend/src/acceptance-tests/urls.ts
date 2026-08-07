import { Environment } from '../environment';
import { getAcceptanceTestTargetEnvironment } from './get-acceptance-test-target-environment';

export function getBackendUrl() {
  const env = getAcceptanceTestTargetEnvironment();
  switch (env) {
    case Environment.LOCAL:
    case Environment.TEST:
      return 'http://localhost:3000';
    case Environment.IN_MEMORY:
      throw new Error('No API URL in in-memory environment');
    case Environment.PRODUCTION:
      throw new Error('No API URL in production environment');
  }
}
