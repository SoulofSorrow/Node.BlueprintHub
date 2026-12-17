import assert from 'node:assert/strict';
import { test } from 'node:test';
import { detectType } from '../src/functions/detect.ts';
import { diffGraphs } from '../src/functions/graph.ts';
import { graphProblem, guessGraph, joinGraphs, splitGraphs } from '../public/js/viewer/graphs.js';
import { colourLines, declarationLine } from '../public/js/viewer/cpp.js';
import { widgetTree } from '../public/js/viewer/widgets.js';
import { eventNode, localCall, look } from '../public/js/viewer/kinds.js';
import { parseNodes } from '../public/js/viewer/parse.js';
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

test('a call to your own event leads to its node', () => {
  const [call, event, other] = parseNodes(`Begin Object Class=/Script/BlueprintGraph.K2Node_CallFunction Name="C"
   FunctionReference=(MemberName="OpenMenu",bSelfContext=True)
End Object
Begin Object Class=/Script/BlueprintGraph.K2Node_CustomEvent Name="E"
   CustomFunctionName="OpenMenu"
End Object
Begin Object Class=/Script/BlueprintGraph.K2Node_CallFunction Name="O"
   FunctionReference=(MemberParent="/Script/Engine.Actor",MemberName="OpenMenu")
End Object`);
  assert.deepEqual(localCall(call), { name: 'OpenMenu', kind: 'function' });
  assert.equal(eventNode([call, event], 'OpenMenu'), event);
  assert.equal(localCall(other), undefined);
});

const header = `#include "CoreMinimal.h"
UCLASS()
class GAME_API UMainMenu : public UUserWidget
{
	// void Commented();
	UPROPERTY(EditAnywhere) float Volume = 1.f;
	UFUNCTION(BlueprintCallable)
	void ApplySettings();
};`;

test('a C++ file is part of the blueprint', () => {
  const content = joinGraphs([{ kind: 'graph', name: 'EventGraph', text: graph }, { kind: 'cpp', name: 'MainMenu.h', text: header }]);
  assert.equal(graphProblem(content), '');
  assert.deepEqual(guessGraph(header), { kind: 'cpp', name: 'MainMenu.h' });
  assert.equal(detectType(`${content}\n// AnimGraphNode_ K2Node_FunctionEntry`), 'blueprint');
  assert.deepEqual(diffGraphs(content, content.replace('1.f', '2.f')).map((c) => [c.graph, c.name, c.status]), [['C++', 'MainMenu.h', 'changed']]);
});

test('declarations are found, comments and calls are not', () => {
  assert.equal(declarationLine(header, 'ApplySettings', 'function'), 7);
  assert.equal(declarationLine(header, 'Volume', 'variable'), 5);
  assert.equal(declarationLine(header, 'Commented', 'function'), -1);
  assert.equal(declarationLine('  Menu->ApplySettings();', 'ApplySettings', 'function'), -1);
  assert.equal(declarationLine('void UMainMenu::ApplySettings()', 'ApplySettings', 'function'), 0);
  assert.deepEqual(colourLines('/* a\nb */ int x;')[1][0], ['b */', 'comment']);
});

test('a call to your own event names its class from the Target pin', () => {
  const [node] = parseNodes(`Begin Object Class=/Script/BlueprintGraph.K2Node_CallFunction Name="C"
   FunctionReference=(MemberName="CountDeath",bSelfContext=True)
   CustomProperties Pin (PinId=01,PinName="self",PinType.PinCategory="object",PinType.PinSubCategoryObject="/Script/Engine.BlueprintGeneratedClass'/Game/BP_ShooterCharacter.BP_ShooterCharacter_C'")
End Object`);
  assert.equal(look(node).subtitle, 'Target is BP Shooter Character');
});

test('a real copy names the Blueprint only in its export path', () => {
  const [node] = parseNodes(`Begin Object Class=/Script/BlueprintGraph.K2Node_CallFunction Name="C" ExportPath="/Script/BlueprintGraph.K2Node_CallFunction'/Game/BP/BP_ShooterCharacter.BP_ShooterCharacter:EventGraph.C'"
   FunctionReference=(MemberName="CountDeath",bSelfContext=True)
   CustomProperties Pin (PinId=01,PinName="self",PinType.PinCategory="object",PinType.PinSubCategory="self",PinType.PinSubCategoryObject=None)
End Object`);
  assert.equal(look(node).subtitle, 'Target is BP Shooter Character');
});

test('parent calls and dispatchers read as in the editor', () => {
  const [parent, bind] = parseNodes(`Begin Object Class=/Script/BlueprintGraph.K2Node_CallParentFunction Name="P"
   FunctionReference=(MemberName="ReceiveBeginPlay",bSelfContext=True)
End Object
Begin Object Class=/Script/BlueprintGraph.K2Node_AddDelegate Name="B"
   DelegateReference=(MemberName="OnDeath",bSelfContext=True)
   CustomProperties Pin (PinId=01,PinName="self",PinType.PinCategory="object",PinType.PinSubCategoryObject="/Script/Engine.BlueprintGeneratedClass'/Game/BP_X.BP_X_C'")
End Object`);
  assert.equal(look(parent).title, 'Parent: Receive Begin Play');
  assert.deepEqual([look(bind).title, look(bind).subtitle], ['Bind Event to On Death', 'Target is BP X']);
});
