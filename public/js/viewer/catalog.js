// The nodes that can be added from the graph itself. Each is written as Unreal clipboard text, so it
// pastes into the editor, which fills in any pin left out here from the function or class it names.

/**
 * @typedef {object} NewNode
 * @property {string} id
 * @property {string} group
 * @property {string} label
 * @property {'name' | 'variable' | 'text' | 'parameter' | 'number' | 'colour'} [asks] what the author is asked for before it is added
 * @property {boolean} [event] only an event graph holds it
 * @property {boolean} [latent] not allowed in a function
 * @property {boolean} [material] a material graph node, which a Blueprint graph cannot hold
 * @property {(value: string, type: string) => string} build
 */

/** Graph kinds that take these nodes; materials and the like have their own. */
export const takesNodes = (/** @type {string} */ type) => ['material', 'blueprint', 'function', 'function-library', 'macro', 'macro-library', 'widget-blueprint', 'graph'].includes(type);

const guid = () => [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
const library = (/** @type {string} */ name) => `/Script/CoreUObject.Class'"/Script/Engine.${name}"'`;
const struct = (/** @type {string} */ name) => `/Script/CoreUObject.ScriptStruct'"/Script/CoreUObject.${name}"'`;

/** @typedef {{ category: string, sub?: string, object?: string }} Type */

export const VARIABLE_TYPES = /** @type {Record<string, Type & { title: string }>} */ ({
  bool: { title: 'Boolean', category: 'bool' },
  int: { title: 'Integer', category: 'int' },
  float: { title: 'Float', category: 'real', sub: 'double' },
  string: { title: 'String', category: 'string' },
  name: { title: 'Name', category: 'name' },
  text: { title: 'Text', category: 'text' },
  vector: { title: 'Vector', category: 'struct', object: struct('Vector') },
  rotator: { title: 'Rotator', category: 'struct', object: struct('Rotator') },
  actor: { title: 'Actor', category: 'object', object: library('Actor') },
});

const EXEC = { category: 'exec' };
const WILD = { category: 'wildcard' };
const BOOL = VARIABLE_TYPES.bool;
const INT = VARIABLE_TYPES.int;
const FLOAT = VARIABLE_TYPES.float;
const STRING = VARIABLE_TYPES.string;
const VECTOR = VARIABLE_TYPES.vector;
const ROTATOR = VARIABLE_TYPES.rotator;
const ACTOR = VARIABLE_TYPES.actor;

/** @typedef {Type & { name: string, out?: boolean, value?: string, label?: string, hidden?: boolean }} Spec */

const pin = (/** @type {Spec} */ p) => `   CustomProperties Pin (PinId=${guid()},PinName="${p.name}",`
  + `${p.label ? `PinFriendlyName="${p.label}",` : ''}${p.out ? 'Direction="EGPD_Output",' : ''}`
  + `PinType.PinCategory="${p.category}",PinType.PinSubCategory="${p.sub ?? ''}",`
  + `PinType.PinSubCategoryObject=${p.object ?? 'None'},PinType.ContainerType=None,`
  + `${p.value === undefined ? '' : `DefaultValue="${p.value}",`}${p.hidden ? 'bHidden=True,' : ''})`;

const node = (/** @type {string} */ cls, /** @type {string} */ name, /** @type {string[]} */ lines, /** @type {Spec[]} */ pins) => [
  `Begin Object Class=${cls} Name="${name}"`, ...lines.map((l) => `   ${l}`), `   NodeGuid=${guid()}`, ...pins.map(pin), 'End Object', '',
].join('\n');

const k2 = (/** @type {string} */ cls, /** @type {string[]} */ lines, /** @type {Spec[]} */ pins) =>
  node(`/Script/BlueprintGraph.${cls}`, `${cls}_0`, lines, pins);

const execIn = { ...EXEC, name: 'execute' };
const execOut = { ...EXEC, name: 'then', out: true };

/** A call to an engine function. A library's own target pin is hidden, as the editor hides it. */
function call(/** @type {string} */ owner, /** @type {string} */ fn, /** @type {Spec[]} */ pins, { pure = false, self = false } = {}) {
  const target = { category: 'object', object: library(owner), name: 'self', label: 'Target', hidden: !self };
  return k2('K2Node_CallFunction', [...(pure ? ['bDefaultsToPureFunc=True'] : []),
    `FunctionReference=(MemberParent=${library(owner)},MemberName="${fn}")`],
  [...(pure ? [] : [execIn, execOut]), target, ...pins]);
}

const event = (/** @type {string} */ member, /** @type {Spec[]} */ pins = []) => k2('K2Node_Event',
  [`EventReference=(MemberParent=${library('Actor')},MemberName="${member}")`, 'bOverrideFunction=True'],
  [{ ...execOut }, ...pins]);

/** An operator on two doubles; right-click it to change the type. */
function operator(/** @type {string} */ op, /** @type {Type} */ result) {
  return k2('K2Node_PromotableOperator', ['bDefaultsToPureFunc=True', `OperationName="${op}"`,
    `FunctionReference=(MemberParent=${library('KismetMathLibrary')},MemberName="${op}_DoubleDouble")`], [
    { ...FLOAT, name: 'A', value: '0.0' }, { ...FLOAT, name: 'B', value: '0.0' }, { ...result, name: 'ReturnValue', out: true },
  ]);
}

/** What the author typed, made safe to sit inside a quoted value. */
const quoted = (/** @type {string} */ text) => text.replace(/[\\"]/g, '\\$&').replace(/\r?\n/g, '\\r\\n').slice(0, 200);

function variable(/** @type {'Get' | 'Set'} */ way, /** @type {string} */ name, /** @type {string} */ type) {
  const of = VARIABLE_TYPES[type] ?? BOOL;
  // A name sits inside pin lines, where these would be read as more settings.
  const safe = name.replace(/[\\"(),=\r\n]/g, '').slice(0, 100) || 'NewVar';
  const lines = [`VariableReference=(MemberName="${safe}",bSelfContext=True)`];
  if (way === 'Get') return k2('K2Node_VariableGet', lines, [{ ...of, name: safe, out: true }]);
  return k2('K2Node_VariableSet', lines, [execIn, execOut, { ...of, name: safe }, { ...of, name: 'Output_Get', out: true }]);
}

/** A colour picked on screen (#rrggbb) as the linear values a material holds. */
function linear(/** @type {string} */ hex) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = (parseInt(hex.slice(i, i + 2), 16) || 0) / 255;
    return (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4).toFixed(6);
  });
  return `(R=${r},G=${g},B=${b},A=1.000000)`;
}

const number = (/** @type {string} */ text) => (Number.isFinite(Number(text)) ? Number(text) : 0).toFixed(6);

const output = { category: '', name: 'Output', out: true };
const input = (/** @type {string} */ name) => ({ category: 'required', name });

/** A material node wraps the expression it stands for. */
function expression(/** @type {string} */ cls, /** @type {string[]} */ properties, /** @type {Spec[]} */ pins) {
  const name = `MaterialExpression${cls}_0`;
  return node('/Script/UnrealEd.MaterialGraphNode', 'MaterialGraphNode_0', [
    `Begin Object Class=/Script/Engine.MaterialExpression${cls} Name="${name}"`, 'End Object',
    `Begin Object Name="${name}"`, ...properties.map((p) => `   ${p}`), 'End Object',
    `MaterialExpression=/Script/Engine.MaterialExpression${cls}'"${name}"'`,
  ], pins);
}

/** @type {NewNode[]} */
const MATERIAL = [
  { id: 'result', label: 'Material result', build: () => node('/Script/UnrealEd.MaterialGraphNode_Root', 'MaterialGraphNode_Root_0', [],
    ['Base Color', 'Metallic', 'Specular', 'Roughness', 'Emissive Color', 'Opacity', 'Normal'].map((name) => ({ category: 'materialinput', name }))) },
  { id: 'constant', label: 'Constant', asks: 'number', build: (value) => expression('Constant', [`R=${number(value)}`], [output]) },
  { id: 'colour', label: 'Constant colour', asks: 'colour',
    build: (value) => expression('Constant3Vector', [`Constant=${linear(value)}`], [output]) },
  { id: 'scalar', label: 'Scalar parameter', asks: 'parameter',
    build: (name) => expression('ScalarParameter', [`ParameterName="${quoted(name)}"`], [output]) },
  { id: 'vector', label: 'Vector parameter', asks: 'parameter',
    build: (name) => expression('VectorParameter', [`ParameterName="${quoted(name)}"`], [output]) },
  { id: 'texture', label: 'Texture Sample', build: () => expression('TextureSample', [], [input('UVs'),
    ...['RGB', 'R', 'G', 'B', 'A'].map((name) => ({ category: 'mask', name, out: true }))]) },
  { id: 'coordinate', label: 'Texture Coordinate', build: () => expression('TextureCoordinate', [], [output]) },
  { id: 'time', label: 'Time', build: () => expression('Time', [], [output]) },
  ...['Add', 'Subtract', 'Multiply', 'Divide'].map((op) => (
    { id: `material-${op.toLowerCase()}`, label: op, build: () => expression(op, [], [input('A'), input('B'), output]) })),
  { id: 'lerp', label: 'Lerp (Linear Interpolate)', build: () => expression('LinearInterpolate', [], [input('A'), input('B'), input('Alpha'), output]) },
  { id: 'power', label: 'Power', build: () => expression('Power', [], [input('Base'), input('Exp'), output]) },
  { id: 'one-minus', label: 'One Minus (1-x)', build: () => expression('OneMinus', [], [input('Input'), output]) },
].map((entry) => /** @type {NewNode} */ ({ ...entry, group: 'Material', material: true }));

/** @type {NewNode[]} */
export const NODES = [
  { id: 'begin', group: 'Events', label: 'Event BeginPlay', event: true, build: () => event('ReceiveBeginPlay') },
  { id: 'tick', group: 'Events', label: 'Event Tick', event: true,
    build: () => event('ReceiveTick', [{ ...FLOAT, name: 'DeltaSeconds', out: true }]) },
  { id: 'custom', group: 'Events', label: 'Custom Event', event: true, asks: 'name',
    build: (name) => k2('K2Node_CustomEvent', [`CustomFunctionName="${quoted(name)}"`], [execOut]) },

  { id: 'branch', group: 'Flow', label: 'Branch', build: () => k2('K2Node_IfThenElse', [], [execIn,
    { ...BOOL, name: 'Condition', value: 'true' }, { ...execOut, label: 'true' }, { ...EXEC, name: 'else', label: 'false', out: true }]) },
  { id: 'sequence', group: 'Flow', label: 'Sequence', build: () => k2('K2Node_ExecutionSequence', [],
    [execIn, { ...EXEC, name: 'then_0', out: true }, { ...EXEC, name: 'then_1', out: true }]) },
  { id: 'delay', group: 'Flow', label: 'Delay', latent: true, build: () => call('KismetSystemLibrary', 'Delay',
    [{ ...FLOAT, sub: 'float', name: 'Duration', value: '0.2' }]) },
  { id: 'reroute', group: 'Flow', label: 'Reroute', build: () => k2('K2Node_Knot', [],
    [{ ...WILD, name: 'InputPin' }, { ...WILD, name: 'OutputPin', out: true }]) },

  { id: 'print', group: 'Utility', label: 'Print String', build: () => call('KismetSystemLibrary', 'PrintString',
    [{ ...STRING, name: 'InString', value: 'Hello' }]) },
  { id: 'valid', group: 'Utility', label: 'Is Valid', build: () => call('KismetSystemLibrary', 'IsValid',
    [{ ...VARIABLE_TYPES.actor, object: library('Object'), name: 'Object' }, { ...BOOL, name: 'ReturnValue', out: true }], { pure: true }) },
  { id: 'location', group: 'Actor', label: 'Get Actor Location', build: () => call('Actor', 'K2_GetActorLocation',
    [{ ...VECTOR, name: 'ReturnValue', out: true }], { pure: true, self: true }) },
  { id: 'move', group: 'Actor', label: 'Set Actor Location', build: () => call('Actor', 'K2_SetActorLocation',
    [{ ...VECTOR, name: 'NewLocation' }, { ...BOOL, name: 'ReturnValue', out: true }], { self: true }) },
  { id: 'rotation', group: 'Actor', label: 'Get Actor Rotation', build: () => call('Actor', 'K2_GetActorRotation',
    [{ ...ROTATOR, name: 'ReturnValue', out: true }], { pure: true, self: true }) },
  { id: 'destroy', group: 'Actor', label: 'Destroy Actor', build: () => call('Actor', 'K2_DestroyActor', [], { self: true }) },
  { id: 'player', group: 'Game', label: 'Get Player Character', build: () => call('GameplayStatics', 'GetPlayerCharacter',
    [{ ...INT, name: 'PlayerIndex', value: '0' }, { ...ACTOR, object: library('Character'), name: 'ReturnValue', out: true }], { pure: true }) },
  { id: 'controller', group: 'Game', label: 'Get Player Controller', build: () => call('GameplayStatics', 'GetPlayerController',
    [{ ...INT, name: 'PlayerIndex', value: '0' }, { ...ACTOR, object: library('PlayerController'), name: 'ReturnValue', out: true }], { pure: true }) },

  ...[['Add', '+'], ['Subtract', '-'], ['Multiply', '*'], ['Divide', '/']].map(([op, sign]) => (
    { id: op.toLowerCase(), group: 'Math', label: `${op} ( ${sign} )`, build: () => operator(op, FLOAT) })),
  ...[['Greater', '>'], ['Less', '<'], ['EqualEqual', '==']].map(([op, sign]) => (
    { id: op.toLowerCase(), group: 'Math', label: `${op === 'EqualEqual' ? 'Equal' : op} ( ${sign} )`, build: () => operator(op, BOOL) })),

  { id: 'get', group: 'Variables', label: 'Get variable', asks: 'variable', build: (name, type) => variable('Get', name, type) },
  { id: 'set', group: 'Variables', label: 'Set variable', asks: 'variable', build: (name, type) => variable('Set', name, type) },

  { id: 'comment', group: 'Other', label: 'Comment', asks: 'text', build: (text) => node('/Script/UnrealEd.EdGraphNode_Comment',
    'EdGraphNode_Comment_0', ['NodeWidth=400', 'NodeHeight=200', `NodeComment="${quoted(text)}"`], []) },
  ...MATERIAL,
];

/** The nodes a kind of graph can take that match what was typed. What it already holds decides too. */
export function findNodes(/** @type {string} */ type, /** @type {string} */ query, content = '') {
  // Only an event graph with nothing in it yet may turn out to be either.
  const material = type === 'material' || content.includes('MaterialGraphNode');
  const either = !material && ['blueprint', 'graph'].includes(type) && !content.includes('/Script/BlueprintGraph.');
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return NODES.filter((n) => (n.id === 'comment' || (n.material ? material || either : !material)) && !(n.event && ['function', 'function-library', 'macro', 'macro-library'].includes(type))
    && !(n.latent && type.startsWith('function'))
    && words.every((w) => `${n.group} ${n.label}`.toLowerCase().includes(w)));
}
