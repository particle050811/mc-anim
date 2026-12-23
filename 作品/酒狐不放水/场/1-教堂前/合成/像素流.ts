// 像素重新排队（纯函数）：一张图标的每一粒像素飞到下一张图标的位置上去，颜色边飞边变，所以画面上始终是同一把像素，没有一张淡出、另一张淡入。
import { clamp01, lerp, smoothstep01 } from '@engine/core/数学.ts';
import type { Brush, Look } from './笔.ts';
import type { Pixel } from './图集.ts';

/** 两把像素一一配对：各自照角度排队，粒数不一样时少的那边几粒叠在一起出发 */
const paired = new WeakMap<readonly Pixel[], WeakMap<readonly Pixel[], readonly (readonly [Pixel, Pixel])[]>>();
const byAngle = (list: readonly Pixel[]) => [...list].sort((a, b) => Math.atan2(a.y, a.x) - Math.atan2(b.y, b.x) || Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y));
export const pairPixels = (a: readonly Pixel[], b: readonly Pixel[]) => {
  let inner = paired.get(a);
  if (!inner) paired.set(a, (inner = new WeakMap()));
  let list = inner.get(b);
  if (!list) {
    const p = byAngle(a), q = byAngle(b), n = Math.max(p.length, q.length);
    inner.set(b, (list = Array.from({ length: n }, (_, i) => [p[Math.floor((i * p.length) / n)]!, q[Math.floor((i * q.length) / n)]!] as const)));
  }
  return list;
};
export type Spot = { x: number; y: number; size: number; sx?: number; sy?: number };
/** 走到 k 成：从 a 摆在 from 变成 b 摆在 to。swirl 路上转几弧度，burst 路上往外散开多少（边长的几成），late 各粒先后差多少 */
export const flowPixels = (g: Brush, a: readonly Pixel[], b: readonly Pixel[], from: Spot, to: Spot, k: number, o: Look & { swirl?: number; burst?: number; late?: number } = {}) => {
  const { swirl = 0, burst = 0, late = 0.3 } = o, list = pairPixels(a, b), n = list.length;
  for (let i = 0; i < n; i++) {
    const [p, q] = list[i]!, lag = ((i * 7919) % n) / n, e = smoothstep01(clamp01((k * (1 + late) - lag * late) / 1)), arch = 4 * e * (1 - e);
    const x0 = from.x + p.x * from.size * (from.sx ?? 1), y0 = from.y + p.y * from.size * (from.sy ?? 1), x1 = to.x + q.x * to.size * (to.sx ?? 1), y1 = to.y + q.y * to.size * (to.sy ?? 1);
    const cx = lerp(from.x, to.x, e), cy = lerp(from.y, to.y, e), dx = lerp(x0, x1, e) - cx, dy = lerp(y0, y1, e) - cy, grow = 1 + burst * arch, turn = swirl * arch, c = Math.cos(turn) * grow, s = Math.sin(turn) * grow;
    const w0 = p.s * from.size * (from.sx ?? 1), w1 = q.s * to.size * (to.sx ?? 1), h0 = p.s * from.size * (from.sy ?? 1), h1 = q.s * to.size * (to.sy ?? 1), w = lerp(w0, w1, e) * 1.03, h = lerp(h0, h1, e) * 1.03;
    g.quad(cx + dx * c - dy * s, cy + dx * s + dy * c, w, 0, 0, h, 1, 0, 0, 0, 0, 0, [lerp(p.r, q.r, e), lerp(p.g, q.g, e), lerp(p.b, q.b, e)], o);
  }
};

/** 几张图标合成一把像素、再排成另外几张：from、to 各是一组摆好的图标，照各自绕 (ox, oy) 的角度配对。k 从 0 到 1 */
export type Part = Spot & { list: readonly Pixel[] };
type Grain = { x: number; y: number; w: number; h: number; p: Pixel };
const spread = (parts: readonly Part[], ox: number, oy: number) => {
  const out: Grain[] = [];
  for (const t of parts) for (const p of t.list) out.push({ x: t.x + p.x * t.size * (t.sx ?? 1), y: t.y + p.y * t.size * (t.sy ?? 1), w: p.s * t.size * (t.sx ?? 1), h: p.s * t.size * (t.sy ?? 1), p });
  return out.sort((a, b) => Math.atan2(a.y - oy, a.x - ox) - Math.atan2(b.y - oy, b.x - ox) || Math.hypot(a.x - ox, a.y - oy) - Math.hypot(b.x - ox, b.y - oy));
};
export const flowSets = (g: Brush, from: readonly Part[], to: readonly Part[], k: number, o: Look & { swirl?: number; burst?: number; late?: number; ox?: number; oy?: number } = {}) => {
  const { swirl = 0, burst = 0, late = 0.3, ox = 640, oy = 360 } = o, a = spread(from, ox, oy), b = spread(to, ox, oy), n = Math.max(a.length, b.length);
  for (let i = 0; i < n; i++) {
    const p = a[Math.floor((i * a.length) / n)]!, q = b[Math.floor((i * b.length) / n)]!, lag = ((i * 7919) % n) / n, e = smoothstep01(clamp01(k * (1 + late) - lag * late)), arch = 4 * e * (1 - e);
    const dx = lerp(p.x, q.x, e) - ox, dy = lerp(p.y, q.y, e) - oy, grow = 1 + burst * arch, c = Math.cos(swirl * arch) * grow, s = Math.sin(swirl * arch) * grow;
    g.quad(ox + dx * c - dy * s, oy + dx * s + dy * c, lerp(p.w, q.w, e) * 1.03, 0, 0, lerp(p.h, q.h, e) * 1.03, 1, 0, 0, 0, 0, 0, [lerp(p.p.r, q.p.r, e), lerp(p.p.g, q.p.g, e), lerp(p.p.b, q.p.b, e)], o);
  }
};
