import type { AddressInfo } from 'node:net';
import { after, beforeEach } from 'node:test';
import { createApp } from '../src/app.ts';
import { loadSampleData } from '../src/db/setup.ts';
import { openTestDatabase } from './test-database.ts';

/** Starts the API on the test database, and puts the sample data back before every test. */
export async function startTestApi() {
  const pool = await openTestDatabase();
  const server = createApp(pool).listen(0); // port 0 picks any free port
  const baseUrl = `http://localhost:${(server.address() as AddressInfo).port}`;

  beforeEach(() => loadSampleData(pool));
  after(async () => {
    server.close();
    await pool.end();
  });

  async function request(
    path: string,
    options?: RequestInit,
  ): Promise<{ status: number; body: any }> {
    const response = await fetch(baseUrl + path, options);
    return { status: response.status, body: await response.json() };
  }

  return {
    pool,
    get: (path: string) => request(path),
    /** Sends an object as JSON, or a string exactly as it is. */
    post: (path: string, body: unknown, headers: Record<string, string> = {}) =>
      request(path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: typeof body === 'string' ? body : JSON.stringify(body),
      }),
  };
}
