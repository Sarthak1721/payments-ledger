import type { Pool, PoolClient } from 'pg';
import { inTransaction } from '../db/transaction.ts';
import { ApiError } from '../errors.ts';

export type TransferRequest = {
  fromAccountId: string;
  toAccountId: string;
  amountPaise: number;
  idempotencyKey: string;
};

export type Transfer = {
  id: string;
  fromAccountId: string;
  toAccountId: string;
  amountPaise: number;
  createdAt: Date;
};

// Reads a row of the transfers table with the names used in TypeScript.
const transferColumns = `
  id,
  from_account_id AS "fromAccountId",
  to_account_id AS "toAccountId",
  amount_paise AS "amountPaise",
  created_at AS "createdAt"`;

export type SentMoney = { transfer: Transfer; isRepeat: boolean };

/** Moves money once for each idempotency key, however many times the request arrives. */
export function sendMoney(pool: Pool, request: TransferRequest): Promise<SentMoney> {
  return inTransaction(pool, (client) => moveMoney(client, request));
}

// Gets only the transaction's client, not the pool, so nothing in here can escape the transaction.
async function moveMoney(client: PoolClient, request: TransferRequest): Promise<SentMoney> {
  const { fromAccountId, toAccountId, amountPaise, idempotencyKey } = request;

  // 1. Save the transfer. If its key was used before, PostgreSQL skips it and no row comes back.
  const inserted = await client.query<Transfer>(
    `INSERT INTO transfers (from_account_id, to_account_id, amount_paise, idempotency_key)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (idempotency_key) DO NOTHING
     RETURNING ${transferColumns}`,
    [fromAccountId, toAccountId, amountPaise, idempotencyKey],
  );
  const transfer = inserted.rows[0];

  // 2. No row means a repeat: return the first transfer, and move no money.
  if (!transfer) {
    const found = await client.query<Transfer>(
      `SELECT ${transferColumns} FROM transfers WHERE idempotency_key = $1`,
      [idempotencyKey],
    );
    const first = found.rows[0]!;
    const isSamePayment =
      first.fromAccountId === fromAccountId &&
      first.toAccountId === toAccountId &&
      first.amountPaise === amountPaise;
    if (!isSamePayment) {
      throw new ApiError(422, 'This Idempotency-Key was used for another payment');
    }
    return { transfer: first, isRepeat: true };
  }

  // 3. Save the two ledger lines: minus for the sender, plus for the receiver.
  await client.query(
    `INSERT INTO ledger_entries (transfer_id, account_id, amount_paise)
     VALUES ($1, $2, $3), ($1, $4, $5)`,
    [transfer.id, fromAccountId, -amountPaise, toAccountId, amountPaise],
  );

  // 4. Change both balances. If the sender has too little, PostgreSQL refuses and all of this is undone.
  await client.query('UPDATE accounts SET balance_paise = balance_paise - $1 WHERE id = $2', [
    amountPaise,
    fromAccountId,
  ]);
  await client.query('UPDATE accounts SET balance_paise = balance_paise + $1 WHERE id = $2', [
    amountPaise,
    toAccountId,
  ]);

  // 5. Return the new transfer. inTransaction then saves everything together with COMMIT.
  return { transfer, isRepeat: false };
}
