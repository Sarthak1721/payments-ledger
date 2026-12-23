import assert from 'node:assert/strict';
import { test } from 'node:test';
import { startTestApi } from './test-api.ts';
import { ASHA } from './test-database.ts';

const { pool, get, post } = await startTestApi();

test('the bare address lists the endpoints', async () => {
  const { status, body } = await get('/');
  assert.equal(status, 200);
  assert.ok(body.endpoints.includes('GET /ledger/check'));
});

test('health says the database is connected', async () => {
  assert.deepEqual(await get('/health'), { status: 200, body: { database: 'connected' } });
});

test('accounts show the balances after the two sample transfers', async () => {
  const { body } = await get('/accounts');
  const balances = body.map((account: any) => [account.name, account.balancePaise]);
  assert.deepEqual(balances, [
    ['Bank', -100000],
    ['Asha', 50000],
    ['Ravi', 50000],
  ]);
});

test('a new account starts at zero', async () => {
  const { status, body } = await post('/accounts', { name: 'Meera' });
  assert.equal(status, 201);
  assert.equal(body.name, 'Meera');
  assert.equal(body.balancePaise, 0);
});

test('bad input gets a 400, not a crash', async () => {
  assert.equal((await post('/accounts', { name: '  ' })).status, 400);
  assert.equal((await post('/accounts', '{ broken')).status, 400);
  assert.equal((await get('/nothing-here')).status, 404);
});

test('the ledger check passes, and notices money that appeared from nowhere', async () => {
  assert.deepEqual((await get('/ledger/check')).body, {
    correct: true,
    totalPaise: 0,
    mismatches: [],
  });

  await pool.query(`UPDATE accounts SET balance_paise = balance_paise + 100 WHERE id = '${ASHA}'`);

  assert.deepEqual((await get('/ledger/check')).body, {
    correct: false,
    totalPaise: 100,
    mismatches: [{ name: 'Asha', balancePaise: 50100, linesPaise: 50000 }],
  });
});
