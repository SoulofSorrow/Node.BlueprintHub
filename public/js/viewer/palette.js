// The "Add node" window: a search box over the catalog, and a few questions for nodes that need a name.
import { findNodes, VARIABLE_TYPES } from './catalog.js';
import { button, el } from './ui.js';

const ASKS = { name: ['Event name', 'NewEvent'], variable: ['Variable name', 'NewVar'], text: ['Comment text', 'Comment'], parameter: ['Parameter name', 'Param'],
  number: ['Value', '1.0'], colour: ['Colour', '#ff8800'] };

/**
 * @param {string} type the kind of graph
 * @param {(text: string) => void} add takes the new node as clipboard text
 * @param {() => string} content the graph as it stands
 */
export function palette(type, add, content) {
  const dialog = /** @type {HTMLDialogElement} */ (el('gv-raw gv-palette', '', 'dialog'));
  const search = /** @type {HTMLInputElement} */ (el('', '', 'input'));
  search.type = 'search';
  search.placeholder = 'Search nodes';
  search.setAttribute('aria-label', 'Search nodes');
  const list = el('gv-palette-list');

  // Asked only for variables, events and comments.
  const form = el('gv-palette-form');
  const label = el('', '', 'label');
  const caption = el('', '', 'span');
  const value = /** @type {HTMLInputElement} */ (el('', '', 'input'));
  value.maxLength = 200;
  label.append(caption, value);
  const kind = /** @type {HTMLSelectElement} */ (el('', '', 'select'));
  kind.setAttribute('aria-label', 'Variable type');
  for (const [key, of] of Object.entries(VARIABLE_TYPES)) {
    const option = /** @type {HTMLOptionElement} */ (el('', of.title, 'option'));
    option.value = key;
    kind.append(option);
  }
  const ok = button('btn', 'Add');
  form.append(label, kind, ok);
  const cancel = button('btn ghost', 'Cancel');
  dialog.append(el('', 'Add node', 'strong'), search, list, form, cancel);

  /** @type {import('./catalog.js').NewNode | undefined} */
  let asked;
  const finish = (/** @type {import('./catalog.js').NewNode} */ entry, text = '') => {
    dialog.close();
    add(entry.build(text, kind.value));
  };
  const pick = (/** @type {import('./catalog.js').NewNode} */ entry) => {
    if (!entry.asks) return finish(entry);
    asked = entry;
    const [ask, start] = ASKS[entry.asks];
    caption.textContent = ask;
    value.type = entry.asks === 'colour' ? 'color' : 'text';
    value.value = start;
    kind.hidden = entry.asks !== 'variable';
    list.hidden = search.hidden = true;
    form.hidden = false;
    value.focus();
    if (value.type === 'text') value.select();
  };
  const submit = () => {
    const text = value.value.trim();
    if (asked && text) finish(asked, text);
  };
  const fill = () => {
    list.replaceChildren();
    let group = '';
    for (const entry of findNodes(type, search.value, content())) {
      if (entry.group !== group) list.append(el('gv-menu-title', (group = entry.group)));
      const item = button('gv-menu-item', entry.label);
      item.addEventListener('click', () => pick(entry));
      list.append(item);
    }
    if (!group) list.append(el('gv-palette-none', 'No node by that name. Copy it in Unreal and paste it instead.'));
  };

  ok.addEventListener('click', submit);
  cancel.addEventListener('click', () => dialog.close());
  search.addEventListener('input', fill);
  // Keys typed here are not the graph's.
  dialog.addEventListener('keydown', (event) => {
    event.stopPropagation();
    if (event.key !== 'Enter' || !(event.target instanceof HTMLInputElement)) return;
    // The window may sit inside the page's form, which Enter would otherwise send.
    event.preventDefault();
    if (event.target === value) submit();
    else list.querySelector('button')?.click();
  });
  // Nor are its fields the page form's.
  for (const name of ['input', 'change', 'paste']) dialog.addEventListener(name, (event) => event.stopPropagation());

  return {
    dialog,
    open() {
      search.value = '';
      list.hidden = search.hidden = false;
      form.hidden = true;
      fill();
      dialog.showModal();
      search.focus();
    },
  };
}
