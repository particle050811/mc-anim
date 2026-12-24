// 合成那一段的 11、12 格（纯函数）：收成的那颗催化剂缩成一叠四十四颗，每半拍甩出十一颗，填满一张无尽之锭的配方；四张一起合拢，各变成一个锭；四个锭排好，头顶那把刀的枝一根根变绿，刀亮起来，化成光点落进锭里。
// 最后一帧和锻刀那边的第一帧是同一张（交料.ts）：四个锭、纯底色，别的什么都不剩。
import { clamp01, lerp, smoothstep01 } from '@engine/core/数学.ts';
import { ingotRow } from '../交料.ts';
import { flash, pop, rush, settle, span } from './缓动.ts';
import { blend, hex, white, type Brush, type Rgb } from './笔.ts';
import { cue, linkAt } from './时刻.ts';
import { paintBranch, paintFrame, paintSparks, paintWave } from './部件.ts';
import { pixelsOf } from './图集.ts';
import { bigCell, paintOne } from './合成树.ts';
import { green, ingotRecipe, night, rays, red } from './版式.ts';

/** 一格 54，四张配方摆在四角，正中留给那一叠 */
const pitch = 54, icon = 48, corners = [[337, 195], [943, 195], [337, 525], [943, 525]] as const;
type Slot = { x: number; y: number; what: string; order: number };
const slots: readonly Slot[] = ingotRecipe.flatMap((row, r) => [...row].map((what, c) => ({ x: (c - 4) * pitch, y: (r - 2) * pitch, what, order: Math.hypot(c - 4, (r - 2) * 1.4) })));
const stars = slots.filter((s) => s.what === 'X');
const cellLine = hex('#5d5670'), cellFill = hex('#150d24'), crystalLine = hex('#3f8f90');
/** 第 n 张几时填满 */
export const sheetAt = (n: number) => cue.sheets + 0.5 * n;
const sheetSpot = (n: number, u: number) => { const out = pop(span(u, cue.stack + 0.02, cue.stack + 0.3), 1.2), [x, y] = corners[n]!; return [lerp(640, x, out), lerp(360, y, out)] as const; };

