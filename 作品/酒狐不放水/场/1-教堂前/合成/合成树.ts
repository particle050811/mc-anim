// 合成树（纯函数）：03 刀 → 4 个锭 → 44 颗催化剂；04 八道枝一起炸开；05 一圈圈长到底，最外圈一起变绿；09 八样料一样样做好，枝从红变成自己的颜色，光往正中流；10 整棵树往里一收就是催化剂的图标。
// 红是还没有、绿是有了。坐标是树的坐标（版式.ts），镜头在 镜头.ts。
import { clamp01, lerp, smoothstep01 } from '@engine/core/数学.ts';
import { flash, pop, rush, settle, span } from './缓动.ts';
import { blend, hex, white, type Brush, type Rgb } from './笔.ts';
import { cue, litAt } from './时刻.ts';
import { toPage, type View } from './镜头.ts';
import { breathing, paintBranch, paintCount, paintFrame, paintRecipe, paintSlot, paintSparks, paintWave } from './部件.ts';
import { pixelsOf, type Pixel } from './图集.ts';
import { cellsOf, deepGreen, emerald, green, ores, pitch, rays, reach, red, seatOf, texel, trunk, type Cell, type Ray } from './版式.ts';

/** 枝上一粒多大；八样料的图标、正中那颗图标一格多大 */
const grain = 4.8, itemCell = 3.6, coreCell = 5.4;
const innerCells = new Map<Ray, readonly Cell[]>(rays.map((r) => [r, cellsOf(r.inner)])), outerCells = new Map<Ray, readonly (readonly Cell[])[]>(rays.map((r) => [r, r.outer.map(cellsOf)]));

// ── 03 树干 ──
const paintTrunk = (g: Brush, u: number) => {
  // 镜头带到催化剂以后，上面这几样整个往上抽走
  const gone = rush(span(u, 3.3, 3.98), 2);
  if (gone >= 1) return;
  g.veil(1 - gone);
  g.push(0, -620 * gone, 1);
  const cell = 6, half = 11 * cell, { blade, ingot } = trunk, line1 = span(u, 2.08, 2.44), line2 = span(u, 2.56, 2.96), bus1 = -359, bus2 = -124;
  const side1 = settle(span(u, 2.3, 2.52), 2), side2 = settle(span(u, 2.86, 3.02), 2);
  if (side1 > 0) for (const [icon, x] of trunk.owned) paintBranch(g, [[0, bus1], [x, bus1], [x, ingot - 40]], grain, 1, deepGreen, 1, 1, 0, side1, 0.5, u * 2);
  if (side2 > 0) for (const [, x] of trunk.missing) paintBranch(g, [[0, bus2], [x, bus2], [x, -40]], grain, 1, breathing(u), 1, 1, 0, side2, 0.6, u * 1.5);
  if (line1 > 0) paintBranch(g, [[0, blade + half], [0, ingot - half]], grain, 1, red, 1, 1.1, 0, line1, 0.7, u * 2);
  if (line2 > 0) paintBranch(g, [[0, ingot + half], [0, -half]], grain, 1, red, 1, 1.1, 0, line2, 0.7, u * 2);
  for (const [k, from, to] of [[line1, blade + half, ingot - half], [line2, ingot + half, -half]] as const) if (k > 0 && k < 1) { const y = lerp(from, to, k); g.dot(0, y, 14, white, 1, 1.5); g.glow(0, y, 60, red, 0.7); }
  trunk.owned.forEach(([icon, x], i) => { const t = cue.ingot + 0.05 + 0.06 * i, k = pop(span(u, t, t + 0.12), 2); if (k > 0) node(g, icon, x, ingot, itemCell * k, green, '1', 1.05 + 0.5 * flash(u - t, 7)); });
  trunk.missing.forEach(([icon, x, n], i) => { const t = cue.catalyst + 0.05 + 0.07 * i, k = pop(span(u, t, t + 0.12), 2); if (k > 0) node(g, icon, x, 0, itemCell * k, red, n, 0.8 + 0.5 * flash(u - t, 7), u * 2.5); });
  for (const [icon, y, t, n] of [['blade', blade, cue.blade, 1], ['infinity_ingot', ingot, cue.ingot, 4]] as const) {
    const k = icon === 'blade' ? 1 + 0.22 * flash(u - t, 9) : pop(span(u, t - 0.08, t + 0.06), 2.2);
    if (k <= 0 || u < t - 0.08) continue;
    paintFrame(g, 0, y, cell * k, blend(red, white, 0.6 * flash(u - t, 7)), span(u, t - 0.08, t));
    if (icon !== 'blade' || u >= cue.blade) g.icon(icon, 0, y, 16 * cell * k, 1, 1 + 0.4 * flash(u - t, 6), icon === 'blade' ? 0 : u * 5);
    paintCount(g, String(Math.max(1, Math.round(n * span(u, t, t + 0.2)))), 8 * cell, y + 8 * cell, 3.6);
    paintWave(g, 0, y, u - t, 0.5, 60, 190, 6, red, 0.7);
  }
  g.pop(); g.pop();
};
/** 一个带框的节点：count 是要几份 */
const node = (g: Brush, icon: string, x: number, y: number, cell: number, color: Rgb, count: string, gain = 1, frame = 0, a = 1) => {
  paintFrame(g, x, y, cell, color, a);
  g.icon(icon, x, y, 16 * cell, a, gain, frame);
  if (count) paintCount(g, count, x + 8 * cell, y + 8 * cell, (cell * 2) / 3, a);
};

