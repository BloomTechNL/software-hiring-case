import { AppScope } from '@technical/composition';
import { Pool } from 'pg';

export async function postgresPool(scope: AppScope): Promise<Pool> {
  const uri = await getPostgresURI();
  return scope.resolve(async () => new Pool({ connectionString: uri }));
}

async function getPostgresURI(): Promise<string> {
  return Promise.resolve('postgresql://guest:guest@localhost:5432/guest');
}
