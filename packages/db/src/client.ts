import { Pool } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import * as schema from './schema';
import { runMigrations } from './migrate';

const DATABASE_URL = process.env.DATABASE_URL;
if (!DATABASE_URL) {
  throw new Error(
    '[db] DATABASE_URL is required. Set it to a PostgreSQL connection string, e.g.:\n' +
    '  postgresql://user:password@localhost:5432/aigc_commerce',
  );
}

export const pool = new Pool({
  connectionString: DATABASE_URL,
  max: parseInt(process.env.DATABASE_POOL_SIZE ?? '10', 10),
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
});

export const db = drizzle(pool, { schema });
export type Db = typeof db;

/** Initialize DB by running pending drizzle-kit migrations. */
export async function initDb(): Promise<void> {
  await runMigrations();
}
