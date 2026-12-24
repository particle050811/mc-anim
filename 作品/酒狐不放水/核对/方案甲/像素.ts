// 狐火那个 2D 世界的画笔：整个世界只有一种像素，480×270 画完再整倍放大（1080P 一粒 4 像素，4K 一粒 8 像素）。物品图标、狐狸、背景、字都落在同一张格子上。
// 狐狸这类曲线画的东西先画在单独一张上，再把颜色吸到给定的几种、边缘切硬、描一圈深边，看着就是一格一格点出来的。
import { mulberry32 } from '@engine/core/数学.ts';
import type { Atlas } from '../../场/1-教堂前/合成/图集.ts';

export const W = 480, H = 270;
export type P = readonly [number, number];
export type C2 = CanvasRenderingContext2D;
export const sheetOf = (w = W, h = H): C2 => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true })!; g.imageSmoothingEnabled = false; return g; };
export const rgb = (s: string): [number, number, number] => { const n = parseInt(s.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
export const css = (c: readonly number[], a = 1) => `rgba(${c.map((v) => Math.round(v)).slice(0, 3).join(',')},${a})`;

let atlasSheet: HTMLCanvasElement | undefined;
const sheetFrom = (atlas: Atlas) => { if (!atlasSheet) { const g = sheetOf(atlas.w, atlas.h), d = g.createImageData(atlas.w, atlas.h); d.data.set(atlas.px); g.putImageData(d, 0, 0); atlasSheet = g.canvas; } return atlasSheet; };
/** 图标，中心落在 (x, y)，scale 是整倍数时一格对一粒 */
export const icon = (g: C2, atlas: Atlas, name: string, x: number, y: number, size = 16, frame = 0, alpha = 1, turn = 0) => {
  const s = atlas.sprites[name];
  if (!s) throw new Error(`没有图标「${name}」`);
  g.save(); g.globalAlpha *= alpha; g.translate(Math.round(x), Math.round(y)); if (turn) g.rotate(turn);
  g.drawImage(sheetFrom(atlas), s.x, s.y + (((Math.floor(frame) % s.frames) + s.frames) % s.frames) * s.size, s.size, s.size, -Math.round(size / 2), -Math.round(size / 2), size, size);
  g.restore();
};
/** 图集里一块长方形（界面底图用） */
export const piece = (g: C2, atlas: Atlas, name: string, sx: number, sy: number, w: number, h: number, x: number, y: number, k = 1) => { const s = atlas.sprites[name]!; g.drawImage(sheetFrom(atlas), s.x + sx, s.y + sy, w, h, Math.round(x), Math.round(y), w * k, h * k); };
export const textWidth = (atlas: Atlas, text: string) => [...text].reduce((n, ch) => n + atlas.glyphs[ch]!.adv, 0);
export const label = (g: C2, atlas: Atlas, text: string, x: number, y: number, color: string, k = 1, shadow = false) => {
  for (const pass of shadow ? [1, 0] : [0]) {
    let cx = Math.round(x);
    g.fillStyle = pass ? 'rgba(20,14,40,0.9)' : color;
    for (const ch of text) { const q = atlas.glyphs[ch]; if (!q) throw new Error(`没有字「${ch}」`); const s = q.scale * k; q.rows.forEach((row, r) => { for (let i = 0; i < q.w; i++) if ((row >> (q.w - 1 - i)) & 1) g.fillRect(cx + i * s + pass, Math.round(y) + (q.top + r * q.scale) * k + pass, s, s); }); cx += q.adv * k; }
  }
};
export const disc = (g: C2, x: number, y: number, r: number, color: string) => { g.fillStyle = color; for (let dy = -Math.ceil(r); dy <= r; dy++) { const w = Math.floor(Math.sqrt(Math.max(0, r * r - dy * dy))); if (w > 0) g.fillRect(Math.round(x) - w, Math.round(y) + dy, 2 * w, 1); } };
export const ring = (g: C2, x: number, y: number, r: number, thick: number, color: string) => { g.fillStyle = color; const n = Math.ceil(r * 7); for (let i = 0; i < n; i++) { const a = (i / n) * 2 * Math.PI; for (let k = 0; k < thick; k++) g.fillRect(Math.round(x + Math.cos(a) * (r - k)), Math.round(y + Math.sin(a) * (r - k)), 1, 1); } };
/** 竖着的渐变，拿抖动点过渡，不出一条条的边 */
export const skyFrom = (stops: readonly (readonly [at: number, color: string])[]): HTMLCanvasElement => {
  const g = sheetOf(), d = g.createImageData(W, H), bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5], steps = 14, cs = stops.map(([, c]) => rgb(c));
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const q = (y / H) * steps, u = (Math.floor(q) + (q % 1 > (bayer[(y % 4) * 4 + (x % 4)]! + 0.5) / 16 ? 1 : 0)) / steps;
    let i = 0; while (i < stops.length - 2 && u > stops[i + 1]![0]) i++;
    const k = Math.min(1, Math.max(0, (u - stops[i]![0]) / (stops[i + 1]![0] - stops[i]![0]))), o = (y * W + x) * 4;
    for (let c = 0; c < 3; c++) d.data[o + c] = cs[i]![c]! + (cs[i + 1]![c]! - cs[i]![c]!) * k;
    d.data[o + 3] = 255;
  }
  g.putImageData(d, 0, 0);
  return g.canvas;
};
export const stars = (g: C2, n: number, seed: number, dx = 0, dy = 0, t = 0) => { const r = mulberry32(seed); for (let i = 0; i < n; i++) { const deep = 0.3 + 0.7 * r(), x = ((r() * W + dx * deep) % W + W) % W, y = ((r() * H + dy * deep) % H + H) % H, tw = 0.55 + 0.45 * Math.sin(t * 3 + i * 1.7); g.fillStyle = `rgba(${i % 7 === 0 ? '255,196,150' : i % 5 === 0 ? '190,170,255' : '205,222,255'},${(0.25 + 0.75 * deep) * tw})`; g.fillRect(Math.round(x), Math.round(y), 1, 1); if (deep > 0.95) { g.fillRect(Math.round(x) - 1, Math.round(y), 3, 1); g.fillRect(Math.round(x), Math.round(y) - 1, 1, 3); } } };
/** 把曲线画的东西切成像素：颜色吸到最近的一种，不到半格的丢掉，外面描一圈深边 */
export const harden = (g: C2, palette: readonly string[], edge: string | null) => {
  const { width: w, height: h } = g.canvas, d = g.getImageData(0, 0, w, h), px = d.data, cs = palette.map(rgb), solid = new Uint8Array(w * h), memo = new Map<number, number>();
  for (let i = 0; i < w * h; i++) {
    const o = i * 4;
    if (px[o + 3]! < 128) { px[o + 3] = 0; continue; }
    solid[i] = 1; const key = (px[o]! << 16) | (px[o + 1]! << 8) | px[o + 2]!;
    let best = memo.get(key);
    if (best === undefined) { let far = 1e9; best = 0; cs.forEach((c, j) => { const e = (c[0] - px[o]!) ** 2 + (c[1] - px[o + 1]!) ** 2 + (c[2] - px[o + 2]!) ** 2; if (e < far) { far = e; best = j; } }); memo.set(key, best); }
    const c = cs[best]!; px[o] = c[0]; px[o + 1] = c[1]; px[o + 2] = c[2]; px[o + 3] = 255;
  }
  if (edge) { const e = rgb(edge); for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; if (!solid[i] && (solid[i - 1] || solid[i + 1] || solid[i - w] || solid[i + w])) { px[i * 4] = e[0]; px[i * 4 + 1] = e[1]; px[i * 4 + 2] = e[2]; px[i * 4 + 3] = 255; } } }
  g.putImageData(d, 0, 0);
};
