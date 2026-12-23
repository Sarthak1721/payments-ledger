import pg from 'pg';

// PostgreSQL sends BIGINT as text, because it can hold bigger numbers than JavaScript can store exactly.
// Amounts in paise fit easily, so read them as numbers, but refuse any value that would be rounded.
pg.types.setTypeParser(pg.types.builtins.INT8, (text) => {
  const value = Number(text);
  if (!Number.isSafeInteger(value)) throw new Error(`${text} is too large to read exactly`);
  return value;
});

export function createPool(databaseUrl: string | undefined): pg.Pool {
  if (!databaseUrl) throw new Error('DATABASE_URL is missing. Copy .env.example to .env first.');

  const pool = new pg.Pool({ connectionString: databaseUrl });
  // Without this, restarting PostgreSQL would also crash the API.
  pool.on('error', (error) => console.error('Lost a database connection:', error.message));
  return pool;
}
