import { createPool } from '../src/db/pool.ts';
import { migrate } from '../src/db/setup.ts';

const pool = createPool(process.env.DATABASE_URL);
const files = await migrate(pool);
await pool.end();

console.log(
  files.length > 0 ? `Created the tables from ${files.join(', ')}` : 'Nothing new to run',
);
