// Unreal clipboard text to nodes and pins. Used by the browser viewer and by the server.

/**
 * @typedef {object} Pin
 * @property {string} name
 * @property {boolean} output
 * @property {string} category
 * @property {string[]} links names of the nodes this pin is wired to
 * @property {string} id
 * @property {string[]} linkIds pin ids, in the same order as `links`
 * @property {string} label friendly name, or empty
 * @property {string} sub PinSubCategory
 * @property {string} subObject short name of PinSubCategoryObject, or empty
 * @property {string} container Array, Set, Map or empty
 * @property {string} value DefaultValue
 * @property {boolean} hidden
 * @property {string} tip PinToolTip as the editor wrote it, or empty
 */

/**
 * @typedef {object} GraphNode
 * @property {string} name
 * @property {string} cls
 * @property {string} id
 * @property {number} x
 * @property {number} y
 * @property {string[]} lines every line of the block, trimmed, nested objects included
 * @property {Pin[]} pins
 */

/** The value of `key="..."` or `key=word` on a line. */
const field = (/** @type {string} */ line, /** @type {string} */ key) => {
  const found = new RegExp(`[(, ]${key}=(?:"((?:\\\\.|[^"\\\\])*)"|([^,)]*))`).exec(line);
  return found?.[1] ?? found?.[2] ?? '';
};

/** `/Script/CoreUObject.Class'/Script/Engine.GameStateBase'` to `GameStateBase`. */
export const shortName = (/** @type {string} */ path) => {
  const clean = path.replace(/["']+$/, '');
  return clean === 'None' ? '' : clean.slice(clean.lastIndexOf('.') + 1);
};

/** @returns {Pin} */
function readPin(/** @type {string} */ line) {
  const links = [...(/LinkedTo=\(([^)]*)\)/.exec(line)?.[1] ?? '').matchAll(/(?:^|,)([^\s,]+) ([0-9A-Fa-f]+)/g)];
  const friendly = /PinFriendlyName=(?:NSLOCTEXT\((?:"(?:\\.|[^"\\])*",\s*){2})?"((?:\\.|[^"\\])*)"/.exec(line)?.[1];
  const container = field(line, 'PinType\\.ContainerType');
  return {
    name: field(line, 'PinName'),
    output: line.includes('Direction="EGPD_Output"'),
    category: field(line, 'PinType\\.PinCategory'),
    links: links.map((m) => m[1]),
    id: field(line, 'PinId'),
    linkIds: links.map((m) => m[2]),
    label: friendly ?? '',
    sub: field(line, 'PinType\\.PinSubCategory'),
    subObject: shortName(field(line, 'PinType\\.PinSubCategoryObject')),
    container: container === 'None' ? '' : container,
    value: field(line, 'DefaultValue'),
    hidden: line.includes('bHidden=True'),
    tip: field(line, 'PinToolTip'),
  };
}

/** @returns {GraphNode[]} */
export function parseNodes(/** @type {string} */ content) {
  /** @type {GraphNode[]} */
  const nodes = [];
  let depth = 0;
  /** @type {GraphNode | undefined} */
  let node;
  for (const raw of content.split('\n')) {
    const line = raw.trim();
    if (line.startsWith('Begin Object')) {
      if (depth++ === 0) {
        const name = /\bName="([^"]*)"/.exec(line)?.[1] ?? `node_${nodes.length}`;
        node = { name, cls: /\bClass=([^\s]+)/.exec(line)?.[1]?.split('.').pop() ?? '', id: name, x: 0, y: 0, lines: [], pins: [] };
        nodes.push(node);
        continue;
      }
    } else if (line === 'End Object') {
      if (depth > 0 && --depth === 0) node = undefined;
      if (depth === 0) continue;
    }
    if (!node || !line) continue;
    node.lines.push(line);
    if (depth !== 1) continue;
    if (line.startsWith('NodePosX=')) node.x = Number(line.slice(9)) || 0;
    else if (line.startsWith('NodePosY=')) node.y = Number(line.slice(9)) || 0;
    else if (line.startsWith('NodeGuid=')) node.id = line.slice(9);
    else if (line.startsWith('CustomProperties Pin')) node.pins.push(readPin(line));
  }
  return nodes;
}