// ── 正中那颗催化剂：图标上哪一粒归哪道光，做好哪样亮哪道 ──
const sectorOf = (p: Pixel) => (Math.hypot(p.x, p.y) < 0.12 ? -1 : ((Math.round((Math.atan2(p.x, -p.y) / Math.PI) * 4) % 8) + 8) % 8);
const paintCore = (g: Brush, u: number, x: number, y: number, size: number) => {
  for (const p of pixelsOf(g.atlas, 'infinity_catalyst', 0)) {
    const s = sectorOf(p), r = s < 0 ? undefined : rays[s]!, age = r ? u - litAt[r.id] : 0, on = r ? span(age, 0, 0.1) : clamp01((u - 14) / 1.5);
    g.pixel(p, x, y, size, 1, lerp(0.34, 1.05, on) + (r && age > 0 ? 0.9 * flash(age, 5) : 0));
  }
};

// ── 04、05、09 八道枝和一圈圈的配方 ──
const starAt = cue.star - 0.02;
const paintStar = (g: Brush, u: number, view: View) => {
  const age = u - cue.star, fold = rush(span(u, cue.fold, cue.one), 2.2), working = u >= 13.6, ordering = span(u, cue.start, cue.start + 0.05) * (1 - span(u, 9, 9.3));
  // 第一圈、第二圈和连过去的线：在田里的时候不画；往回做的时候只剩第一圈，做好一样收走一样
  if (u >= cue.inner - 0.2 && u < 9.4) for (const r of rays) paintRings(g, r, u, ordering);
  if (u >= 11.6 && u < 15.7) for (const r of rays) if (r.id !== 'S') paintReturn(g, r, u);
  rays.forEach((r, i) => {
    const [x, y] = seatOf(r), grown = settle(span(u, starAt + 0.008 * i, starAt + 0.16 + 0.008 * i), 2), lit = litAt[r.id], on = u >= lit, [dx, dy] = r.dir, side = dx && dy ? 0.75 : 1, start = 62 * side;
    if (grown <= 0) return;
    const from = [dx * start, dy * start] as const, to = [x * grown, y * grown] as const;
    if (Math.abs(to[0]) + Math.abs(to[1]) > Math.abs(from[0]) + Math.abs(from[1]) && fold < 1) {
      if (on) {
        // 做好了：一道亮光顺着枝往正中流，刚通的那一下从外往里点着
        const reachIn = span(u, lit, lit + 0.12);
        paintBranch(g, [to, from], grain, 3, r.color, 0.95, 1.05 + 0.5 * flash(u - lit, 5), 0, reachIn, 0.55, u * 3.2, 14);
        if (reachIn < 1) paintBranch(g, [to, from], grain, 1, breathing(u, i), 0.8, 1, reachIn, 1);
      } else paintBranch(g, [from, to], grain, 1, u < cue.star + 0.6 ? red : breathing(u, i * 0.6), 0.85, 1 + 0.4 * flash(age, 6), 0, 1, 0.35 + ordering * 1.6, ordering > 0 ? (u - cue.start) * 5 : u * 1.2, ordering > 0 ? 34 : 24);
    }
  });
  rays.forEach((r, i) => {
    const t0 = cue.star + 0.05 + 0.012 * i, k = pop(span(u, t0, t0 + 0.16), 2.4), lit = litAt[r.id], on = u >= lit, [x, y] = seatOf(r), hit = on ? flash(u - lit, 5) : 0;
    if (k <= 0) return;
    if (hit > 0.02) { g.glow(x, y, 190, r.color, 0.6 * hit); paintWave(g, x, y, u - lit, 0.5, 50, 130, 5, r.color, 0.8); paintSparks(g, x, y, u - lit, 0.55, 16, 110, 7, r.color, i); }
    const cell = itemCell * k * (1 + 0.22 * hit);
    node(g, r.icon, x, y, cell, on ? blend(green, white, 0.6 * hit) : u < cue.star + 0.6 ? red : breathing(u, i * 0.6), '44', on ? 1.12 + 0.5 * hit : working ? 0.62 : 0.85 + 0.5 * flash(u - t0, 6), u * r.fps * 0.426);
  });
  // 正中
  const punch = 1 + 0.26 * flash(age, 8) * (age > 0 ? 1 : 0), cell = lerp(6, coreCell, smoothstep01(span(u, 3.4, 4.2))) * punch * (1 + 0.05 * rays.reduce((s, r) => s + flash(u - litAt[r.id], 7), 0));
  if (u >= cue.catalyst - 0.08) {
    const k = pop(span(u, cue.catalyst - 0.08, cue.catalyst + 0.06), 2.2), ready = u >= cue.start && u < 9.4, all = u >= litAt.SE;
    paintFrame(g, 0, 0, cell * k, ready || all ? blend(green, white, 0.6 * flash(u - (all ? litAt.SE : cue.start), 5)) : blend(red, white, 0.55 * flash(u - cue.catalyst, 7)), 1);
    if (working) paintCore(g, u, 0, 0, 16 * cell); else g.icon('infinity_catalyst', 0, 0, 16 * cell * k, 1, 1 + 0.5 * flash(u - cue.catalyst, 6), (0.5 + 0.5 * Math.sin(u * Math.PI)) * 3);
    paintCount(g, String(Math.max(1, Math.round(44 * settle(span(u, cue.catalyst, cue.catalyst + 0.36), 2)))), 8 * cell, 8 * cell, 3.6);
    paintWave(g, 0, 0, u - cue.catalyst, 0.5, 60, 200, 6, red, 0.7);
  }
  void view;
};
const paintRings = (g: Brush, r: Ray, u: number, ordering: number) => {
  const inner = innerCells.get(r)!, [x, y] = seatOf(r), last = r.wires[0]!.at(-1)!, ripe = u - cue.ready, busy = ordering * 1.4, phase = (u - cue.start) * 5;
  const wire = settle(span(u, cue.inner - 0.16, cue.inner), 2), far = settle(span(u, cue.outer - 0.16, cue.outer), 2);
  for (const w of r.wires) paintBranch(g, w, grain, 0.75, breathing(u, 1), 0.9, 1, 0, wire, 0.4 + busy, busy ? phase : u * 1.2);
  const near = u >= cue.outer ? 1 : 0;
  paintRecipe(g, inner, u, cue.inner, last[0], last[1], () => blend(red, white, 0), 1, 0.92 - 0.12 * near, u * 4, r.id === 'S' && u > 12);
  if (far <= 0) return;
  const turned = ripe >= 0, tone = turned ? blend(green, white, 0.75 * flash(ripe, 4)) : breathing(u, 1);
  for (const w of r.far) paintBranch(g, w, grain, 0.75, turned ? green : breathing(u, 1), 0.85, 1, 0, far, 0.35 + busy, busy ? phase : u * 1.2);
  if (r.id === 'S') for (let c = -4; c <= 4; c++) paintBranch(g, [[c * pitch, 451], [c * pitch, 480]], grain, 0.75, turned ? green : breathing(u, 1), 0.85, 1, 0, far, busy, phase);
  const dropped = r.id === 'S' && u >= cue.detach;
  outerCells.get(r)!.forEach((cells) => paintRecipe(g, cells, u, cue.outer, x, y, () => tone, dropped ? 1 - span(u, cue.detach, cue.detach + 0.3) : 1, 1 + 0.7 * flash(ripe, 4), 0, dropped));
};
/** 往回做：第一圈里的料顺着线一样样钻进节点 */
const paintReturn = (g: Brush, r: Ray, u: number) => {
  const cells = innerCells.get(r)!, lit = litAt[r.id], [x, y] = seatOf(r), last = r.wires[0]!.at(-1)!, shut = span(u, lit - 0.12, lit + 0.1), n = cells.length;
  if (shut < 1) { g.veil(1 - shut); for (const w of r.wires) paintBranch(g, [...w].reverse(), grain, 0.75, u > lit - 0.5 ? r.color : breathing(u, 1), 0.9, 1, 0, 1, 0.8, u * 4, 20); g.pop(); }
  cells.forEach((c, i) => {
    const t0 = lit - 0.5 + 0.3 * (i / n), k = span(u, t0, t0 + 0.2);
    if (k >= 1) return;
    if (k <= 0) { const a = 1 - shut; g.veil(a); paintSlot(g, c.x, c.y, breathing(u, 1), 1); g.icon(c.icon, c.x, c.y, 16 * texel, 1, 0.8, u * 4); g.pop(); return; }
    // 先并到线头，再顺着线进框
    const e = k * k * (3 - 2 * k), p = Math.min(1, e * 2), q = Math.max(0, e * 2 - 1), sx = lerp(c.x, last[0], p), sy = lerp(c.y, last[1], p);
    g.icon(c.icon, lerp(sx, x, q), lerp(sy, y, q), 16 * texel * (1 - 0.35 * e), 1, 1 + 0.5 * e, u * 4);
  });
};

