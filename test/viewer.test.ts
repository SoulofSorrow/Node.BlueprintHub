import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { look, words } from '../public/js/viewer/kinds.js';
import { parseNodes } from '../public/js/viewer/parse.js';

const sample = readFileSync(new URL('./fixtures/function-pure.txt', import.meta.url), 'utf8');

test('a pure function names its target like the editor', () => {
  const [node] = parseNodes(sample);
  assert.deepEqual(look(node), {
    shape: 'node', title: 'Get Server World Time Seconds', subtitle: 'Target is Game State Base', tone: 'pure', icon: 'ƒ',
  });
  assert.deepEqual(node.pins.map((p) => [p.label || p.name, p.category, p.subObject]),
    [['Target', 'object', 'GameStateBase'], ['ReturnValue', 'real', '']]);
  assert.deepEqual(node.pins[0].linkIds, ['036DF51D4CD8F40E0E4FD5AEEF1E728B']);
});

test('a library call, with its target pin hidden, has no subtitle', () => {
  const [node] = parseNodes(sample.replace('PinName="self",', 'PinName="self",bHidden=True,'));
  assert.equal(look(node).subtitle, '');
});

test('a cast is named after its class', () => {
  const [node] = parseNodes(`Begin Object Class=/Script/BlueprintGraph.K2Node_DynamicCast Name="C"
TargetType="/Script/Engine.BlueprintGeneratedClass'/Game/BP_Door.BP_Door_C'"
End Object`);
  assert.equal(look(node).title, 'Cast To BP Door');
});

test('names split into words', () => {
  assert.equal(words('K2_GetActorLocation'), 'Get Actor Location');
  assert.equal(words('IsAIControlled'), 'Is AI Controlled');
});
