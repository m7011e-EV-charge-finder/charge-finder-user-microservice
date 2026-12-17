import pg from 'pg';
import { config } from '../config.js';

let pool;

export async function connectPostgres() {
  pool = new pg.Pool(config.postgres);
  pool.on('error', (err) => console.error('PostgreSQL error:', err.message));
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `);
}

// Returns the user's row, creating it on their first request
export async function findOrCreateUser(id) {
  const { rows } = await pool.query(
    `INSERT INTO users (id) VALUES ($1)
     ON CONFLICT (id) DO UPDATE SET id = EXCLUDED.id
     RETURNING id, created_at`,
    [id]
  );
  return rows[0];
}

export async function closePostgres() {
  await pool?.end();
}
