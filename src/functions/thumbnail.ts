// Draws a graph overview as a PNG for link previews. No native modules: a pixel buffer plus zlib.
import { crc32, deflateSync } from 'node:zlib';
import { parseNodes } from './graph.ts';
import { splitGraphs } from '../../public/js/viewer/graphs.js';

const W = 1200;
const H = 630;
type RGB = [number, number, number];

const HEADERS: [RegExp, RGB][] = [
  [/Event|FunctionEntry/, [178, 52, 52]],
  [/CallFunction|FunctionResult/, [44, 104, 172]],
  [/Variable/, [52, 140, 90]],
  [/Material|AnimGraph/, [170, 130, 70]],
];

export function thumbnail(content: string) {
  const pixels = Buffer.alloc(W * H * 3);
  const rect = (x: number, y: number, w: number, h: number, [r, g, b]: RGB) => {
    for (let row = Math.max(0, Math.round(y)); row < Math.min(H, Math.round(y + h)); row++) {
      for (let col = Math.max(0, Math.round(x)); col < Math.min(W, Math.round(x + w)); col++) {
        const i = (row * W + col) * 3;
        pixels[i] = r; pixels[i + 1] = g; pixels[i + 2] = b;
      }
    }
  };
  rect(0, 0, W, H, [20, 22, 30]);
  for (let x = 0; x < W; x += 40) rect(x, 0, 1, H, [32, 35, 46]);
  for (let y = 0; y < H; y += 40) rect(0, y, W, 1, [32, 35, 46]);

  // The first graph only: the others use the same coordinates and would draw on top of it.
  const graphs = splitGraphs(content);
  const boxes = parseNodes((graphs.find((g) => g.kind !== 'widget' && g.kind !== 'cpp') ?? graphs[0]).text).slice(0, 400).map((n) => ({
    // Capped so a crafted paste with thousands of pins cannot stall the drawing.
    ...n, pins: n.pins.slice(0, 40).map((p) => ({ ...p, links: p.links.slice(0, 20) })), w: 220, h: 36 + Math.min(12, Math.max(1, n.pins.length)) * 18,
  }));
  if (boxes.length) {
    const minX = Math.min(...boxes.map((b) => b.x));
    const minY = Math.min(...boxes.map((b) => b.y));
    const width = Math.max(...boxes.map((b) => b.x + b.w)) - minX;
    const height = Math.max(...boxes.map((b) => b.y + b.h)) - minY;
    const scale = Math.min((W - 80) / width, (H - 80) / height, 1.4);
    const left = (W - width * scale) / 2;
    const top = (H - height * scale) / 2;
    const at = (x: number, y: number) => [left + (x - minX) * scale, top + (y - minY) * scale];
    const byName = new Map(boxes.map((b) => [b.name, b]));

    for (const box of boxes) {
      box.pins.forEach((pin, row) => {
        if (!pin.output) return;
        for (const target of pin.links) {
          const to = byName.get(target);
          if (!to) continue;
          const back = to.pins.findIndex((p) => !p.output && p.links.includes(box.name));
          const [x1, y1] = at(box.x + box.w, box.y + 45 + Math.min(row, 11) * 18);
          const [x2, y2] = at(to.x, to.y + 45 + Math.min(Math.max(back, 0), 11) * 18);
          const bend = Math.max(30 * scale, Math.abs(x2 - x1) / 2);
          const colour: RGB = pin.category === 'exec' ? [235, 235, 235] : [34, 190, 220];
          const steps = Math.min(1500, Math.ceil(Math.abs(x2 - x1) + Math.abs(y2 - y1) + bend));
          for (let s = 0; s <= steps; s++) {
            const t = s / steps;
            const u = 1 - t;
            const x = u * u * u * x1 + 3 * u * u * t * (x1 + bend) + 3 * u * t * t * (x2 - bend) + t * t * t * x2;
            const y = u * u * u * y1 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y2;
            rect(x - 1, y - 1, 3, 3, colour);
          }
        }
      });
    }
    for (const box of boxes) {
      const [x, y] = at(box.x, box.y);
      const header = HEADERS.find(([re]) => re.test(box.cls))?.[1] ?? [92, 98, 112];
      rect(x - 2, y - 2, box.w * scale + 4, box.h * scale + 4, [8, 9, 14]);
      rect(x, y, box.w * scale, box.h * scale, [42, 45, 56]);
      rect(x, y, box.w * scale, 30 * scale, header);
      box.pins.slice(0, 12).forEach((pin, row) => {
        const [px, py] = at(pin.output ? box.x + box.w - 18 : box.x + 8, box.y + 40 + row * 18);
        rect(px, py, 10 * scale, 10 * scale, pin.category === 'exec' ? [235, 235, 235] : [34, 190, 220]);
      });
    }
  }
  return png(pixels);
}

function png(pixels: Buffer) {
  const chunk = (type: string, data: Buffer) => {
    const out = Buffer.alloc(data.length + 12);
    out.writeUInt32BE(data.length, 0);
    out.write(type, 4, 'latin1');
    data.copy(out, 8);
    out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
    return out;
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(W, 0);
  header.writeUInt32BE(H, 4);
  header.set([8, 2, 0, 0, 0], 8); // 8-bit RGB
  const raw = Buffer.alloc(H * (W * 3 + 1));
  for (let y = 0; y < H; y++) pixels.copy(raw, y * (W * 3 + 1) + 1, y * W * 3, (y + 1) * W * 3);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0)),
  ]);
}
