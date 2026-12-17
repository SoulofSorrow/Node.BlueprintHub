import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { base32, codeAt, matchStep, PERIOD_MS } from '../src/libs/totp.ts';
import { client, registered, setup } from './helpers.ts';

const KEY = 'deploy-key-for-tests';
const now = () => Math.floor(Date.now() / PERIOD_MS);

describe('totp', () => {
  test('matches the RFC 6238 test vectors', () => {
    const secret = base32(Buffer.from('12345678901234567890'));
    assert.equal(secret, 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');
    assert.equal(codeAt(secret, 1), '287082');
    assert.equal(codeAt(secret, Math.floor(1111111109 / 30)), '081804');
    assert.equal(matchStep(secret, '287 082', 59_000), 1);
    assert.equal(matchStep(secret, '000000', 59_000), null);
  });
});

describe('maintainer two-factor', () => {
  let t: Awaited<ReturnType<typeof setup>>;
  let secret = '';
  before(async () => { t = await setup({ ADMIN_KEY: KEY }); });
  after(async () => { await t.close(); });

  const credentials = { identity: 'owner', password: 'test-password-123' };

  test('enrolment needs the admin key, then a code', async () => {
    const owner = await registered(t.app, 'owner');
    assert.equal((await client(t.app).get('/admin/setup')).statusCode, 303);
    assert.equal((await owner.post('/admin/setup', { key: 'wrong-key-wrong-key' })).statusCode, 403);
    assert.equal((await owner.post('/admin/setup/confirm', { code: '123456' })).statusCode, 401);

    const page = await owner.post('/admin/setup', { key: KEY });
    assert.match(page.body, /<svg/);
    secret = /<code>([A-Z2-7]{32})<\/code>/.exec(page.body)![1];
    assert.equal((await owner.get('/admin')).statusCode, 404);

    const other = client(t.app);
    await other.post('/login', credentials);
    assert.equal((await owner.post('/admin/setup/confirm', { code: codeAt(secret, now() - 1) })).statusCode, 303);
    assert.equal((await owner.get('/admin')).statusCode, 200);
    // Sessions opened with a password alone are gone.
    assert.equal((await other.get('/portal')).statusCode !== 200, true);
  });

  test('every later sign-in asks for a code that was not used before', async () => {
    const c = client(t.app);
    const first = await c.post('/login', { ...credentials, next: '/admin' });
    assert.equal(first.headers.location, '/login/2fa?next=%2Fadmin');
    assert.equal((await c.get('/admin')).statusCode, 404);
    assert.equal((await c.post('/login/2fa', { code: codeAt(secret, now() - 1) })).statusCode, 401);
    const done = await c.post('/login/2fa', { code: codeAt(secret, now()), next: '/admin' });
    assert.equal(done.headers.location, '/admin');
    assert.equal((await c.get('/admin')).statusCode, 200);
  });

  test('a code without a passed password gets nowhere', async () => {
    const c = client(t.app);
    c.jar.bh_2fa = `1.${Date.now() + 60_000}.forged`;
    assert.equal((await c.post('/login/2fa', { code: codeAt(secret, now() + 1) })).headers.location, '/login');
  });

  test('the role alone gives no admin power', async () => {
    const user = await registered(t.app, 'promoted');
    await t.db.run("UPDATE users SET role='admin' WHERE username='promoted'");
    assert.equal((await user.get('/admin')).statusCode, 404);
  });
});

describe('without ADMIN_KEY', () => {
  test('the setup page does not exist', async () => {
    const t = await setup();
    const user = await registered(t.app, 'someone');
    assert.equal((await user.get('/admin/setup')).statusCode, 404);
    await t.close();
  });
});
