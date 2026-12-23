import type { Pool } from 'pg';

export type Account = { id: string; name: string; balancePaise: number };

export async function listAccounts(pool: Pool): Promise<Account[]> {
  const result = await pool.query<Account>(
    'SELECT id, name, balance_paise AS "balancePaise" FROM accounts ORDER BY created_at, id',
  );
  return result.rows;
}

/** A new account starts at zero. Money only ever arrives through a transfer. */
export async function createAccount(pool: Pool, name: string): Promise<Account> {
  const result = await pool.query<Account>(
    'INSERT INTO accounts (name) VALUES ($1) RETURNING id, name, balance_paise AS "balancePaise"',
    [name],
  );
  return result.rows[0]!;
}
