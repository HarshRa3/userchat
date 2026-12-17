import fs from 'fs';
import path from 'path';
import { pool } from './db';

/**
 * Ensure PostgreSQL tables and indexes exist.
 */
export const initDatabaseSchema = async (): Promise<void> => {
  const schemaPath = path.resolve(process.cwd(), 'sql', 'schema.sql');
  const sql = fs.readFileSync(schemaPath, 'utf8');
  await pool.query(sql);
};