// ── 10 收成一颗 ──
const tips: Record<Ray['id'], readonly [number, number]> = { N: [0.5, -7.5], NE: [5.5, -5.5], E: [7.5, 0.5], SE: [5.5, 5.5], S: [-0.5, 7.5], SW: [-5.5, 5.5], W: [-7.5, -0.5], NW: [-5.5, -5.5] };
/** 收成以后图标一格多大（页面像素） */
export const bigCell = 24;
const paintFold = (g: Brush, u: number, view: View) => {
  const k = rush(span(u, cue.fold, cue.one), 2.4), zoom = view[2], cell = lerp(coreCell * zoom, bigCell, k);
  // 八个框缩成光尖上的一粒，枝跟着缩短、变粗，正好压在图标的八道光上
  for (const r of rays) {
    const [px, py] = toPage(view, ...seatOf(r)), [tx, ty] = tips[r.id], x = lerp(px, 640 + tx * bigCell, k), y = lerp(py, 360 + ty * bigCell, k), wide = lerp(3 * grain * zoom, bigCell, k), x0 = 640 + Math.sign(tx) * (Math.abs(tx) > 1 ? 40 : 12) * k, y0 = 360 + Math.sign(ty) * (Math.abs(ty) > 1 ? 40 : 12) * k, n = Math.max(1, Math.ceil(Math.max(Math.abs(x - x0), Math.abs(y - y0)) / Math.min(wide, 6)));
    for (let i = 1; i <= n; i++) g.dot(lerp(x0, x, i / n), lerp(y0, y, i / n), wide, blend(r.color, white, 0.3 * k * (1 - i / n)), 1, 1.1);
    if (k < 0.98) node(g, r.icon, x, y, itemCell * zoom * lerp(1, 0.22, k), blend(green, r.color, k), '', 1.1, u * r.fps * 0.426, 1 - rush(k, 4));
  }
  if (k < 0.3) paintFrame(g, 640, 360, coreCell * zoom * (1 + 0.5 * k), green, 1 - k / 0.3, 1.12, 0);
  for (const p of pixelsOf(g.atlas, 'infinity_catalyst', 0)) g.pixel(p, 640, 360, 16 * cell, 1, 1.05 + 0.4 * k);
};
/** 停住的那一拍：不闪白，亮从正中一圈圈往外推，推到光尖以后顺着八道枝的方向接着往外走 */
export const paintOne = (g: Brush, u: number, size = 16 * bigCell, a = 1) => {
  const age = u - cue.one, front = 13 * settle(span(age, 0, 0.8), 1.7), cell = size / 16, calm = 1 - smoothstep01(span(age, 0.5, 1.05));
  g.glow(640, 360, lerp(140, 760, settle(span(age, 0, 0.9), 2)), hex('#b9a4ff'), (0.24 + 0.3 * calm) * a, 1);
  for (const r of rays) {
    const [tx, ty] = tips[r.id], long = 14;
    for (let i = 1; i <= long; i++) { const d = (r.dir[0] && r.dir[1] ? 5.5 : 7.5) + i, on = clamp01((front * 1.7 - d) / 3) * (1 - i / long) ** 1.5; if (on > 0.01) g.dot(640 + (tx + r.dir[0] * i) * cell, 360 + (ty + r.dir[1] * i) * cell, cell, r.color, 0.75 * on * a * (0.35 + 0.65 * calm), 1.1, 0.3); }
  }
  for (const p of pixelsOf(g.atlas, 'infinity_catalyst', 0)) { const d = Math.hypot(p.x, p.y) * 16, near = Math.exp(-(((d - front) / 1.8) ** 2)); g.pixel(p, 640, 360, size, a, 1.02 + 0.85 * near + 0.25 * calm); }
  if (age < 0.95) { const r = lerp(70, 520, settle(age / 0.95, 1.8)); g.ring(640, 360, r, 1 - 14 / r, white, 8, 0.34 * (1 - age / 0.95) ** 1.2 * a, 1.05, 0.5); }
};

