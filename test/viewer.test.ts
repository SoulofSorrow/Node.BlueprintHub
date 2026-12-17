import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { replaceNode, setBool } from '../public/js/viewer/edit.js';
import { look, pinTip, replication, usesReplicated, words } from '../public/js/viewer/kinds.js';
import { linkKey, parseNodes } from '../public/js/viewer/parse.js';
import { angled } from '../public/js/viewer/wires.js';
import { created, post, registered, setup } from './helpers.ts';

const sample = readFileSync(new URL('./fixtures/function-pure.txt', import.meta.url), 'utf8');

test('a pure function names its target like the editor', () => {
  const [node] = parseNodes(sample);
  assert.deepEqual(look(node), {
    shape: 'node', title: 'Get Server World Time Seconds', subtitle: 'Target is Game State Base', tone: 'pure', icon: 'Function',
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
  assert.equal(look(node).title, 'Cast To BP_Door');
  assert.equal(look(node).tone, 'cast');
});

test('math from the engine draws as a symbol, a function of your own does not', () => {
  const call = (parent: string, name: string) => look(parseNodes(`Begin Object Class=/Script/BlueprintGraph.K2Node_CallFunction Name="M"
FunctionReference=(MemberParent="/Script/CoreUObject.Class'/Script/Engine.${parent}'",MemberName="${name}")
End Object`)[0]);
  assert.deepEqual(call('KismetMathLibrary', 'Greater_DoubleDouble'), { shape: 'compact', title: '>' });
  assert.equal(call('KismetArrayLibrary', 'Array_Length').title, 'LENGTH');
  assert.equal(call('MyLibrary', 'Add_Score').shape, 'node');
});

test('pin tooltips name the type as the editor does', () => {
  const [node] = parseNodes(readFileSync(new URL('./fixtures/variable-get.txt', import.meta.url), 'utf8'));
  assert.equal(look(node).shape, 'variable');
  assert.deepEqual(node.pins.map(pinTip), [
    'Match Start Time\nFloat (double-precision)', 'Target\nBP Shooter Game State Object Reference',
  ]);
});

test('a server event says where it runs, an ordinary one does not', () => {
  const event = (flags: number) => parseNodes(`Begin Object Class=/Script/BlueprintGraph.K2Node_CustomEvent Name="E"
CustomFunctionName="Hit"
FunctionFlags=${flags}
End Object`)[0];
  assert.match(replication(event(0x200040)), /Executes On Server/);
  assert.equal(replication(event(0)), '');
});

test('variables the author lists are marked replicated', () => {
  const [node] = parseNodes(readFileSync(new URL('./fixtures/variable-get.txt', import.meta.url), 'utf8'));
  assert.ok(usesReplicated(node, 'CurrentHP, Match Start Time'));
  assert.equal(usesReplicated(node, 'CurrentHP'), false);
  assert.equal(usesReplicated(node, ''), false);
});

test('each node keeps its own block, nested objects included', () => {
  const nodes = parseNodes('Begin Object Name="A"\n   Begin Object Name="Sub"\n   End Object\nEnd Object\nBegin Object Name="B"\n   NodePosX=1\nEnd Object\n');
  assert.equal(nodes[0].raw, 'Begin Object Name="A"\n   Begin Object Name="Sub"\n   End Object\nEnd Object');
  assert.equal(nodes[1].raw, 'Begin Object Name="B"\n   NodePosX=1\nEnd Object');
});

test('angled wires use straight runs and 45 degree diagonals', () => {
  const at = (x: number, y: number) => ({ x, y });
  assert.equal(angled(at(0, 0), at(200, 50)), 'M 0 0 L 134 0 L 184 50 L 200 50');
  assert.equal(angled(at(0, 0), at(82, 200)), 'M 0 0 L 16 0 L 66 50 L 66 200 L 82 200');
  assert.equal(angled(at(100, 0), at(0, 80)), 'M 100 0 L 116 0 L 116 40 L -16 40 L -16 80 L 0 80');
});

test('calls and casts have a link key', () => {
  const nodes = parseNodes('Begin Object Class=/Script/BlueprintGraph.K2Node_DynamicCast Name="C"\n   TargetType="/Script/Engine.BlueprintGeneratedClass\'/Game/BP_Door.BP_Door_C\'"\nEnd Object\n'
    + 'Begin Object Class=/Script/BlueprintGraph.K2Node_CallFunction Name="F"\n   FunctionReference=(MemberParent="/Script/CoreUObject.Class\'/Script/Engine.GameplayStatics\'",MemberName="GetGameState")\nEnd Object\n');
  assert.deepEqual(nodes.map(linkKey), ['cast:BP_Door', 'call:GameplayStatics.GetGameState']);
});

test('names split into words', () => {
  assert.equal(words('K2_GetActorLocation'), 'Get Actor Location');
  assert.equal(words('IsAIControlled'), 'Is AI Controlled');
});

test('the replicated variables field is saved and reaches the graph', async () => {
  const { app, close } = await setup();
  const c = await registered(app, 'repl');
  const slug = await created(c, { replicated: 'MatchStartTime\nCurrent HP, <b>"x' });
  assert.match((await c.get(`/blueprint/${slug}`)).body, /data-replicated="MatchStartTime, Current HP, bx"/);
  await c.post(`/blueprint/${slug}/edit`, post({ base_version: '1', replicated: 'Score' }));
  assert.match((await c.get(`/embed/${slug}`)).body, /data-replicated="Score"/);
  await close();
});

test('the viewer modules load together', async () => {
  // Catches a missing export, which type checking does not see in these files.
  const viewer = await import(new URL('../public/js/viewer/main.js', import.meta.url).href);
  assert.equal(typeof viewer.mount, 'function');
});

test('hand-edited node text replaces only that node', () => {
  const graph = 'Begin Object Class=/Script/A.K2Node_Knot Name="A"\n   NodePosX=1\nEnd Object\nBegin Object Class=/Script/A.K2Node_Knot Name="B"\nEnd Object\n';
  const edited = 'Begin Object Class=/Script/A.K2Node_Knot Name="A"\r\n   NodePosX=9\r\nEnd Object\r\n';
  assert.equal(replaceNode(graph, 'A', edited).content, graph.replace('NodePosX=1', 'NodePosX=9'));
  for (const bad of ['', 'hello', `${edited}junk`, edited + edited, edited.replace('Name="A"', 'Name="C"')]) {
    const result = replaceNode(graph, 'A', bad);
    assert.ok(result.error);
    assert.equal(result.content, graph);
  }
});

test('a checkbox writes the bool value of its own pin only', () => {
  const pin = (id: string, rest: string) => `   CustomProperties Pin (PinId=${id},PinName="Condition",PinType.PinCategory="bool",${rest})`;
  const graph = `Begin Object Class=/Script/A.K2Node_IfThenElse Name="B"\n${pin('A1', 'AutogeneratedDefaultValue="true",')}\n${pin('A2', 'DefaultValue="true",')}\nEnd Object\n`;
  const end = { node: 'B', pin: 'A1' };
  const ticked = setBool(graph, end, true);
  assert.equal(ticked, graph.replace('AutogeneratedDefaultValue="true",', 'DefaultValue="true",AutogeneratedDefaultValue="true",'));
  assert.equal(setBool(ticked, end, false), ticked.replace(',DefaultValue="true",Auto', ',DefaultValue="false",Auto'));
  assert.equal(setBool(graph, { node: 'B', pin: 'ZZ' }, false), graph);
});
