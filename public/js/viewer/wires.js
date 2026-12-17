// The path of one wire, from an output at `a` to an input at `b`, in graph units.

/** @typedef {{ x: number, y: number }} Point */

export const WIRE_STYLES = ['curved', 'angled'];

/** How far a wire leaves a pin before it turns. */
const STUB = 16;

/** Straight runs and 45 degree diagonals, turning as close to the input as it can. */
export function angled(/** @type {Point} */ a, /** @type {Point} */ b) {
  const from = a.x + STUB;
  const to = b.x - STUB;
  const run = to - from;
  const rise = b.y - a.y;
  /** @type {number[][]} */
  let turns;
  if (run < 0) {
    // The input is behind the output: go round between the two.
    const middle = a.y + rise / 2;
    turns = [[from, a.y], [from, middle], [to, middle], [to, b.y]];
  } else if (Math.abs(rise) <= run) {
    turns = [[to - Math.abs(rise), a.y], [to, b.y]];
  } else {
    // Too steep for one diagonal: finish going straight up or down.
    turns = [[from, a.y], [to, a.y + Math.sign(rise) * run], [to, b.y]];
  }
  return `M ${a.x} ${a.y} ${turns.map(([x, y]) => `L ${x} ${y}`).join(' ')} L ${b.x} ${b.y}`;
}

/** The editor's own curve. */
export function curved(/** @type {Point} */ a, /** @type {Point} */ b) {
  const bend = Math.max(40, Math.min(200, Math.abs(b.x - a.x) / 2 + Math.abs(b.y - a.y) / 8));
  return `M ${a.x} ${a.y} C ${a.x + bend} ${a.y} ${b.x - bend} ${b.y} ${b.x} ${b.y}`;
}
