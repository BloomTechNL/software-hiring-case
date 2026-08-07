import { Environment, parseEnvironment } from '../environment';

export function getAcceptanceTestTargetEnvironment(): Environment {
  const env = process.env.ACCEPTANCE_TEST_TARGET_ENVIRONMENT;
  return parseEnvironment(env || 'local');
}
