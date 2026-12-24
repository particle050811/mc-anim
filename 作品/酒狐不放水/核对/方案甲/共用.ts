// 狐火那个 2D 世界各景共用的：几时演到哪、天色、花瓣、灯、八样料。时间是歌里的秒。
import { mod, mulberry32 } from '@engine/core/数学.ts';
import type { Png } from '@engine/model/贴图.ts';
import { rays } from '../../场/1-教堂前/合成/版式.ts';
import { foxSheet, type FoxLook } from './狐.ts';
import { beat, biteAt, cue } from './时刻.ts';
import { css, disc, H, sheetOf, skyFrom, W, type C2 } from './像素.ts';

export { beat, biteAt, cue };
export const tau = Math.PI * 2;
const hexOf = (c: readonly number[]) => `#${c.map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('')}`;
const lootOf = (id: string) => { const r = rays.find((q) => q.id === id)!; return { id, icon: r.icon, color: hexOf(r.color), fps: r.fps, stuff: [...r.near, ...r.far].map(([icon]) => icon) }; };
/** 八道光，正上起顺时针 */
export const compass = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'].map(lootOf);
/** 叼到的先后：便宜的在前，永恒奇点压在第七（账就是欠在它身上），第八样叼到就开九尾 */
export const loot = ['N', 'NW', 'W', 'NE', 'SW', 'E', 'S', 'SE'].map(lootOf);

const skies = new Map<string, HTMLCanvasElement>();
const sky = (name: string, stops: readonly (readonly [number, string])[]) => { let s = skies.get(name); if (!s) skies.set(name, (s = skyFrom(stops))); return s; };
export const night = () => sky('night', [[0, '#070a24'], [0.38, '#141a56'], [0.7, '#3a2a86'], [0.9, '#8d3f86'], [1, '#d9627f']]);
export const deep = () => sky('deep', [[0, '#0b0a2c'], [0.5, '#1c1a5c'], [1, '#432a82']]);
export const kiln = () => sky('kiln', [[0, '#080a26'], [0.5, '#1a1650'], [0.8, '#4a1f5e'], [1, '#a5402f']]);
const pngSheets = new WeakMap<Png, HTMLCanvasElement>();
export const canvasOf = (p: Png) => { let c = pngSheets.get(p); if (!c) { const g = sheetOf(p.w, p.h), d = g.createImageData(p.w, p.h); d.data.set(p.px); g.putImageData(d, 0, 0); pngSheets.set(p, (c = g.canvas)); } return c; };
/** 单张的图，中心落在 (x, y) */
export const sprite = (g: C2, p: Png, x: number, y: number, size: number, turn = 0) => { g.save(); g.translate(Math.round(x), Math.round(y)); if (turn) g.rotate(turn); g.drawImage(canvasOf(p), 0, 0, p.w, p.h, -Math.round(size / 2), -Math.round(size / 2), size, size); g.restore(); };

/** 樱花瓣：外头那场雨一样的花跟着进来 */
export const petals = (g: C2, n: number, seed: number, t: number, wind: number) => { const r = mulberry32(seed); for (let i = 0; i < n; i++) { const near = r(), v = 20 + 60 * near, x = mod(r() * W + wind * v * t, W + 20) - 10, y = mod(r() * H + v * 0.6 * t + 6 * Math.sin(t * 2 + i), H + 20) - 10, s = near > 0.8 ? 3 : near > 0.4 ? 2 : 1; g.fillStyle = near > 0.6 ? '#ff9dbb' : '#b95a92'; g.fillRect(Math.round(x), Math.round(y), s + (i % 2), s); } };
export const show = (g: C2, lit: C2, f: FoxLook, glow = 0.4) => { const s = foxSheet(f); g.drawImage(s, 0, 0); lit.save(); lit.globalAlpha = glow; lit.drawImage(s, 0, 0); lit.restore(); };
export const lamp = (lit: C2, x: number, y: number, r: number, color: string, a: number) => { if (a <= 0 || r <= 0) return; const q = lit.createRadialGradient(x, y, 0, x, y, r), n = parseInt(color.slice(1), 16), c = [n >> 16, (n >> 8) & 255, n & 255]; q.addColorStop(0, css(c, a)); q.addColorStop(1, css(c, 0)); lit.fillStyle = q; lit.fillRect(x - r, y - r, 2 * r, 2 * r); };
/** 大月亮：一圈圈硬边的光，给剪影垫底 */
export const moon = (g: C2, x: number, y: number, r: number, colors: readonly string[]) => colors.forEach((c, i) => disc(g, x, y, r * (1 - i * 0.16), c));
export const violet = ['#4a3aa6', '#6a55c8', '#927bdf', '#c9b4f2'] as const, dusk = ['#2c2478', '#4334a0', '#6550c4', '#937ce0', '#d3c3f6'] as const;
/** 往外冲一点再站稳：0→1，中间冒过头 */
export const spring = (k: number, over = 1.7) => { const q = Math.min(1, Math.max(0, k)) - 1; return 1 + (over + 1) * q ** 3 + over * q * q; };
export const span = (t: number, from: number, to: number) => Math.min(1, Math.max(0, (t - from) / (to - from)));
/** 尾巴比身子晚一步：turnAt 是身子这一刻朝哪（弧度），从根到尖越来越晚 */
export const lagging = (turnAt: (t: number) => number, t: number, late = 0.2) => (s: number) => { const d = turnAt(t - late * s) - turnAt(t); return Math.max(-1.3, Math.min(1.3, d)); };
/** 一层画面一格一格换成下一层：k 0→1 */
export const dither = (g: C2, over: HTMLCanvasElement, k: number, cell = 6) => { if (k <= 0) return; if (k >= 1) { g.drawImage(over, 0, 0); return; } for (let y = 0; y < H; y += cell) for (let x = 0; x < W; x += cell) { const h = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453; if (h - Math.floor(h) < k) g.drawImage(over, x, y, cell, cell, x, y, cell, cell); } };
/** 爪子落地溅起来的一小把花瓣和光点：age 从 0 到 1 */
export const splash = (g: C2, x: number, y: number, age: number, seed: number, strength = 1) => {
  if (age <= 0 || age >= 1) return;
  const r = mulberry32(seed);
  for (let i = 0; i < 16; i++) { const d = -Math.PI * (0.08 + 0.84 * r()), v = (14 + 34 * r()) * strength, q = 1 - (1 - age) ** 2, s = Math.max(1, Math.round(4 * (1 - age))); g.fillStyle = ['#ff9dbb', '#c9b4f2', '#d9628f', '#7a4bb8'][i % 4]!; g.fillRect(Math.round(x + Math.cos(d) * v * q), Math.round(y + Math.sin(d) * v * q * 0.8 + 26 * age * age), s + 1, s); }
};
