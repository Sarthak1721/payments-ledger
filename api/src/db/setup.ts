import { readdir, readFile } from 'node:fs/promises';
import type { Pool } from 'pg';
import { inTransaction } from './transaction.ts';

const dbFolder = new URL('../../db/', import.meta.url);

/** Runs each file in db/migrations once, in name order, and returns the ones it ran. */
export async function migrate(pool: Pool): Promise<string[]> {
  await pool.query('CREATE TABLE IF NOT EXISTS migrations (file text PRIMARY KEY)');
  const done = await pool.query<{ file: string }>('SELECT file FROM migrations');
  const doneFiles = new Set(done.rows.map((row) => row.file));

  const files = await readdir(new URL('migrations/', dbFolder));
  const newFiles = files.filter((file) => file.endsWith('.sql') && !doneFiles.has(file)).sort();

  for (const file of newFiles) {
    const sql = await readFile(new URL(`migrations/${file}`, dbFolder), 'utf8');
    await inTransaction(pool, async (client) => {
      await client.query(sql);
      await client.query('INSERT INTO migrations (file) VALUES ($1)', [file]);
    });
  }
  return newFiles;
}

/** Replaces everything in the database with Bank, Asha, Ravi and two transfers. */
export async function loadSampleData(pool: Pool): Promise<void> {
  await pool.query(await readFile(new URL('sample-data.sql', dbFolder), 'utf8'));
}
