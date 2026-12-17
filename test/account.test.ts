import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { client, created, registered, setup } from './helpers.ts';

let t: Awaited<ReturnType<typeof setup>>;
before(async () => { t = await setup(); });
after(() => t.close());

const count = async (sql: string) => (await t.db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM ${sql}`))!.n;

describe('link previews', () => {
  it('gives every page a card with a picture that exists', async () => {
    const page = (await client(t.app).get('/how-to')).body;
    assert.match(page, /property="og:image" content="http[^"]+\/static\/img\/og\.png"/);
    assert.equal((await client(t.app).get('/static/img/og.png')).headers['content-type'], 'image/png');
  });
});

describe('account data', () => {
  it('exports your own data, and names others only while you may open them', async () => {
    const author = await registered(t.app, 'export-author');
    const fan = await registered(t.app, 'export-fan');
    const theirs = await created(author, { title: 'Theirs' });
    const mine = await created(fan, { title: 'Mine', tags: 'doors' });
    await fan.post(`/blueprint/${theirs}/star`);
    await fan.post(`/blueprint/${theirs}/comments`, { body: 'Nice' });

    const res = await fan.get('/portal/export');
    assert.match(String(res.headers['content-disposition']), /attachment/);
    const data = res.json();
    assert.equal(data.account.username, 'export-fan');
    assert.deepEqual(data.blueprints.map((b: any) => [b.slug, b.tags, b.versions.length]), [[mine, ['doors'], 1]]);
    assert.ok(data.stars[0].blueprint.endsWith(theirs));
    assert.equal(data.comments[0].body, 'Nice');
    assert.doesNotMatch(res.body, /password|scrypt|Theirs/);

    await t.db.run("UPDATE blueprints SET visibility='private' WHERE slug=?", theirs);
    assert.equal((await fan.get('/portal/export')).json().stars[0].blueprint, null);
    assert.equal((await client(t.app).get('/portal/export')).statusCode, 401);
  });

  it('deletes the account and what it owns, and keeps other people’s forks', async () => {
    const leaver = await registered(t.app, 'leaver');
    const other = await registered(t.app, 'stayer');
    const original = await created(leaver, { title: 'Zebra original' });
    await other.post(`/blueprint/${original}/fork`);
    await other.post('/follow', { kind: 'author', name: 'leaver', on: '1' });

    const bad = async (form: Record<string, string>) => (await leaver.post('/portal/delete-account', form)).statusCode;
    assert.equal(await bad({ confirm: 'nobody', password: 'test-password-123' }), 400);
    assert.equal(await bad({ confirm: 'leaver', password: 'wrong-password' }), 401);

    const res = await leaver.post('/portal/delete-account', { confirm: 'leaver', password: 'test-password-123' });
    assert.equal(res.headers.location, '/?deleted=1');
    assert.equal(leaver.jar.bh_s, undefined);
    assert.equal(await count("users WHERE username='leaver'"), 0);
    assert.equal(await count("blueprints WHERE title='Zebra original' AND forked_from IS NULL"), 1);
    assert.equal(await count("follows WHERE kind='author'"), 0);
    assert.equal(await count('blueprints_fts WHERE rowid NOT IN (SELECT id FROM blueprints)'), 0);
    assert.equal((await client(t.app).get(`/blueprint/${original}`)).statusCode, 404);
  });

  it('lets a guest delete, and keeps the only maintainer', async () => {
    const guest = client(t.app);
    await guest.post('/guest');
    const name = (await t.db.get<{ username: string }>('SELECT username FROM users WHERE is_guest=1'))!.username;
    assert.equal((await guest.post('/portal/delete-account', { confirm: name })).statusCode, 303);

    const boss = await registered(t.app, 'only-boss');
    await t.db.run("UPDATE users SET role='admin', totp_secret='JBSWY3DPEHPK3PXP' WHERE username='only-boss'");
    assert.equal((await boss.post('/portal/delete-account', { confirm: 'only-boss', password: 'test-password-123' })).statusCode, 409);
  });
});
