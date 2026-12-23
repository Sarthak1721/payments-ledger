// What sendMoney must do, one behaviour per test.
// Every test starts with Asha and Ravi holding ₹500 each (50000 paise).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { startTestApi } from './test-api.ts';
import { ASHA, BANK, RAVI } from './test-database.ts';

const { pool, get, post } = await startTestApi();

function pay(key: string, amountPaise: number, from = ASHA, to = RAVI) {
  const details = { fromAccountId: from, toAccountId: to, amountPaise };
  return post('/transfers', details, { 'Idempotency-Key': key });
}

async function assertBalances(expected: { asha: number; ravi: number }) {
  const { body: accounts } = await get('/accounts');
  const balanceOf = (id: string) => accounts.find((account: any) => account.id === id).balancePaise;
  assert.deepEqual({ asha: balanceOf(ASHA), ravi: balanceOf(RAVI) }, expected);

  const { body: ledger } = await get('/ledger/check');
  assert.equal(ledger.correct, true, 'the ledger lines must match the balances');
}

test('money moves from the sender to the receiver', async () => {
  const { status, body } = await pay('key-1', 20000);

  assert.equal(status, 201);
  assert.equal(body.fromAccountId, ASHA);
  assert.equal(body.toAccountId, RAVI);
  assert.equal(body.amountPaise, 20000);
  await assertBalances({ asha: 30000, ravi: 70000 });
});

test('the same request sent again returns the first transfer and pays once', async () => {
  const first = await pay('key-1', 20000);
  const second = await pay('key-1', 20000);

  assert.equal(first.status, 201);
  assert.equal(second.status, 200);
  assert.deepEqual(second.body, first.body);
  await assertBalances({ asha: 30000, ravi: 70000 });
});

test('the same request sent 20 times at once pays once', async () => {
  // Open all 10 database connections first, so the requests really overlap.
  await Promise.all(Array.from({ length: 10 }, () => pool.query('SELECT pg_sleep(0.05)')));

  const answers = await Promise.all(Array.from({ length: 20 }, () => pay('key-1', 20000)));

  const statuses = answers.map((answer) => answer.status).sort();
  assert.deepEqual(statuses, [...Array(19).fill(200), 201]);
  assert.equal(new Set(answers.map((answer) => answer.body.id)).size, 1, 'all 20 get one transfer');
  await assertBalances({ asha: 30000, ravi: 70000 });
});

test('a key cannot be reused for a different payment', async () => {
  await pay('key-1', 20000);

  assert.equal((await pay('key-1', 10000)).status, 422, 'different amount');
  assert.equal((await pay('key-1', 20000, RAVI, ASHA)).status, 422, 'different accounts');
  await assertBalances({ asha: 30000, ravi: 70000 });
});

test('nobody can send more than they have', async () => {
  const { status, body } = await pay('key-1', 50001);

  assert.equal(status, 409);
  assert.equal(body.error, 'Not enough money in the account');
  await assertBalances({ asha: 50000, ravi: 50000 });
});

test('a failed payment leaves nothing behind, so the same request can work later', async () => {
  assert.equal((await pay('key-1', 60000)).status, 409);
  await pay('top-up', 10000, BANK, ASHA);

  assert.equal((await pay('key-1', 60000)).status, 201);
  await assertBalances({ asha: 0, ravi: 110000 });
});

test('an account that does not exist gets a 404', async () => {
  const nobody = '99999999-9999-4999-8999-999999999999';

  assert.equal((await pay('key-1', 20000, ASHA, nobody)).status, 404);
  assert.equal((await pay('key-2', 20000, nobody, RAVI)).status, 404);
  await assertBalances({ asha: 50000, ravi: 50000 });
});

test('a request with missing or wrong details gets a 400', async () => {
  const details = { fromAccountId: ASHA, toAccountId: RAVI, amountPaise: 20000 };

  assert.equal((await post('/transfers', details)).status, 400, 'no key');
  assert.equal((await pay('key-1', 0)).status, 400, 'zero');
  assert.equal((await pay('key-1', -100)).status, 400, 'negative');
  assert.equal((await pay('key-1', 99.5)).status, 400, 'part of a paisa');
  assert.equal((await pay('key-1', 20000, ASHA, ASHA)).status, 400, 'to the same account');
  assert.equal((await pay('key-1', 20000, 'asha')).status, 400, 'not an account id');
});
