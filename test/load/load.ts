// Many people saving at once, over real HTTP against a throwaway database.
import assert from 'node:assert/strict';
import { graph, post, setup } from '../helpers.ts';

const USERS = Number(process.env.LOAD_USERS || 100);
const EACH = Number(process.env.LOAD_EACH || 10);

const t = await setup();
const base = await t.app.listen({ port: 0, host: '127.0.0.1', backlog: 2048 });

async function visitor() {
  const jar = new Map<string, string>();
  async function send(path: string, form?: Record<string, string>) {
    const res = await fetch(base + path, {
      method: form ? 'POST' : 'GET', redirect: 'manual',
      headers: { cookie: [...jar].map(([k, v]) => `${k}=${v}`).join('; ') },
      body: form ? new URLSearchParams(form) : undefined,
    });
    for (const line of res.headers.getSetCookie()) {
      const [name, value] = line.split(';')[0].split('=');
      jar.set(name, value);
    }
    return { status: res.status, location: res.headers.get('location') ?? '', text: await res.text() };
  }
  const submit = async (path: string, form: Record<string, string>) => {
    const csrf = /name="csrf" content="([^"]+)"/.exec((await send('/how-to')).text)![1];
    return send(path, { _csrf: csrf, ...form });
  };
  await submit('/guest', {});
  return { submit };
}

const timings: number[] = [];
try {
  const users = await Promise.all(Array.from({ length: USERS }, visitor));
  const started = performance.now();
  // Every user saves at the same moment, then again as soon as their last save returns.
  const results = (await Promise.all(users.map(async (u, i) => {
    const statuses: number[] = [];
    for (let n = 0; n < EACH; n++) {
      const from = performance.now();
      const res = await u.submit('/create', post({ title: `Load ${i}-${n}`, content: graph.replace('Hello', `Hi ${i}-${n}`) }));
      timings.push(performance.now() - from);
      statuses.push(res.status);
    }
    return statuses;
  }))).flat();
  const seconds = (performance.now() - started) / 1000;

  assert.equal(results.filter((s) => s === 303).length, USERS * EACH, 'every save must succeed');
  const { n } = (await t.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM blueprints'))!;
  assert.equal(n, USERS * EACH, 'no save may be lost');

  // Two editors, same starting version: exactly one wins.
  const [owner] = users;
  const slug = (await owner.submit('/create', post())).location.split('/').pop()!;
  const race = await Promise.all(['A', 'B'].map((x) =>
    owner.submit(`/blueprint/${slug}/edit`, post({ base_version: '1', content: graph.replace('Hello', x) }))));
  assert.deepEqual(race.map((r) => r.status).sort(), [303, 409]);

  timings.sort((a, b) => a - b);
  const at = (p: number) => `${Math.round(timings[Math.floor((timings.length - 1) * p)])} ms`;
  console.log(`${results.length} saves with ${USERS} users writing at once: all stored in ${seconds.toFixed(1)} s`);
  console.log(`per request (two round trips): median ${at(0.5)}, p95 ${at(0.95)}, slowest ${at(1)}`);
  console.log('stale edit correctly rejected');
} finally {
  await t.close();
}

