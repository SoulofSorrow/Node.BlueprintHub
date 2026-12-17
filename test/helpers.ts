import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildApp } from '../src/app.ts';
import { loadConfig } from '../src/config.ts';
import { openDb } from '../src/libs/db.ts';

export const graph = readFileSync(join(import.meta.dirname, 'fixtures/blueprint.txt'), 'utf8').replace(/\r\n/g, '\n');
export const material = readFileSync(join(import.meta.dirname, 'fixtures/material.txt'), 'utf8').replace(/\r\n/g, '\n');

export async function setup(env: Record<string, string> = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'bph-'));
  const config = loadConfig({ DATA_DIR: dir, RATE_LIMIT: 'off', SECRET: 'x'.repeat(40), BACKUP_INTERVAL_HOURS: '0', ...env });
  const db = openDb(config.dbPath);
  const app = await buildApp(config, db);
  const close = async () => {
    await app.close();
    db.close();
    rmSync(dir, { recursive: true, force: true });
  };
  return { app, db, config, close };
}

export type App = Awaited<ReturnType<typeof setup>>['app'];

/** A browser-like visitor: keeps cookies and sends the CSRF token from the page it loaded. */
export function client(app: App) {
  const jar: Record<string, string> = {};
  async function request(method: 'GET' | 'POST', url: string, form?: Record<string, string>) {
    const res = await app.inject({
      method, url, cookies: jar,
      headers: form ? { 'content-type': 'application/x-www-form-urlencoded' } : {},
      payload: form ? new URLSearchParams(form).toString() : undefined,
    });
    for (const c of res.cookies) c.value ? (jar[c.name] = c.value) : delete jar[c.name];
    return res;
  }
  const get = (url: string) => request('GET', url);
  async function post(url: string, form: Record<string, string> = {}) {
    const page = await get('/how-to');
    const csrf = /name="csrf" content="([^"]+)"/.exec(page.body)![1];
    return request('POST', url, { _csrf: csrf, ...form });
  }
  return { get, post, request, jar };
}

export type Client = ReturnType<typeof client>;

export async function registered(app: App, name: string) {
  const c = client(app);
  const res = await c.post('/register', { username: name, email: `${name}@example.test`, password: 'test-password-123' });
  if (res.statusCode !== 303) throw new Error(`register failed: ${res.statusCode}`);
  return c;
}

export const post = (over: Record<string, string> = {}) => ({
  title: 'Door logic', content: graph, ue_version: '5.9', visibility: 'public', ...over,
});

export async function created(c: Client, over: Record<string, string> = {}) {
  const res = await c.post('/create', post(over));
  if (res.statusCode !== 303) throw new Error(`create failed: ${res.statusCode} ${res.body.slice(0, 2000)}`);
  return String(res.headers.location).split('/').pop()!;
}
