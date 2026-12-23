import { Router } from 'express';
import type { Pool } from 'pg';
import { z } from 'zod';
import { createAccount, listAccounts } from './accounts.service.ts';

const newAccountSchema = z.object({ name: z.string().trim().min(1).max(100) });

export function accountRoutes(pool: Pool): Router {
  const router = Router();

  router.get('/', async (_req, res) => {
    res.json(await listAccounts(pool));
  });

  router.post('/', async (req, res) => {
    const { name } = newAccountSchema.parse(req.body);
    res.status(201).json(await createAccount(pool, name));
  });

  return router;
}
