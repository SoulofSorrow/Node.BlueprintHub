import assert from 'node:assert/strict';
import { after, it } from 'node:test';
import { created, registered, setup } from './helpers.ts';

const t = await setup({ RATE_LIMIT: 'on' });
after(() => t.close());

it('limits comments per address', async () => {
  const c = await registered(t.app, 'chatty');
  const slug = await created(c);
  const codes: number[] = [];
  for (let i = 0; i < 11; i++) codes.push((await c.post(`/blueprint/${slug}/comments`, { body: `n${i}` })).statusCode);
  assert.deepEqual(codes.slice(0, 10), Array(10).fill(303));
  assert.equal(codes[10], 429);
});
