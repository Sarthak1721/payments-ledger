import { createPool } from '../src/db/pool.ts';
import { loadSampleData } from '../src/db/setup.ts';

const pool = createPool(process.env.DATABASE_URL);
await loadSampleData(pool);
const accounts = await pool.query('SELECT name, balance_paise FROM accounts ORDER BY id');
await pool.end();

console.table(accounts.rows);
