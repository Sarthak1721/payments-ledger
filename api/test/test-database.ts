import { createPool } from '../src/db/pool.ts';
import { migrate } from '../src/db/setup.ts';

/** Tests use their own database, ledger_test, so they never touch the data you work with. */
export async function openTestDatabase() {
  const mainPool = createPool(process.env.DATABASE_URL);
  const found = await mainPool.query("SELECT 1 FROM pg_database WHERE datname = 'ledger_test'");
  if (found.rowCount === 0) await mainPool.query('CREATE DATABASE ledger_test');
  await mainPool.end();

  const testUrl = new URL(process.env.DATABASE_URL!);
  testUrl.pathname = '/ledger_test';
  const pool = createPool(testUrl.href);
  await migrate(pool);
  return pool;
}

export const BANK = '11111111-1111-4111-8111-111111111111';
export const ASHA = '22222222-2222-4222-8222-222222222222';
export const RAVI = '33333333-3333-4333-8333-333333333333';
export const ASHA_TO_RAVI = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