const paintSheets = (g: Brush, u: number) => {
  const press = span(u, cue.press, cue.ingots), squeeze = lerp(1, 0.16, rush(press, 2.6)), heat = rush(press, 2.4);
  if (press >= 1) return;
  corners.forEach((_, n) => {
    const [x, y] = sheetSpot(n, u), full = u - sheetAt(n), done = full > 0, lit = lerp(0.5, 1, span(full, -0.3, 0.02)) + 0.45 * flash(full, 5), wide = span(u, cue.stack, cue.stack + 0.26);
    if (done) g.glow(x, y, 400, white, 0.12 + 0.2 * flash(full, 4) + 0.3 * heat, 1, 250);
    g.push(x, y, wide * squeeze);
    for (const s of slots) {
      const own = s.what === 'X', color: Rgb = own ? (done ? green : red) : s.what === 'C' ? crystalLine : cellLine;
      g.box(s.x - 25.5, s.y - 25.5, s.x + 25.5, s.y + 25.5, color, own ? 0.8 : 0.5, own && done ? 1 + 0.6 * flash(full, 5) : 0.85);
      g.box(s.x - 22.5, s.y - 22.5, s.x + 22.5, s.y + 22.5, cellFill, 0.96);
      if (own) continue;
      const k = span(u, cue.stack + 0.14 + 0.05 * s.order, cue.stack + 0.24 + 0.05 * s.order);
      g.icon(s.what === 'C' ? 'crystal_matrix_ingot' : 'neutron_ingot', s.x, s.y, icon * pop(k, 1.8), 1, lit + 0.8 * heat, s.what === 'C' ? 0 : u * 2.5);
    }
    stars.forEach((s, i) => { const age = u - landed(n, i); if (age > 0) g.icon('infinity_catalyst', s.x, s.y, icon * (1 + 0.4 * flash(age, 10)), 1, 1.02 + 0.5 * flash(age, 6) + 0.8 * heat, 4 * flash(age, 5) + 6 * heat); });
    // 越挤越烫，挤到最后是一块亮料，锭从它里头出来
    if (heat > 0.02) g.box(-4.5 * pitch, -2.5 * pitch, 4.5 * pitch, 2.5 * pitch, blend(white, rays[n * 2]!.color, 0.25), 0.9 * heat, 1 + 0.5 * heat);
    g.pop();
  });
};
/** 第 n 张的第 i 颗几时离开那一叠、几时落进格子 */
const leaves = (n: number, i: number) => sheetAt(n) - 0.34 + 0.014 * i;
const landed = (n: number, i: number) => leaves(n, i) + 0.2;
const paintShots = (g: Brush, u: number) => corners.forEach((_, n) => stars.forEach((s, i) => {
  const t = span(u, leaves(n, i), landed(n, i));
  if (t <= 0 || t >= 1) return;
  const [cx, cy] = sheetSpot(n, u), x1 = cx + s.x, y1 = cy + s.y, at = (k: number) => { const e = settle(clamp01(k), 1.8), bow = Math.sin(Math.PI * e) * 46 * (i % 2 ? 1 : -1); return [lerp(640, x1, e) - ((y1 - 360) / 400) * bow, lerp(360, y1, e) + ((x1 - 640) / 400) * bow] as const; };
  const [x, y] = at(t), [bx, by] = at(t - 0.22);
  g.beam(x, y, bx, by, 26, rays[(i + n) % 8]!.color, 0.9, 1, 0, 1.2);
  g.icon('infinity_catalyst', x, y, icon * lerp(1.35, 1, t), 1, 1.25, 5);
}));
/** 正中那一叠：图标缩到一格，右下角的数从 44 往下掉 */
const paintStack = (g: Brush, u: number) => {
  const shrink = settle(span(u, cue.stack, cue.stack + 0.2), 2.4), sent = corners.reduce((sum, _, n) => sum + stars.filter((__, i) => u >= leaves(n, i)).length, 0), left = 44 - sent, age = u - cue.stack, last = leaves(3, 10), kick = corners.reduce((sum, _, n) => sum + flash(u - leaves(n, 0), 7), 0);
  if (u > last + 0.2) return;
  const size = lerp(16 * bigCell, 96, shrink) * (1 + 0.16 * kick) * (1 - rush(span(u, last, last + 0.18), 2));
  g.glow(640, 360, 210, hex('#cbbcff'), 0.4 + 0.4 * flash(age, 4) + 0.3 * kick);
  paintWave(g, 640, 360, age, 0.7, 90, 640, 16 / 3, hex('#cbbcff'), 0.55);
  g.icon('infinity_catalyst', 640, 360, size, 1, 1.1 + 0.3 * kick, 3 * kick);
  if (age > 0.08 && left > 0) g.text(String(Math.min(left, Math.round(44 * span(age, 0.08, 0.24)))), 640 + 60, 360 + 26, 4 * (1 + 0.3 * flash(age - 0.1, 8) + 0.12 * kick), white, 1);
};

