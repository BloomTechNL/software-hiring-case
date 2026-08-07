export enum Environment {
  TEST = 'test',
  PRODUCTION = 'prod',
  IN_MEMORY = 'in-memory',
  LOCAL = 'local',
}

export function parseEnvironment(envString: string): Environment {
  const knownEnvironments = new Set<string>([
    Environment.LOCAL,
    Environment.PRODUCTION,
    Environment.TEST,
    Environment.IN_MEMORY,
  ]);

  if (knownEnvironments.has(envString)) {
    return envString as Environment;
  }

  throw new Error(`Unknown environment: ${envString}`);
}

export function getEnvironment(): Environment {
  return parseEnvironment(process.env.ENVIRONMENT || 'local');
}
