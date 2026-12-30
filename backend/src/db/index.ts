import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool, type PoolConfig } from 'pg';
import * as schema from './schema.js';

export type Database = NodePgDatabase<typeof schema>;

export interface DatabaseClient {
  pool: Pool;
  db: Database;
}

export interface DatabaseConfigOptions {
  connectionString?: string;
  sslMode?: string;
  rejectUnauthorized?: string | boolean;
  maxConnections?: number;
}

const SSL_REQUIRED_MODES = new Set([
  'require',
  'verify-ca',
  'verify-full',
  'prefer',
]);

export function resolveSslConfig(
  connectionString: string,
  options?: Pick<DatabaseConfigOptions, 'sslMode' | 'rejectUnauthorized'>,
): PoolConfig['ssl'] {
  const explicitMode = (options?.sslMode ?? process.env.DATABASE_SSL ?? 'auto')
    .trim()
    .toLowerCase();
  const rejectUnauthorizedRaw =
    options?.rejectUnauthorized ?? process.env.DATABASE_SSL_REJECT_UNAUTHORIZED ?? 'true';
  const rejectUnauthorized =
    typeof rejectUnauthorizedRaw === 'boolean'
      ? rejectUnauthorizedRaw
      : rejectUnauthorizedRaw.trim().toLowerCase() !== 'false';

  if (explicitMode === 'false' || explicitMode === 'disable' || explicitMode === '0') {
    return false;
  }

  if (explicitMode === 'true' || explicitMode === 'require' || explicitMode === '1') {
    return { rejectUnauthorized };
  }

  try {
    const parsed = new URL(connectionString);
    const urlSslMode = parsed.searchParams.get('sslmode')?.trim().toLowerCase();

    if (urlSslMode === 'disable') {
      return false;
    }

    const isNeonHost = parsed.hostname.toLowerCase().endsWith('.neon.tech');
    if (isNeonHost || (urlSslMode !== undefined && SSL_REQUIRED_MODES.has(urlSslMode))) {
      return { rejectUnauthorized };
    }
  } catch {
    // Fallback to pg default behavior if URL cannot be parsed by WHATWG URL.
  }

  return false;
}

export function buildPoolConfig(options?: DatabaseConfigOptions): PoolConfig {
  const connectionString = options?.connectionString ?? process.env.DATABASE_URL;
  if (!connectionString || connectionString.trim().length === 0) {
    throw new Error(
      'DATABASE_URL não configurada. Defina DATABASE_URL no arquivo .env (Postgres local ou Neon).',
    );
  }

  const envMax = Number(process.env.DATABASE_POOL_MAX ?? '10');
  const max =
    options?.maxConnections ??
    (Number.isInteger(envMax) && envMax > 0 ? envMax : 10);

  return {
    connectionString,
    max,
    ssl: resolveSslConfig(connectionString, options),
  };
}

export function createDatabaseClient(options?: DatabaseConfigOptions): DatabaseClient {
  const pool = new Pool(buildPoolConfig(options));
  const db = drizzle(pool, { schema });
  return { pool, db };
}

let cachedClient: DatabaseClient | null = null;

export function getDatabaseClient(): DatabaseClient {
  if (!cachedClient) {
    cachedClient = createDatabaseClient();
  }
  return cachedClient;
}

export async function closeDatabaseClient(): Promise<void> {
  if (cachedClient) {
    const client = cachedClient;
    cachedClient = null;
    await client.pool.end();
  }
}

export { schema };
