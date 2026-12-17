// The Designer tab of a Widget Blueprint: the hierarchy in the text Unreal copies from it. No drawing of the layout.

/** @typedef {{ name: string, cls: string, children: Widget[] }} Widget */

/** `.../Script/UMG.Button'Button_0'` or `"Button_0"` to `Button_0`. */
const objectName = (/** @type {string} */ value) => /([^'".:/]+)['"]*\s*$/.exec(value.slice(0, 500))?.[1] ?? '';

/**
 * Widgets are the top level blocks. A panel's slots, nested inside its block, name its children in `Content=`.
 * @returns {Widget[]} the widgets no other widget holds
 */
export function widgetTree(/** @type {string} */ text) {
  /** @type {Map<string, Widget>} */
  const all = new Map();
  /** @type {[string, string][]} */
  const holds = [];
  let depth = 0;
  let parent = '';
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (line.startsWith('Begin Object')) {
      if (depth++ > 0) continue;
      const cls = /\bClass=([^\s]+)/.exec(line)?.[1] ?? '';
      parent = /\bName="([^"]*)"/.exec(line)?.[1] ?? '';
      // The clipboard also carries a helper object for each copied root's slot; it is not a widget.
      if (!parent || !cls || /WidgetSlotPair|Slot$/.test(cls)) parent = '';
      else all.set(parent, { name: parent, cls: cls.replace(/['"]+$/, '').split('.').pop()?.replace(/_C$/, '') ?? '', children: [] });
    } else if (line === 'End Object') {
      if (depth > 0) depth--;
    } else if (depth > 1 && parent && line.startsWith('Content=')) {
      holds.push([parent, objectName(line.slice(8))]);
    }
  }
  const held = new Set();
  for (const [from, to] of holds) {
    const child = all.get(to);
    // Held once only, so a crafted paste cannot hang the page with a loop.
    if (!child || held.has(to) || to === from) continue;
    held.add(to);
    all.get(from)?.children.push(child);
  }
  return [...all.values()].filter((w) => !held.has(w.name));
}
