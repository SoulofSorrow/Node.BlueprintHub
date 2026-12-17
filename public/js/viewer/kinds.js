// How each node class looks: title, subtitle, header colour and shape.
import { shortName } from './parse.js';

/** @typedef {import('./parse.js').GraphNode} GraphNode */
/**
 * @typedef {object} Look
 * @property {'node' | 'comment' | 'knot' | 'variable'} shape
 * @property {string} title
 * @property {string} [subtitle]
 * @property {'function' | 'pure' | 'event' | 'flow' | 'other'} [tone]
 * @property {string} [icon]
 */

/** `GetServerWorldTimeSeconds` to `Get Server World Time Seconds`. */
export const words = (/** @type {string} */ name) => name
  .replace(/^K2_/, '')
  .replace(/_C$/, '')
  .replace(/_/g, ' ')
  .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
  .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
  .trim();

export const property = (/** @type {GraphNode} */ node, /** @type {string} */ key) => {
  const line = node.lines.find((l) => l.startsWith(`${key}=`));
  return line ? line.slice(key.length + 1).replace(/^"|"$/g, '') : '';
};

const member = (/** @type {GraphNode} */ node, /** @type {string} */ key) =>
  /MemberName="([^"]+)"/.exec(property(node, key))?.[1] ?? '';

/** @returns {Look} */
export function look(/** @type {GraphNode} */ node) {
  if (node.cls === 'EdGraphNode_Comment') {
    return { shape: 'comment', title: property(node, 'NodeComment').replace(/\\r|\\n/g, '\n').replace(/\\(["'])/g, '$1') };
  }
  if (node.cls === 'K2Node_Knot') return { shape: 'knot', title: '' };
  if (node.cls === 'K2Node_VariableGet') return { shape: 'variable', title: '' };
  if (node.cls === 'K2Node_VariableSet') return { shape: 'node', title: 'SET', tone: 'other' };
  if (node.cls === 'K2Node_IfThenElse') return { shape: 'node', title: 'Branch', tone: 'flow', icon: '⑂' };
  if (node.cls === 'K2Node_Event' || node.cls === 'K2Node_CustomEvent') {
    const custom = property(node, 'CustomFunctionName');
    const name = custom || member(node, 'EventReference').replace(/^Receive/, '');
    return { shape: 'node', title: custom ? words(name) : `Event ${words(name)}`, subtitle: custom ? 'Custom Event' : '', tone: 'event', icon: '◆' };
  }
  if (node.cls === 'K2Node_DynamicCast') {
    const type = words(shortName(property(node, 'TargetType')));
    return { shape: 'node', title: `Cast To ${type}`, tone: 'other', icon: '⇥' };
  }
  if (node.cls === 'K2Node_PromotableOperator') {
    return { shape: 'node', title: words(property(node, 'OperationName')), tone: 'pure', icon: 'ƒ' };
  }
  if (node.cls === 'K2Node_CallFunction' || node.cls === 'K2Node_CommutativeAssociativeBinaryOperator') {
    const parent = /MemberParent=("?)(.*?)\1,MemberName=/.exec(property(node, 'FunctionReference'))?.[2] ?? '';
    // The editor names the target only when the node shows a Target pin: library calls hide theirs.
    const target = node.pins.some((p) => p.name === 'self' && !p.hidden) ? words(shortName(parent)) : '';
    const pure = property(node, 'bDefaultsToPureFunc') === 'True' || property(node, 'bIsPureFunc') === 'True';
    return {
      shape: 'node', title: words(member(node, 'FunctionReference')),
      subtitle: target ? `Target is ${target}` : '', tone: pure ? 'pure' : 'function', icon: 'ƒ',
    };
  }
  return { shape: 'node', title: words(node.cls.replace(/^(K2Node|MaterialGraphNode|AnimGraphNode)_/, '')), tone: 'other' };
}

const COLOURS = /** @type {Record<string, string>} */ ({
  exec: '#ffffff', bool: '#950000', byte: '#00695f', enum: '#00695f', int: '#1fe0ae', int64: '#ace3ac',
  real: '#36d000', float: '#36d000', double: '#36d000', string: '#f800d2', name: '#c47dff', text: '#e47aa4',
  object: '#00a6f0', class: '#5a00bc', softobject: '#8cffff', softclass: '#ff8cff', interface: '#f1ffaa',
  struct: '#005ac8', delegate: '#ff3838', wildcard: '#8a8a8a',
});

export const pinColour = (/** @type {import('./parse.js').Pin} */ pin) =>
  ({ Vector: '#ffc800', Rotator: '#9cb0fa', Transform: '#ff7200' })[pin.subObject] ?? COLOURS[pin.category] ?? '#8a8a8a';
