/** Reads Unreal clipboard text into nodes. Used by the summary, the version diff and the thumbnail. */
import { parseNodes } from '../../public/js/viewer/parse.js';

export { parseNodes };

/** Content paths outside /Script and /Engine: the project's own and plugin assets. */
export function assetRefs(content: string) {
  const found = content.matchAll(/(?<=["'(=])\/(?!Script\/|Engine\/|Temp\/)[A-Za-z0-9_]+(?:\/[A-Za-z0-9_-]+)+(?=[."'])/g);
  return [...new Set([...found].map((m) => m[0]))].sort().slice(0, 200);
}

const BASE_MODULES = new Set(['CoreUObject', 'Engine', 'BlueprintGraph', 'UnrealEd']);
const count = (map: Map<string, number>, key: string) => map.set(key, (map.get(key) ?? 0) + 1);

export function summarize(content: string) {
  const variables = new Map<string, { type: string; get: number; set: number }>();
  const functions = new Map<string, number>();
  const events = new Set<string>();
  for (const node of parseNodes(content)) {
    const body = node.lines.join('\n');
    const variable = /^VariableReference=\(.*?MemberName="([^"]+)"/m.exec(body)?.[1];
    if (variable && /K2Node_Variable(Get|Set)/.test(node.cls)) {
      const entry = variables.get(variable) ?? { type: '', get: 0, set: 0 };
      entry[node.cls.includes('VariableSet') ? 'set' : 'get']++;
      entry.type ||= node.pins.find((p) => p.name === variable)?.category ?? '';
      variables.set(variable, entry);
    }
    // Cut short: a reference is a few hundred characters, and a crafted one must not stall the regex below.
    const call = /^FunctionReference=\((.*)\)$/m.exec(body)?.[1].slice(0, 1000);
    if (call) {
      const member = /MemberName="([^"]+)"/.exec(call)?.[1];
      const parent = /MemberParent=[^,]*?\.([A-Za-z0-9_]+)['"]+(?:,|$)/.exec(call)?.[1];
      if (member) count(functions, parent ? `${parent}.${member}` : member);
    }
    const event = node.cls === 'K2Node_CustomEvent'
      ? /^CustomFunctionName="([^"]+)"/m.exec(body)?.[1]
      : node.cls === 'K2Node_Event' ? /^EventReference=\(.*?MemberName="([^"]+)"/m.exec(body)?.[1] : undefined;
    if (event) events.add(event);
  }
  const modules = new Set([...content.matchAll(/\/Script\/([A-Za-z0-9_]+)\./g)].map((m) => m[1]).filter((m) => !BASE_MODULES.has(m)));
  return {
    variables: [...variables].map(([name, v]) => ({ name, ...v })).sort((a, b) => a.name.localeCompare(b.name)),
    functions: [...functions].map(([name, uses]) => ({ name, uses })).sort((a, b) => a.name.localeCompare(b.name)),
    events: [...events].sort(),
    assets: assetRefs(content),
    modules: [...modules].sort(),
  };
}

// Text features that only newer editors write. Deliberately short: a wrong "too old" warning is worse than none.
const SINCE: [string, RegExp][] = [
  ['5.2', /PCGEditorGraphNode/],
  ['5.1', /^[ \t]*Begin Object [^\n]{0,400}?\bExportPath=/m],
  ['5.0', /PinType\.PinCategory="real"|K2Node_PromotableOperator|\/Script\/MetasoundEditor/],
  ['4.26', /K2Node_EnhancedInputAction/],
];
const number = (version: string) => { const [major, minor] = version.split('.').map(Number); return major * 1000 + minor; };

/** The oldest engine that can take this paste: the author's version, or newer if the text shows it. */
export function neededEngine(content: string, declared: string) {
  const detected = SINCE.find(([, re]) => re.test(content))?.[0];
  return detected && number(detected) > number(declared) ? detected : declared;
}

export interface NodeChange { name: string; status: 'added' | 'removed' | 'changed' | 'moved'; removed: string[]; added: string[]; }

/** Compares two versions node by node, matched by NodeGuid. */
export function diffGraphs(before: string, after: string): NodeChange[] {
  const old = new Map(parseNodes(before).map((n) => [n.id, n]));
  const changes: NodeChange[] = [];
  const position = /^NodePos[XY]=/;
  for (const node of parseNodes(after)) {
    const was = old.get(node.id);
    old.delete(node.id);
    if (!was) { changes.push({ name: node.name, status: 'added', removed: [], added: node.lines }); continue; }
    const beforeLines = new Set(was.lines);
    const afterLines = new Set(node.lines);
    const removed = was.lines.filter((l) => !afterLines.has(l));
    const added = node.lines.filter((l) => !beforeLines.has(l));
    if (!removed.length && !added.length && was.x === node.x && was.y === node.y) continue;
    const moved = [...removed, ...added].every((l) => position.test(l));
    changes.push({ name: node.name, status: moved ? 'moved' : 'changed', removed, added });
  }
  for (const node of old.values()) changes.push({ name: node.name, status: 'removed', removed: node.lines, added: [] });
  return changes;
}
