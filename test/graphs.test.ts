import assert from 'node:assert/strict';
import { test } from 'node:test';
import { detectType } from '../src/functions/detect.ts';
import { diffGraphs } from '../src/functions/graph.ts';
import { graphProblem, guessGraph, joinGraphs, splitGraphs } from '../public/js/viewer/graphs.js';
import { widgetTree } from '../public/js/viewer/widgets.js';
import { created, graph, post, registered, setup } from './helpers.ts';

const fn = `Begin Object Class=/Script/BlueprintGraph.K2Node_FunctionEntry Name="E"
   FunctionReference=(MemberName="ApplyOptions")
   NodeGuid=1
End Object`;
const designer = `Begin Object Class=/Script/UMG.CanvasPanel Name="Root"
   Begin Object Class=/Script/UMG.CanvasPanelSlot Name="CanvasPanelSlot_0"
   End Object
   Begin Object Name="CanvasPanelSlot_0"
      Content=/Script/UMG.Button'"Play"'
      Parent=/Script/UMG.CanvasPanel'"Root"'
   End Object
End Object
Begin Object Class=/Script/UMG.Button Name="Play"
End Object`;
const both = joinGraphs([{ kind: 'graph', name: 'EventGraph', text: graph }, { kind: 'function', name: 'ApplyOptions', text: fn }]);

test('a plain paste stays as it is; several graphs round trip', () => {
  assert.equal(joinGraphs(splitGraphs(graph)), graph);
  assert.deepEqual(splitGraphs(both).map((g) => [g.kind, g.name]), [['graph', 'EventGraph'], ['function', 'ApplyOptions']]);
  assert.equal(joinGraphs(splitGraphs(both)), both);
  assert.equal(splitGraphs(both)[1].text, fn);
});

test('names must be there and differ, and each graph needs text', () => {
  assert.equal(graphProblem(both), '');
  assert.match(graphProblem(`#graph function A\n${fn}\n#graph function a\n${fn}`), /Two graphs/);
  assert.match(graphProblem(`#graph function A\n${fn}\n#graph macro B\nhello`), /no Unreal text/);
});

test('the kind is read from a paste, and functions do not retype a blueprint', () => {
  assert.deepEqual(guessGraph(fn), { kind: 'function', name: 'ApplyOptions' });
  assert.equal(guessGraph(designer).kind, 'widget');
  assert.equal(detectType(fn), 'function');
  assert.equal(detectType(both), 'blueprint');
  assert.equal(detectType(graph, 'Widget'), 'widget-blueprint');
  assert.equal(detectType(`#graph widget Designer\n${designer}`), 'widget-blueprint');
});

test('the designer text gives the widget hierarchy', () => {
  const tree = widgetTree(designer);
  assert.deepEqual(tree.map((w) => [w.name, w.cls, w.children.map((c) => c.name)]), [['Root', 'CanvasPanel', ['Play']]]);
});

test('a diff says which graph changed', () => {
  const changes = diffGraphs(both, both.replace(fn, fn.replace('NodeGuid=1', 'NodeGuid=2')));
  assert.deepEqual([...new Set(changes.map((c) => c.graph))], ['ApplyOptions']);
});

test('one blueprint is saved and shown with its graphs', async () => {
  const { app, close } = await setup();
  try {
    const user = await registered(app, 'nester');
    const slug = await created(user, { content: both, class_tag: 'Widget' });
    const page = (await user.get(`/blueprint/${slug}`)).body;
    assert.match(page, /#graph function ApplyOptions/);
    assert.match(page, /widget-blueprint/);
    const bad = await user.post('/create', post({ content: `${both}\n#graph macro Empty\nnothing here` }));
    assert.equal(bad.statusCode, 400);
  } finally {
    await close();
  }
});
