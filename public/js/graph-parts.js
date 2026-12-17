// The paste form, as one box per graph. They are joined back into the one "content" field the form sends,
// so without JavaScript the single box still works.
import { guessGraph, joinGraphs, KINDS, MAX_GRAPHS, splitGraphs } from './viewer/graphs.js';
import { mount } from './viewer/main.js';
import { parseNodes } from './viewer/parse.js';

const holder = document.getElementById('graph-parts');
const field = holder?.querySelector('textarea[name="content"]');
const form = field?.closest('form');

if (holder && field && form) {
  const LABELS = { graph: 'Event graph', function: 'Function', macro: 'Macro', widget: 'Widget designer', cpp: 'C++ file' };
  const DEFAULTS = { graph: 'EventGraph', function: 'NewFunction', macro: 'NewMacro', widget: 'Designer', cpp: 'MyClass.h' };
  const make = (tag, props = {}) => Object.assign(document.createElement(tag), props);
  const list = make('div', { className: 'graph-list' });
  const add = make('button', { type: 'button', className: 'btn ghost', textContent: 'Add function, macro, designer or C++' });
  const readers = new Map();

  // The hidden field carries the result, so it must not be "required" itself.
  field.required = false;
  field.closest('label').hidden = true;

  const parts = () => [...list.children].map((box) => readers.get(box)());
  const sync = () => {
    const filled = parts().filter((g) => g.text.trim());
    field.value = filled.length ? joinGraphs(filled) : '';
    for (const box of list.children) box.querySelector('.part-remove').hidden = list.children.length === 1;
    add.disabled = list.children.length >= MAX_GRAPHS;
  };

  /** A free name: NewFunction, NewFunction_2... */
  const free = (base, own) => {
    const taken = new Set([...list.children].filter((box) => box !== own).map((box) => readers.get(box)().name.toLowerCase()));
    let name = base;
    for (let i = 2; taken.has(name.toLowerCase()); i++) name = `${base}_${i}`;
    return name;
  };

  function part(graph) {
    const box = make('fieldset', { className: 'graph-part' });
    const kind = make('select', { ariaLabel: 'Kind of graph' });
    for (const value of KINDS) kind.append(make('option', { value, textContent: LABELS[value] }));
    kind.value = graph.kind;
    const name = make('input', { value: graph.name, maxLength: 80, ariaLabel: 'Graph name', placeholder: 'Name, as in Unreal' });
    const remove = make('button', { type: 'button', className: 'btn ghost small part-remove', textContent: 'Remove' });
    const text = make('textarea', { rows: 8, spellcheck: false, className: 'code', value: graph.text,
      ariaLabel: 'Graph text or code', placeholder: 'Add nodes on the graph, paste nodes copied in Unreal, or a .h or .cpp file' });
    const row = make('div', { className: 'row' });
    row.append(kind, name, remove);
    // Graphs are pasted onto a graph; the text is there for those who want it, and for designer and C++.
    const canvas = make('div', { className: 'part-graph' });
    const raw = make('details', { className: 'part-raw' });
    const summary = make('summary', { textContent: 'Raw text' });
    raw.append(summary, text);
    box.append(row, canvas, raw);
    let drawn;
    const drawable = () => kind.value !== 'widget' && kind.value !== 'cpp';
    const view = () => {
      canvas.hidden = !drawable();
      summary.hidden = !drawable();
      if (!drawable()) raw.open = true;
      canvas.classList.toggle('is-empty', !parseNodes(text.value).length);
      if (!drawable() || drawn === text.value) return;
      drawn = text.value;
      mount(drawn, canvas, { local: true, height: '360px', type: kind.value === 'graph' ? 'blueprint' : kind.value,
        onChange: (next) => {
          drawn = text.value = next;
          // Bubbles, so the page knows the form holds work.
          text.dispatchEvent(new Event('input', { bubbles: true }));
        } });
    };
    // Typed into the raw box: draw it once the author leaves the box.
    text.addEventListener('change', view);
    box.draw = view;
    // A name and kind the author has not chosen follow what is pasted.
    let chosen = graph.chosen;
    kind.addEventListener('change', () => { chosen = true; drawn = undefined; view(); sync(); });
    name.addEventListener('input', () => { chosen = true; sync(); });
    text.addEventListener('input', () => {
      if (!chosen && text.value.trim()) {
        const guess = guessGraph(text.value);
        kind.value = guess.kind;
        name.value = free(guess.name || DEFAULTS[guess.kind], box);
      }
      canvas.classList.toggle('is-empty', !parseNodes(text.value).length);
      // Designer text pasted onto a graph turns the box into a text one.
      if (!drawable()) view();
      sync();
    });
    remove.addEventListener('click', () => { box.remove(); readers.delete(box); sync(); });
    readers.set(box, () => ({ kind: kind.value, name: name.value.trim() || DEFAULTS[kind.value], text: text.value }));
    return box;
  }

  const saved = field.value.trim() ? splitGraphs(field.value) : [];
  for (const graph of saved) list.append(part({ ...graph, chosen: true }));
  if (!saved.length) list.append(part({ kind: 'graph', name: 'EventGraph', text: '', chosen: false }));
  add.addEventListener('click', () => {
    const box = part({ kind: 'function', name: free('NewFunction'), text: '', chosen: false });
    list.append(box);
    sync();
    box.draw();
    box.querySelector('.gv')?.focus();
  });
  form.addEventListener('submit', (event) => {
    sync();
    if (field.value) return;
    event.preventDefault();
    list.querySelector('.gv, textarea').focus();
  });
  const hint = make('p', { className: 'hint', textContent: 'Build a graph here with the + button, or bring your own. One blueprint holds all its graphs. In Unreal open each graph, select all, copy, click its box here and press Ctrl+V. C++ files go in their own boxes too.' });
  holder.append(list, add, hint);
  // Measured when drawn, so only once it is on the page.
  for (const box of list.children) box.draw();
  // A right-drag pans, so no browser menu over a graph.
  list.addEventListener('contextmenu', (event) => { if (event.target.closest('.gv')) event.preventDefault(); });
  sync();
}
