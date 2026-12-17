import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findNodes, NODES, takesNodes } from '../public/js/viewer/catalog.js';
import { connect, conversions, convertType, pasteNodes } from '../public/js/viewer/edit.js';
import { look } from '../public/js/viewer/kinds.js';
import { parseNodes } from '../public/js/viewer/parse.js';
import { created, registered, setup } from './helpers.ts';

const build = (id: string, value = 'Health', type = 'int') => NODES.find((n) => n.id === id)!.build(value, type);
const add = (content: string, id: string) => pasteNodes(content, build(id), 0, 0).content;

test('every catalog node is one readable node with its own pin ids', () => {
  for (const entry of NODES) {
    const found = parseNodes(entry.build('Name', 'vector'));
    assert.equal(found.length, 1, entry.id);
    const ids = found[0].pins.map((p) => p.id);
    assert.ok(ids.every((id) => /^[0-9A-F]{32}$/.test(id)) && new Set(ids).size === ids.length, entry.id);
    assert.ok(entry.id === 'reroute' || entry.asks === 'variable' || look(found[0]).title, entry.id);
  }
});

test('a graph built from the catalog can be wired, converted and saved', async (t) => {
  const graph = add(add(add('', 'begin'), 'branch'), 'greater');
  const [begin, branch, greater] = parseNodes(graph);
  const pinOf = (n: typeof begin, name: string) => ({ node: n.name, pin: n.pins.find((p) => p.name === name)!.id });
  const one = connect(graph, pinOf(begin, 'then'), pinOf(branch, 'execute'));
  assert.equal(one.error, '');
  const two = connect(one.content, pinOf(greater, 'ReturnValue'), pinOf(branch, 'Condition'));
  assert.equal(two.error, '');
  assert.ok(conversions(greater));
  assert.match(convertType(two.content, greater.name, 'int'), /MemberName="Greater_IntInt"/);

  const { app, close } = await setup();
  t.after(close);
  const slug = await created(await registered(app, 'maker'), { content: two.content });
  assert.ok(slug);
});

test('a variable pin is named after the variable, not its type', () => {
  const [node] = parseNodes(build('set', 'Health', 'bool'));
  assert.deepEqual(node.pins.filter((p) => p.category === 'bool').map((p) => p.label), ['', '']);
});

test('adding the same node twice gives each its own name', () => {
  assert.deepEqual(parseNodes(add(add('', 'print'), 'print')).map((n) => n.name), ['K2Node_CallFunction_0', 'K2Node_CallFunction_1']);
});

test('a typed name cannot break out of its value', () => {
  const [node] = parseNodes(build('get', 'A",bHidden=True\nEnd Object', 'bool'));
  assert.equal(parseNodes(build('get', 'A",bHidden=True\nEnd Object')).length, 1);
  assert.equal(node.pins.length, 1);
  assert.equal(node.pins[0].hidden, false);
});

test('search and graph kind narrow the list', () => {
  assert.deepEqual(findNodes('blueprint', 'print str').map((n) => n.id), ['print']);
  assert.ok(!findNodes('function', '').some((n) => n.event || n.latent));
  assert.ok(findNodes('macro', 'delay').length);
  assert.equal(takesNodes('niagara'), false);
});

test('material nodes wire together and are kept apart from Blueprint nodes', () => {
  const graph = add(add(add('', 'result'), 'colour'), 'material-multiply');
  const [result, colour, multiply] = parseNodes(graph);
  assert.deepEqual([result, colour, multiply].map((n) => look(n).title), ['Material', 'Constant Colour', 'Multiply']);
  const end = (n: typeof result, name: string) => ({ node: n.name, pin: n.pins.find((p) => p.name === name)!.id });
  assert.equal(connect(graph, end(colour, 'Output'), end(multiply, 'A')).error, '');
  assert.equal(connect(graph, end(multiply, 'Output'), end(result, 'Base Color')).error, '');
  assert.ok(findNodes('graph', '').some((n) => n.material) && findNodes('graph', '').some((n) => !n.material));
  assert.ok(findNodes('blueprint', '', graph).every((n) => n.material || n.id === 'comment'));
  assert.ok(!findNodes('blueprint', '', add('', 'branch')).some((n) => n.material));
});
