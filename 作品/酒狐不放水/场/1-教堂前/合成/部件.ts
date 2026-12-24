// 2D 那一镜到处用的几样东西（纯函数）：深色的底和星点、合成树的框和枝、配方格、数量、溅开的像素。单位跟着当时那层机位走。
import { lerp, mulberry32, smoothstep01 } from '@engine/core/数学.ts';
import { flash, pop, settle, span } from './缓动.ts';
import { blend, hex, white, type Brush, type Rgb } from './笔.ts';
import { deepRed, night, red, texel, type Cell } from './版式.ts';
import type { View } from './镜头.ts';

const slotFill = hex('#2c2242'), cellFill = hex('#150d24'), nebula = hex('#160c2c');
const rand = mulberry32(520);
const stars = Array.from({ length: 110 }, () => ({ x: rand() * 1280, y: rand() * 720, size: rand() < 0.2 ? 4 : 8 / 3, far: 0.05 + rand() * 0.14, tone: [hex('#beaaff'), hex('#96dcff'), hex('#ffbeeb')][Math.floor(rand() * 3)]!, lit: 0.16 + rand() * 0.34, beat: rand() * 6 }));
/** 底：四周是交给锻刀的那个深色，正中微微泛紫，几粒星点跟着镜头慢慢挪。strong 正中多亮，1 是平时 */
export const paintNight = (g: Brush, u: number, [x, y, zoom]: View, strong = 1, sky = 1, tint: Rgb = nebula) => {
  g.box(0, 0, 1280, 720, night, sky);
  if (strong <= 0) return;
  g.glow(640, 350, 980, tint, 0.85 * strong * sky, 1, 640);
  const wrap = (v: number, n: number) => ((v % n) + n) % n;
  for (const s of stars) g.dot(wrap(s.x - x * zoom * s.far, 1300) - 10, wrap(s.y - y * zoom * s.far, 740) - 10, s.size, s.tone, s.lit * (0.75 + 0.25 * Math.sin(u * 1.6 + s.beat)) * Math.min(1, strong) * sky);
};

/** 合成树上的一个框：22 格见方、切掉四角，cell 一格多大 */
export const paintFrame = (g: Brush, x: number, y: number, cell: number, color: Rgb, a = 1, gain = 1.12, fill = 0.92) => {
  const h = 11 * cell, c = 9.5 * cell;
  g.box(x - h + cell, y - h + cell, x + h - cell, y + h - cell, slotFill, fill * a);
  g.box(x - h + 2 * cell, y - h, x + h - 2 * cell, y - h + cell, color, a, gain);
  g.box(x - h + 2 * cell, y + h - cell, x + h - 2 * cell, y + h, color, a, gain);
  g.box(x - h, y - h + 2 * cell, x - h + cell, y + h - 2 * cell, color, a, gain);
  g.box(x + h - cell, y - h + 2 * cell, x + h, y + h - 2 * cell, color, a, gain);
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) g.dot(x + sx * c, y + sy * c, cell, color, a, gain);
};
/** 数量：贴着图标右下角，right、bottom 是图标的右下角 */
export const paintCount = (g: Brush, text: string, right: number, bottom: number, scale: number, a = 1, color: Rgb = white) => g.text(text, right + scale, bottom - 7 * scale, scale, color, 1, a);

/** 一格格的枝，只走横、竖、45 度。画从头数第 from 到 to 成的那截；flow 是光一段段流过去多强、phase 走到第几段（往大走就是从头流到尾） */
export const paintBranch = (g: Brush, points: readonly (readonly [number, number])[], cell: number, wide: number, color: Rgb, a: number, gain: number, from = 0, to = 1, flow = 0, phase = 0, gap = 26) => {
  let total = 0;
  for (let i = 1; i < points.length; i++) total += Math.max(Math.abs(points[i]![0] - points[i - 1]![0]), Math.abs(points[i]![1] - points[i - 1]![1]));
  let done = 0;
  for (let i = 1; i < points.length; i++) {
    const [x0, y0] = points[i - 1]!, [x1, y1] = points[i]!, long = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)), n = Math.max(1, Math.round(long / cell)), straight = x0 === x1 || y0 === y1;
    if (straight && flow === 0) {
      const p = Math.max(0, (from * total - done) / long), q = Math.min(1, (to * total - done) / long);
      if (q > p) { const h = (wide * cell) / 2, ax = lerp(x0, x1, p), ay = lerp(y0, y1, p), bx = lerp(x0, x1, q), by = lerp(y0, y1, q); g.box(Math.min(ax, bx) - h, Math.min(ay, by) - h, Math.max(ax, bx) + h, Math.max(ay, by) + h, color, a, gain); }
    } else for (let k = 0; k <= n; k++) {
      const at = (done + (long * k) / n) / total;
      if (at < from || at > to) continue;
      const wave = flow === 0 ? 0 : flow * Math.max(0, Math.cos((2 * Math.PI * ((at * total) / cell / gap - phase)))) ** 3;
      g.dot(lerp(x0, x1, k / n), lerp(y0, y1, k / n), cell * wide, wave > 0 ? blend(color, white, Math.min(0.7, wave * 0.5)) : color, Math.min(1, a * (1 + wave)), gain * (1 + 0.6 * wave));
    }
    done += long;
  }
};

