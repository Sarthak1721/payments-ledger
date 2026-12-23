// Each test tries to break one rule with plain SQL, the way a bug in the API could.
// All of them pass only if PostgreSQL refuses.
import assert from 'node:assert/strict';
import { after, beforeEach, test } from 'node:test';
import { loadSampleData } from '../src/db/setup.ts';
import { ASHA, ASHA_TO_RAVI, openTestDatabase, RAVI } from './test-database.ts';

const pool = await openTestDatabase();
beforeEach(() => loadSampleData(pool));
after(() => pool.end());

const newTransfer = `INSERT INTO transfers (from_account_id, to_account_id, amount_paise, idempotency_key)`;

test('lines that do not add up to zero are refused', async () => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      `${newTransfer} VALUES ('${ASHA}', '${RAVI}', 10000, 'k1') RETURNING id`,
    );
    // ₹100 leaves Asha, but only ₹90 reaches Ravi.
    await client.query(
      `INSERT INTO ledger_entries (transfer_id, account_id, amount_paise)
       VALUES ($1, '${ASHA}', -10000), ($1, '${RAVI}', 9000)`,
      [rows[0].id],
    );
    await assert.rejects(client.query('COMMIT'), /add up to zero/);
  } finally {
    client.release();
  }

  const saved = await pool.query("SELECT 1 FROM transfers WHERE idempotency_key = 'k1'");
  assert.equal(saved.rowCount, 0, 'nothing from the bad transfer is saved');
});

test('a transfer without any lines is refused', async () => {
  await assert.rejects(
    pool.query(`${newTransfer} VALUES ('${ASHA}', '${RAVI}', 10000, 'k2')`),
    /at least 2 lines/,
  );
});

test('a customer cannot go below zero', async () => {
  await assert.rejects(
    pool.query(`UPDATE accounts SET balance_paise = -1 WHERE id = '${ASHA}'`),
    /balance_not_below_zero/,
  );
});

test('a saved line cannot be changed or deleted', async () => {
  await assert.rejects(
    pool.query('UPDATE ledger_entries SET amount_paise = 1'),
    /cannot be changed or deleted/,
  );
  await assert.rejects(pool.query('DELETE FROM ledger_entries'), /cannot be changed or deleted/);
});

test('a saved transfer cannot be changed', async () => {
  await assert.rejects(
    pool.query(`UPDATE transfers SET amount_paise = 1 WHERE id = '${ASHA_TO_RAVI}'`),
    /cannot be changed or deleted/,
  );
});

test('the same idempotency key cannot be used for a second transfer', async () => {
  await assert.rejects(
    pool.query(`${newTransfer} VALUES ('${ASHA}', '${RAVI}', 50000, 'sample-2')`),
    /one_transfer_per_key/,
  );
});

test('the amount must be above zero, and between two different accounts', async () => {
  await assert.rejects(
    pool.query(`${newTransfer} VALUES ('${ASHA}', '${RAVI}', 0, 'k3')`),
    /amount_above_zero/,
  );
  await assert.rejects(
    pool.query(`${newTransfer} VALUES ('${ASHA}', '${ASHA}', 100, 'k4')`),
    /two_different_accounts/,
  );
});