// ── 12 四个锭 ──
const lineOf = [0, 2, 1, 3] as const;
const ingotAt = (n: number, u: number) => {
  const [gx, gy] = corners[n]!, i = lineOf[n]!, t = span(u, cue.row + 0.03 * i, cue.row + 0.42 + 0.03 * i), e = smoothstep01(t);
  return { i, x: lerp(gx, ingotRow.x[i]!, e), y: lerp(gy, ingotRow.y, e) + (n < 2 ? -1 : 1) * 30 * Math.sin(Math.PI * e), size: lerp(192, ingotRow.size, e), moving: t > 0 && t < 1 };
};
const swordAt = { y: 142, cell: 8 } as const, busY = 268;
const paintSword = (g: Brush, u: number) => {
  const come = settle(span(u, 20.45, 20.95), 2.4), leave = span(u, cue.leave, cue.leave + 0.45);
  if (come <= 0 || u >= cue.clear) return;
  const own = u >= cue.owned, hit = u - cue.owned, y = lerp(-140, swordAt.y, come), bottom = swordAt.y + 11 * swordAt.cell, fade = 1 - smoothstep01(leave), linked = linkAt.filter((t) => u >= t).length;
  g.veil(fade * span(u, 20.85, 21));
  for (let i = 0; i < 4; i++) {
    const x = ingotRow.x[i]!, on = u >= linkAt[i]!, k = span(u, linkAt[i]!, linkAt[i]! + 0.18);
    paintBranch(g, [[x, 298], [x, busY], [640, busY]], 5.333, 1, blend(red, night, 0.45), 0.9, 1);
    if (on) paintBranch(g, [[x, 298], [x, busY], [640, busY]], 5.333, 1, green, 1, 1.05 + 0.5 * flash(u - linkAt[i]!, 5), 0, k, 0.8, u * 3, 16);
  }
  paintBranch(g, [[640, busY], [640, bottom]], 5.333, 1, own ? green : blend(red, night, 0.45), 1, 1.05, 0, 1, own ? 0.8 : 0, u * 3, 16);
  g.pop();
  g.veil(fade);
  if (own) g.glow(640, y, 230, hex('#8fd8ff'), 0.32 + 0.4 * flash(hit, 3));
  paintFrame(g, 640, y, swordAt.cell, own ? blend(green, white, 0.7 * flash(hit, 4)) : blend(red, night, 0.25 - 0.05 * linked), 1, own ? 1.15 : 0.9);
  if (own) paintWave(g, 640, y, hit, 0.7, 90, 330, 7, green, 0.8);
  g.pop();
  // 刀：先暗着，凑齐了亮；最后拆成一粒粒，落进底下四个锭里
  if (leave <= 0) { g.icon('blade', 640, y, 128, 1, own ? 1.12 + 0.7 * flash(hit, 4) : 0.34 + 0.05 * linked); return; }
  pixelsOf(g.atlas, 'blade', 0).forEach((p, n) => {
    if (n % 11) return;
    const i = n % 4, t = span(u, cue.leave + 0.28 * ((n * 7919) % 97) / 97, cue.leave + 0.42 + 0.28 * ((n * 7919) % 97) / 97);
    if (t >= 1) return;
    const e = rush(t, 1.8), x0 = 640 + p.x * 128, y0 = swordAt.y + p.y * 128;
    g.dot(lerp(x0, ingotRow.x[i]! + p.x * 60, e) + 26 * Math.sin(Math.PI * t) * (i < 2 ? -1 : 1), lerp(y0, ingotRow.y + p.y * 40, e), lerp(4.4, 3, t), blend(p.rgb, white, 0.35 * t), 1, 1.2);
  });
  if (leave < 0.35) g.icon('blade', 640, y, 128, 1 - leave / 0.35, 1.12);
};
const paintIngots = (g: Brush, u: number) => {
  const age = u - cue.ingots, quiet = 1 - smoothstep01(span(u, 23.1, cue.clear));
  if (age < 0) return;
  corners.forEach(([gx, gy], n) => {
    const s = ingotAt(n, u), link = flash(u - linkAt[s.i]!, 7), lit = flash(age, 3.4) + 0.6 * link;
    if (lit * quiet > 0.004) g.glow(s.x, s.y, 210, blend(rays[n * 2]!.color, white, 0.4), 0.6 * lit * quiet);
    paintWave(g, gx, gy, age, 0.6, 70, 300, 9, rays[(n * 2 + 1) % 8]!.color, 0.8);
    paintSparks(g, gx, gy, age, 0.6, 26, 270, 9, rays[(n * 2 + 3) % 8]!.color, n * 3);
    if (s.moving) for (let k = 1; k < 5; k++) { const p = ingotAt(n, u - k * 0.022); g.icon('infinity_ingot', p.x, p.y, p.size, 0.24 * (1 - k / 5), 1, 0, 0.7, rays[(n * 2 + k) % 8]!.color, 0.6); }
    g.icon('infinity_ingot', s.x, s.y, s.size * (1 + 0.45 * flash(age, 10) + 0.12 * link), 1, 1 + (0.7 * flash(age, 6) + 0.35 * link) * quiet);
  });
};

export const paintIngotsFrom = (g: Brush, u: number) => {
  if (u < cue.stack) return;
  if (u < cue.stack + 0.3) paintOne(g, u, 16 * bigCell, 1 - span(u, cue.stack, cue.stack + 0.05));
  paintSheets(g, u);
  if (u < cue.ingots) { paintStack(g, u); paintShots(g, u); }
  paintSword(g, u);
  paintIngots(g, u);
};
