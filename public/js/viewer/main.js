// Draws a graph: nodes as HTML, wires as SVG, on one layer that pans and zooms.
// Paste text is untrusted: it only ever reaches the page through textContent.
import { parseNodes } from './parse.js';
import { look, pinColour, pinTip, property, replication, unescape, usesReplicated, words } from './kinds.js';

/** @typedef {import('./parse.js').GraphNode} GraphNode */
/** @typedef {import('./parse.js').Pin} Pin */

const MAX_NODES = 1000;
const MAX_PINS = 60;
const SVG = 'http://www.w3.org/2000/svg';

function el(/** @type {string} */ cls, /** @type {string} */ text = '', tag = 'div') {
  const element = document.createElement(tag);
  element.className = cls;
  if (text) element.textContent = text.slice(0, 2000);
  return element;
}

function pinRow(/** @type {Pin} */ pin, /** @type {Map<string, HTMLElement>} */ dots, /** @type {string} */ key, bare = false) {
  const row = el(`gv-pin ${pin.output ? 'gv-out' : 'gv-in'}`);
  row.style.setProperty('--pin', pinColour(pin));
  row.dataset.tip = pinTip(pin).slice(0, 500);
  const dot = el(`gv-dot${pin.category === 'exec' ? ' gv-exec' : ''}${pin.links.length ? ' gv-linked' : ''}${pin.container ? ' gv-many' : ''}`);
  dot.style.setProperty('--pin', pinColour(pin));
  dots.set(key, dot);
  // The editor leaves the plain execution pins unnamed.
  const label = bare ? '' : pin.label || (['execute', 'then', 'self'].includes(pin.name) ? '' : words(pin.category === 'bool' ? pin.name.replace(/^b(?=[A-Z])/, '') : pin.name));
  row.append(dot, el('gv-label', label, 'span'));
  if (!pin.output && !pin.links.length && pin.value && pin.category !== 'exec') {
    row.append(pin.category === 'bool'
      ? el(`gv-check${pin.value === 'true' ? ' gv-on' : ''}`, '', 'span')
      : el('gv-value', pin.value, 'span'));
  }
  return row;
}

function drawNode(/** @type {GraphNode} */ node, /** @type {Map<string, HTMLElement>} */ dots) {
  const kind = look(node);
  const box = el(`gv-node gv-${kind.shape}`);
  box.style.left = `${node.x}px`;
  box.style.top = `${node.y}px`;

  if (kind.shape === 'comment') {
    box.style.width = `${Number(property(node, 'NodeWidth')) || 400}px`;
    box.style.height = `${Number(property(node, 'NodeHeight')) || 200}px`;
    const rgb = ['R', 'G', 'B'].map((c) => {
      const value = Number(new RegExp(`${c}=([0-9.]+)`).exec(property(node, 'CommentColor'))?.[1] ?? 1);
      return Math.round(Math.min(1, value) ** (1 / 2.2) * 255);
    });
    box.style.setProperty('--comment', rgb.join(' '));
    box.append(el('gv-title', kind.title));
    return box;
  }

  const pins = node.pins.filter((p) => !p.hidden).slice(0, MAX_PINS);
  const key = (/** @type {Pin} */ p) => `${node.name} ${p.id}`;

  if (kind.shape === 'knot') {
    const dot = el('gv-dot gv-linked');
    if (pins[0]) dot.style.setProperty('--pin', pinColour(pins[0]));
    for (const pin of pins) dots.set(key(pin), dot);
    box.append(dot);
    return box;
  }

  if (kind.shape === 'variable') {
    const value = pins.find((p) => p.output) ?? pins[0];
    box.style.setProperty('--pin', value ? pinColour(value) : '#888');
  }
  if (kind.title && kind.shape === 'node') {
    const header = el(`gv-header gv-${kind.tone}`);
    if (kind.tint) header.style.setProperty('--tint', kind.tint);
    const text = el('gv-heading');
    text.append(el('gv-title', kind.title));
    if (kind.subtitle) text.append(el('gv-subtitle', kind.subtitle));
    if (kind.icon) {
      // The name comes from our own tables in kinds.js, never from the paste.
      const icon = el('gv-icon', '', 'span');
      icon.style.setProperty('--icon', `url(/static/img/engine/${kind.icon}.svg)`);
      header.append(icon);
    }
    const variable = node.pins.find((p) => p.category !== 'exec' && !p.hidden);
    if (kind.tone === 'variable' && variable) header.style.setProperty('--tint', pinColour(variable));
    header.append(text);
    box.append(header);
  }
  const body = el('gv-body');
  const inputs = el('gv-inputs');
  const outputs = el('gv-outputs');
  for (const pin of pins) (pin.output ? outputs : inputs).append(pinRow(pin, dots, key(pin), kind.shape === 'compact'));
  body.append(inputs, outputs);
  if (kind.shape === 'compact') inputs.after(el('gv-symbol', kind.title));
  box.append(body);
  if (replication(node)) box.append(el('gv-replicated'));
  if (property(node, 'bCommentBubbleVisible') === 'True') {
    const comment = unescape(property(node, 'NodeComment'));
    if (comment) box.append(el('gv-bubble', comment));
  }
  return box;
}

