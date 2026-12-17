import { Pool, PoolConfig, QueryResult, QueryResultRow } from 'pg';
import env from './env';

const poolConfig: PoolConfig = env.databaseUrl
  ? {
      connectionString: env.databaseUrl,
      ssl: env.pg.ssl ? { rejectUnauthorized: false } : false,
    }
  : {
      host: env.pg.host,
      port: env.pg.port,
      database: env.pg.database,
      user: env.pg.user,
      password: env.pg.password,
      ssl: env.pg.ssl ? { rejectUnauthorized: false } : false,
    };

export const pool = new Pool(poolConfig);

pool.on('error', (err: Error) => {
  console.error('Unexpected PostgreSQL pool error:', err);
});

/**
 * Execute a parameterized SQL query using the shared pool.
 */
export const query = <T extends QueryResultRow = QueryResultRow>(
  text: string,
  params?: unknown[]
): Promise<QueryResult<T>> => pool.query<T>(text, params);

/**
 * Verify database connectivity.
 */
export const testConnection = async (): Promise<{ current_time: Date }> => {
  const { rows } = await pool.query<{ current_time: Date }>('SELECT NOW() AS current_time');
  return rows[0];
};
