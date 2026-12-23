import express, { type ErrorRequestHandler, type Express } from 'express';
import type { Pool } from 'pg';
import { ZodError } from 'zod';
import { accountRoutes } from './accounts/accounts.routes.ts';
import { ledgerRoutes } from './ledger/ledger.routes.ts';

export function createApp(pool: Pool): Express {
  const app = express();
  app.use(express.json());

  // A signpost for anyone who opens the bare address in a browser.
  app.get('/', (_req, res) => {
    res.json({
      name: 'Payments ledger API',
      endpoints: ['GET /health', 'GET /accounts', 'POST /accounts', 'GET /ledger/check'],
    });
  });

  app.get('/health', async (_req, res) => {
    await pool.query('SELECT 1');
    res.json({ database: 'connected' });
  });
  app.use('/accounts', accountRoutes(pool));
  app.use('/ledger', ledgerRoutes(pool));

  app.use((_req, res) => {
    res.status(404).json({ error: 'Not found' });
  });
  app.use(handleError);
  return app;
}

// Express sends every error here, including ones thrown inside async routes.
const handleError: ErrorRequestHandler = (error, _req, res, _next) => {
  if (error instanceof ZodError) {
    const issue = error.issues[0];
    res.status(400).json({ error: `${issue?.path.join('.') || 'body'}: ${issue?.message}` });
    return;
  }
  if (error.type === 'entity.parse.failed') {
    res.status(400).json({ error: 'The request body is not valid JSON' });
    return;
  }
  console.error(error);
  res.status(500).json({ error: 'Something went wrong' });
};
