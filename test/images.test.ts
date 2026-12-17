import assert from 'node:assert/strict';
import { test } from 'node:test';
import { client, created, registered, setup } from './helpers.ts';

test('images can be inserted into a description; guests are told why they cannot upload', async () => {
  const { app, db, close } = await setup();
  try {
    const owner = await registered(app, 'owner');
    const slug = await created(owner, { description: 'Look:' });
    const { id } = (await db.get<{ id: number }>('SELECT id FROM blueprints WHERE slug=?', slug))!;
    await db.run('INSERT INTO images (blueprint_id, file, created_at) VALUES (?,?,?)', id, 'a.png', 1);
    const editing = (await owner.get(`/blueprint/${slug}/edit`)).body;
    assert.match(editing, new RegExp(`data-insert="!\\[screenshot\\]\\(/blueprint/${slug}/images/\\d+\\)"`));
    assert.match((await owner.get(`/blueprint/${slug}`)).body, /five at most \(1 used\)/);

    const guest = client(app);
    await guest.post('/guest');
    const own = await created(guest, {});
    assert.match((await guest.get(`/blueprint/${own}`)).body, /Guests cannot upload images/);
  } finally {
    await close();
  }
});