/** 04 那一下往外炸的光丝 */
const paintRush = (g: Brush, u: number) => {
  const age = u - cue.star;
  if (age <= 0 || age > 0.9) return;
  const out = settle(age / 0.9, 2.2);
  g.glow(640, 333, 560, red, 0.34 * flash(age, 3.2));
  for (let i = 0; i < 88; i++) {
    const a = i * 2.39996, r0 = 150 + ((i * 97) % 300) + 330 * out, long = 30 + ((i * 53) % 110), c = Math.cos(a) * 1.35, s = Math.sin(a);
    for (let t = 0; t < long; t += 9) g.dot(640 + c * (r0 + t), 333 + s * (r0 + t), 3, hex('#ff8a94'), 0.65 * (t / long) * (1 - out) ** 0.8);
  }
  paintWave(g, 640, 333, age, 0.7, 70, 620, 10, red, 0.7);
};
export const paintTree = (g: Brush, u: number, view: View) => {
  if (u >= cue.one) { paintOne(g, u); return; }
  if (u >= cue.fold) { paintFold(g, u, view); return; }
  paintRush(g, u);
  g.push(640, 360, view[2], view[0], view[1]);
  paintTrunk(g, u);
  paintStar(g, u, view);
  g.pop();
};
export const singularityCells = innerCells.get(rays[4]!)!;
export const essenceCells = outerCells.get(rays[4]!)![0]!;
export { emerald, ores, reach };
