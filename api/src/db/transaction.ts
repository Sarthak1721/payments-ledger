import type { Pool, PoolClient } from 'pg';

/** Runs the work as one unit: PostgreSQL keeps everything it saved, or nothing if any line throws. */
export async function inTransaction<T>(
  pool: Pool,
  work: (client: PoolClient) => Promise<T>,
): Promise<T> {
  // A transaction belongs to one connection, so every query inside it must use this client.
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
