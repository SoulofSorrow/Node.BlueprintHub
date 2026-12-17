import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addWidget, layout, movable, moveWidget, pasteWidgets, readWidgets, removeWidget } from '../public/js/viewer/layout.js';

const slot = (name: string, content: string, ...props: string[]) => [`   Begin Object Name="${name}"`, ...props.map((p) => `      ${p}`),
  `      Content="/Script/UMG.SizeBox'${content}'"`, '   End Object'].join('\n');
const sizeBox = (name: string) => `Begin Object Class=/Script/UMG.SizeBox Name="${name}"
   WidthOverride=130.000000
   HeightOverride=130.000000
   bOverride_WidthOverride=True
   bOverride_HeightOverride=True
End Object`;
const overlay = `Begin Object Class=/Script/UMG.Overlay Name="Root"
${slot('OverlaySlot_0', 'Right', 'Padding=(Right=50.000000,Bottom=400.000000)', 'HorizontalAlignment=HAlign_Right', 'VerticalAlignment=VAlign_Bottom')}
${slot('OverlaySlot_1', 'Left', 'VerticalAlignment=VAlign_Bottom')}
End Object
${sizeBox('Right')}
${sizeBox('Left')}
`;
const placed = (text: string) => Object.fromEntries(layout(readWidgets(text)).map((b) => [b.item.name, [b.x, b.y, b.width, b.height]]));

test('overlay children sit by their alignment and padding', () => {
  const at = placed(overlay);
  assert.deepEqual(at.Root, [0, 0, 1920, 1080]);
  assert.deepEqual(at.Right, [1740, 550, 130, 130]);
  assert.deepEqual(at.Left, [0, 950, 130, 130]);
});

test('moving a widget changes only its slot padding', () => {
  const moved = moveWidget(overlay, 'Right', -10, 20);
  assert.deepEqual(placed(moved).Right, [1730, 570, 130, 130]);
  assert.match(moved, /Padding=\(Right=60\.000000,Bottom=380\.000000\)/);
  // A slot without padding gets one.
  const added = moveWidget(overlay, 'Left', 40, -40);
  assert.deepEqual(placed(added).Left, [40, 910, 130, 130]);
  assert.equal(added.split('\n').length, overlay.split('\n').length + 1);
});

test('canvas slots move by their offsets', () => {
  const canvas = `Begin Object Class=/Script/UMG.CanvasPanel Name="Canvas"
${slot('CanvasPanelSlot_0', 'Box', 'LayoutData=(Offsets=(Left=100.000000,Top=50.000000,Right=200.000000,Bottom=80.000000))')}
End Object
${sizeBox('Box')}
`;
  assert.deepEqual(placed(canvas).Box, [100, 50, 200, 80]);
  assert.deepEqual(placed(moveWidget(canvas, 'Box', 5, 5)).Box, [105, 55, 200, 80]);
});

test('a widget inside a box moves with the box, and loops are refused', () => {
  const [root] = readWidgets(overlay);
  assert.equal(movable(root), null);
  assert.equal(movable(root.children[0])?.name, 'Right');
  const loop = `Begin Object Class=/Script/UMG.Overlay Name="A"
${slot('S', 'B')}
End Object
Begin Object Class=/Script/UMG.Overlay Name="B"
${slot('S', 'A')}
End Object
`;
  assert.ok(layout(readWidgets(loop)).length <= 2);
});

test('widgets are added to a new canvas and taken out again', () => {
  const one = addWidget('', 'Button');
  const two = addWidget(one.content, 'TextBlock');
  assert.deepEqual([one.name, two.name], ['Button_0', 'TextBlock_0']);
  const [root] = readWidgets(two.content);
  assert.deepEqual(root.children.map((c) => c.name), ['Button_0', 'TextBlock_0']);
  assert.deepEqual(placed(two.content).Button_0, [80, 80, 200, 70]);
  const left = removeWidget(two.content, 'Button_0');
  assert.deepEqual(readWidgets(left)[0].children.map((c) => c.name), ['TextBlock_0']);
  assert.match(left, /Slots\(0\)="\/Script\/UMG\.CanvasPanelSlot'CanvasPanelSlot_1'"/);
  assert.doesNotMatch(left, /Button_0|Slots\(1\)/);
});

test('pasted widgets join the canvas under free names', () => {
  const first = addWidget('', 'Button').content;
  assert.equal(pasteWidgets('', first).content, first);
  const copied = `Begin Object Class=/Script/UMG.Button Name="Button_0"
End Object
Begin Object Class=/Script/UMGEditor.WidgetSlotPair Name="WidgetSlotPair_0"
   WidgetName="Button_0"
End Object
`;
  const both = pasteWidgets(first, copied);
  assert.equal(both.error, '');
  assert.deepEqual(readWidgets(both.content)[0].children.map((c) => c.name), ['Button_0', 'Button_1']);
  assert.match(both.content, /WidgetName="Button_1"/);
  assert.match(pasteWidgets(first, 'hello').error, /not copied/);
});
