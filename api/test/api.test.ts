import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { after, beforeEach, test } from 'node:test';
import { createApp } from '../src/app.ts';
import { loadSampleData } from '../src/db/setup.ts';
import { ASHA, openTestDatabase } from './test-database.ts';

const pool = await openTestDatabase();
const server = createApp(pool).listen(0); // port 0 picks any free port
const baseUrl = `http://localhost:${(server.address() as AddressInfo).port}`;

beforeEach(() => loadSampleData(pool));
after(async () => {
  server.close();
  await pool.end();
});

async function get(path: string): Promise<{ status: number; body: any }> {
  const response = await fetch(baseUrl + path);
  return { status: response.status, body: await response.json() };
}

async function post(path: string, body: string): Promise<{ status: number; body: any }> {
  const response = await fetch(baseUrl + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body,
  });
  return { status: response.status, body: await response.json() };
}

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
  const { status, body } = await post('/accounts', '{ "name": "Meera" }');
  assert.equal(status, 201);
  assert.equal(body.name, 'Meera');
  assert.equal(body.balancePaise, 0);
});

test('bad input gets a 400, not a crash', async () => {
  assert.equal((await post('/accounts', '{ "name": "  " }')).status, 400);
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
