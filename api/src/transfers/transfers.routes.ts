import { Router } from 'express';
import type { Pool } from 'pg';
import { z } from 'zod';
import { ApiError } from '../errors.ts';
import { sendMoney } from './transfers.service.ts';

const transferSchema = z
  .object({
    fromAccountId: z.uuid(),
    toAccountId: z.uuid(),
    amountPaise: z.int().positive(),
  })
  .refine((transfer) => transfer.fromAccountId !== transfer.toAccountId, {
    path: ['toAccountId'],
    error: 'Must be a different account',
  });

export function transferRoutes(pool: Pool): Router {
  const router = Router();

  router.post('/', async (req, res) => {
    const idempotencyKey = req.get('Idempotency-Key');
    if (!idempotencyKey || idempotencyKey.length > 255) {
      throw new ApiError(400, 'Send an Idempotency-Key header of at most 255 characters');
    }
    const details = transferSchema.parse(req.body);

    const { transfer, isRepeat } = await sendMoney(pool, { ...details, idempotencyKey });
    // 201 means the money moved just now. 200 means it had already moved, and this is that transfer.
    res.status(isRepeat ? 200 : 201).json(transfer);
  });

  return router;
}
