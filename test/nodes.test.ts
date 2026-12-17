import assert from 'node:assert/strict';
import { test } from 'node:test';
import { client, created, registered, setup } from './helpers.ts';

const call = `Begin Object Class=/Script/BlueprintGraph.K2Node_CallFunction Name="F"
   FunctionReference=(MemberName="OpenDoor",bSelfContext=True)
End Object
`;

test('editors link nodes and mark variables replicated; others cannot', async () => {
  const { app, close } = await setup();
  try {
    const owner = await registered(app, 'owner');
    const other = await registered(app, 'other');
    const target = await created(owner, { title: 'Open door body' });
    const hidden = await created(other, { title: 'Secret body', visibility: 'private' });
    const slug = await created(owner, { content: call });
    const node = `/blueprint/${slug}/node`;

    assert.equal((await other.post(node, { key: 'call:OpenDoor', target })).statusCode, 403);
    assert.equal((await owner.post(node, { key: 'call:OpenDoor', target: hidden })).statusCode, 404);
    assert.equal((await owner.post(node, { key: 'call:Nope', target })).statusCode, 400);
    assert.equal((await owner.post(node, { key: 'call:OpenDoor', target: `/blueprint/${target}` })).statusCode, 303);
    assert.equal((await owner.post(node, { variable: 'Is Open?', mode: 'replicated' })).statusCode, 303);

    const page = (await client(app).get(`/blueprint/${slug}`)).body;
    assert.match(page, /Open door body ↗/);
    assert.match(page, /data-replicated="Is Open\?"/);
    assert.doesNotMatch(page, /data-edit=/);

    await owner.post(node, { key: 'call:OpenDoor', target: '' });
    await owner.post(node, { variable: 'Is Open?', mode: 'none' });
    const after = (await owner.get(`/blueprint/${slug}`)).body;
    assert.doesNotMatch(after, /Open door body ↗/);
    assert.match(after, /data-replicated=""/);
    assert.match(after, /data-edit=/);
  } finally {
    await close();
  }
});

test('RepNotify keeps a linked OnRep function until the variable stops notifying', async () => {
  const { app, close } = await setup();
  try {
    const owner = await registered(app, 'owner');
    const target = await created(owner, { title: 'Health changed body', type: 'function' });
    const slug = await created(owner, { content: `Begin Object Class=/Script/BlueprintGraph.K2Node_VariableGet Name="V"
   VariableReference=(MemberName="Health",bSelfContext=True)
End Object
` });
    const node = `/blueprint/${slug}/node`;
    assert.equal((await owner.post(node, { variable: 'Health', mode: 'sometimes' })).statusCode, 400);
    assert.equal((await owner.post(node, { variable: 'Health', mode: 'repnotify', target })).statusCode, 303);
    const page = (await client(app).get(`/blueprint/${slug}`)).body;
    assert.match(page, /data-repnotify="Health"/);
    assert.match(page, /OnRep_Health<\/code> <a[^>]*>Health changed body ↗/);

    await owner.post(node, { variable: 'Health', mode: 'replicated' });
    const after = (await client(app).get(`/blueprint/${slug}`)).body;
    assert.match(after, /data-repnotify=""/);
    assert.match(after, /data-replicated="Health"/);
    assert.doesNotMatch(after, /Health changed body/);
  } finally {
    await close();
  }
});

test('editors give variables a default value, which the page lists and forks keep', async () => {
  const { app, close } = await setup();
  try {
    const owner = await registered(app, 'owner');
    const other = await registered(app, 'other');
    const slug = await created(owner, { content: `Begin Object Class=/Script/BlueprintGraph.K2Node_VariableGet Name="V"
   VariableReference=(MemberName="Health",bSelfContext=True)
End Object
` });
    const node = `/blueprint/${slug}/node`;
    assert.equal((await other.post(node, { variable: 'Health', value: '5' })).statusCode, 403);
    assert.equal((await owner.post(node, { variable: 'Armour', value: '5' })).statusCode, 400);
    assert.equal((await owner.post(node, { variable: 'Health', value: 'x'.repeat(1001) })).statusCode, 400);
    assert.equal((await owner.post(node, { variable: 'Health', value: '<b>100</b>' })).statusCode, 303);
    const page = (await client(app).get(`/blueprint/${slug}`)).body;
    assert.match(page, /default<\/span> <code>&lt;b&gt;100&lt;\/b&gt;<\/code>/);

    const forked = await other.post(`/blueprint/${slug}/fork`, {});
    assert.match((await other.get(String(forked.headers.location))).body, /default<\/span> <code>/);

    await owner.post(node, { variable: 'Health', value: ' ' });
    assert.doesNotMatch((await client(app).get(`/blueprint/${slug}`)).body, /default<\/span>/);
  } finally {
    await close();
  }
});