/** Centre of a dot in graph units. Only valid while the layer is untransformed. */
function centre(/** @type {HTMLElement} */ dot, /** @type {DOMRect} */ origin) {
  const r = dot.getBoundingClientRect();
  return { x: r.left + r.width / 2 - origin.left, y: r.top + r.height / 2 - origin.top };
}

/** @param {{ height?: string, replicated?: string }} [options] */
export function mount(/** @type {string} */ content, /** @type {HTMLElement} */ holder, options = {}) {
  const nodes = parseNodes(content).slice(0, MAX_NODES);
  const frame = el('frame gv');
  frame.tabIndex = 0;
  frame.setAttribute('aria-label', `Graph with ${nodes.length} nodes. Arrow keys pan, plus and minus zoom.`);
  if (options.height) frame.style.height = options.height;
  const world = el('gv-world');
  const wires = document.createElementNS(SVG, 'svg');
  wires.setAttribute('class', 'gv-wires');
  const reset = el('gv-reset', 'Reset view', 'button');
  reset.setAttribute('type', 'button');
  frame.append(world, reset);
  holder.replaceChildren(frame);

  /** @type {Map<string, HTMLElement>} */
  const dots = new Map();
  const boxes = nodes.map((node) => {
    const box = drawNode(node, dots);
    if (usesReplicated(node, options.replicated ?? '')) box.append(el('gv-replicated'));
    return box;
  });
  // Comments sit behind wires, wires behind the other nodes.
  world.append(...boxes.filter((b) => b.classList.contains('gv-comment')), wires,
    ...boxes.filter((b) => !b.classList.contains('gv-comment')));

  const origin = world.getBoundingClientRect();
  for (const node of nodes) {
    for (const pin of node.pins) {
      if (!pin.output) continue;
      const from = dots.get(`${node.name} ${pin.id}`);
      if (!from) continue;
      pin.links.slice(0, MAX_PINS).forEach((target, i) => {
        const to = dots.get(`${target} ${pin.linkIds[i]}`);
        if (!to) return;
        const a = centre(from, origin);
        const b = centre(to, origin);
        const bend = Math.max(40, Math.min(200, Math.abs(b.x - a.x) / 2 + Math.abs(b.y - a.y) / 8));
        const path = document.createElementNS(SVG, 'path');
        path.setAttribute('d', `M ${a.x} ${a.y} C ${a.x + bend} ${a.y} ${b.x - bend} ${b.y} ${b.x} ${b.y}`);
        path.setAttribute('stroke', pinColour(pin));
        path.setAttribute('stroke-width', pin.category === 'exec' ? '3' : '2');
        wires.append(path);
      });
    }
  }

  let scale = 1;
  let x = 0;
  let y = 0;
  const apply = () => {
    world.style.transform = `translate(${x}px, ${y}px) scale(${scale})`;
    frame.style.backgroundPosition = `${x}px ${y}px`;
    frame.style.backgroundSize = [128, 128, 16, 16].map((s) => `${s * scale}px ${s * scale}px`).join(', ');
  };
  const zoomAt = (/** @type {number} */ next, /** @type {number} */ px, /** @type {number} */ py) => {
    const to = Math.min(2, Math.max(0.1, next));
    x = px - ((px - x) / scale) * to;
    y = py - ((py - y) / scale) * to;
    scale = to;
    apply();
  };
  // 1:1 when the graph fits, smaller when it does not.
  function fit() {
    if (!boxes.length) return;
    const left = Math.min(...boxes.map((b) => b.offsetLeft));
    const top = Math.min(...boxes.map((b) => b.offsetTop));
    const width = Math.max(...boxes.map((b) => b.offsetLeft + b.offsetWidth)) - left;
    const height = Math.max(...boxes.map((b) => b.offsetTop + b.offsetHeight)) - top;
    scale = Math.max(0.1, Math.min(1, (frame.clientWidth - 80) / width, (frame.clientHeight - 80) / height));
    x = (frame.clientWidth - width * scale) / 2 - left * scale;
    y = (frame.clientHeight - height * scale) / 2 - top * scale;
    apply();
  }
  fit();

  frame.addEventListener('wheel', (event) => {
    event.preventDefault();
    const r = frame.getBoundingClientRect();
    zoomAt(scale * Math.exp(-event.deltaY * (event.deltaMode ? 0.05 : 0.0015)), event.clientX - r.left, event.clientY - r.top);
  }, { passive: false });
  frame.addEventListener('pointerdown', (event) => {
    if (event.target === reset) return;
    let last = event;
    frame.setPointerCapture(event.pointerId);
    const move = (/** @type {PointerEvent} */ e) => {
      x += e.clientX - last.clientX;
      y += e.clientY - last.clientY;
      last = e;
      apply();
    };
    frame.addEventListener('pointermove', move);
    frame.addEventListener('lostpointercapture', () => frame.removeEventListener('pointermove', move), { once: true });
  });
  // One tooltip for all pins, beside the pointer.
  const tip = el('gv-tip');
  tip.hidden = true;
  frame.append(tip);
  const hideTip = () => { tip.hidden = true; };
  frame.addEventListener('pointermove', (event) => {
    const row = event.buttons ? null : /** @type {HTMLElement} */ (event.target).closest?.('.gv-pin');
    if (!(row instanceof HTMLElement)) return hideTip();
    tip.textContent = row.dataset.tip ?? '';
    tip.hidden = false;
    const r = frame.getBoundingClientRect();
    tip.style.left = `${Math.max(0, Math.min(event.clientX - r.left + 14, frame.clientWidth - tip.offsetWidth - 4))}px`;
    tip.style.top = `${Math.max(0, Math.min(event.clientY - r.top + 18, frame.clientHeight - tip.offsetHeight - 4))}px`;
  });
  frame.addEventListener('pointerleave', hideTip);
  frame.addEventListener('pointerdown', hideTip);
  frame.addEventListener('wheel', hideTip, { passive: true });
  frame.addEventListener('keydown', (event) => {
    const pan = { ArrowLeft: [40, 0], ArrowRight: [-40, 0], ArrowUp: [0, 40], ArrowDown: [0, -40] }[event.key];
    const zoom = { '+': 1.2, '=': 1.2, '-': 1 / 1.2 }[event.key];
    if (pan) { x += pan[0]; y += pan[1]; apply(); }
    else if (zoom) zoomAt(scale * zoom, frame.clientWidth / 2, frame.clientHeight / 2);
    else return;
    event.preventDefault();
  });
  reset.addEventListener('click', fit);
}