/** 一格配方：细框加深底，中心在 (x, y) */
export const paintSlot = (g: Brush, x: number, y: number, color: Rgb, a: number, gain = 1) => {
  const h = 9 * texel, i = 8 * texel;
  g.box(x - h, y - h, x + h, y - i, color, 0.7 * a, gain); g.box(x - h, y + i, x + h, y + h, color, 0.7 * a, gain);
  g.box(x - h, y - i, x - i, y + i, color, 0.7 * a, gain); g.box(x + i, y - i, x + h, y + i, color, 0.7 * a, gain);
  g.box(x - i, y - i, x + i, y + i, cellFill, 0.94 * a);
};
/** 一整张配方格从 near 那头往外一格格冒出来：open 几时开始、turn 几时变绿（没有就一直红） */
export const paintRecipe = (g: Brush, cells: readonly Cell[], u: number, open: number, fromX: number, fromY: number, color: (cell: number) => Rgb, a = 1, light = 1, frame = 0, skipIcon = false) => {
  cells.forEach((c, i) => {
    const t0 = open + Math.min(0.24, 0.00042 * Math.hypot(c.x - fromX, c.y - fromY)), k = span(u, t0, t0 + 0.12);
    if (k <= 0) return;
    const fresh = flash(u - t0, 9);
    paintSlot(g, c.x, c.y, blend(color(i), white, 0.5 * fresh), a * k, 1 + 0.6 * fresh);
    if (!skipIcon) g.icon(c.icon, c.x, c.y, 16 * texel * pop(k, 2.2), a, light * (1 + 0.5 * fresh), frame);
  });
};

/** 溅开的像素：age 是几拍以前炸的，n 粒，最远飞 far，cell 一粒多大 */
const chips = Array.from({ length: 160 }, () => [rand() * Math.PI * 2, 0.35 + 0.65 * rand(), 0.6 + 0.8 * rand()] as const);
export const paintSparks = (g: Brush, x: number, y: number, age: number, long: number, n: number, far: number, cell: number, color: Rgb, seed = 0, gain = 1.2) => {
  if (age <= 0 || age >= long) return;
  const t = age / long;
  for (let i = 0; i < n; i++) { const [a, r, s] = chips[(i + seed * 37) % chips.length]!, d = far * r * settle(t, 2.6); g.dot(x + Math.cos(a) * d, y + Math.sin(a) * d, cell * s * (1 - t), i % 3 ? color : blend(color, white, 0.6), 1 - t * t, gain); }
};
/** 一圈像素环推出去 */
export const paintWave = (g: Brush, x: number, y: number, age: number, long: number, from: number, to: number, cell: number, color: Rgb, a: number) => {
  if (age <= 0 || age >= long) return;
  const t = age / long, r = lerp(from, to, settle(t, 2.2));
  g.ring(x, y, r, 1 - (2.6 * cell) / r, color, cell, a * (1 - t) ** 1.4, 1.1, 0.4);
};
/** 描白边的主角：永远是绿宝石那一样，一直在正中 */
export const paintHero = (g: Brush, icon: string, x: number, y: number, size: number, gain = 1, frame = 0) => {
  const d = size / 16;
  for (const [dx, dy] of [[-d, 0], [d, 0], [0, -d], [0, d]] as const) g.icon(icon, x + dx, y + dy, size, 1, 1.1, frame, 1, white);
  g.icon(icon, x, y, size, 1, gain, frame);
};
/** 没有的那种红，暗着喘气 */
export const breathing = (u: number, lag = 0) => blend(deepRed, red, 0.62 + 0.16 * Math.sin(u * Math.PI - lag));
export const ease = smoothstep01;
