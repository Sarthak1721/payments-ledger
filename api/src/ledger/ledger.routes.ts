import { Router } from 'express';
import type { Pool } from 'pg';
import { checkLedger } from './ledger.service.ts';

export function ledgerRoutes(pool: Pool): Router {
  const router = Router();

  router.get('/check', async (_req, res) => {
    res.json(await checkLedger(pool));
  });

  return router;
}
