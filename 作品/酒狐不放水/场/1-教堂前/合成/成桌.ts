// 合成那一段的 12 格（纯函数）：屋子最后一压炸出四十个无尽锭，四个留着打刀，三十六个拿去打锻造台。锻造台也排一张无尽贪婪那样的 9×9（用户 12-24）：
// 真配方是三块焦黑砖、一个工具台、四个无尽块，一个无尽块拆成九个锭，摊开正好一格一个，看过去就是一张桌子：砖是台面，锭是两条腿。九个锭先并成一个无尽块，再整个并成锻造台，往下掉出画框，下一镜砸在锻冶场的地上。
import { clamp01, lerp, lerpV, mod } from '@engine/core/数学.ts';
import { flash, pop, rush, settle, span } from './缓动.ts';
import { hex, white, type Brush, type Rgb } from './笔.ts';
import { cue } from './时刻.ts';
import { paintSparks, paintWave } from './部件.ts';
import { bladeIngots, forgeRecipe, ingotsOwed, rays } from './版式.ts';

const violet = hex('#b9a4ff'), boardFill = hex('#120b20'), slotFill = hex('#1d1330'), boardLine = hex('#6b4fa8'), slotLine = hex('#4b3a78'), brickLine = hex('#8f8798');
/** 一格多宽、图标多大；整张表的正中在页面正中 */
const pitch = 74, icon = 62, middle = [640, 360] as const;
type Spot = readonly [x: number, y: number];
const hueOf = (i: number) => rays[mod(i, 8)]!.color;

// ── 炸出来的四十个锭 ──
/** 前三十六个进格子，次序照它们落格的先后；后四个打刀用，停在表的两边 */
type Ingot = { cell: Spot; at: number; cloud: Spot; hue: Rgb; spin: number };
const legs = forgeRecipe.flatMap((row, r) => [...row].flatMap((what, c) => (what === 'I' ? [{ c, r }] : [])));
const ingots: readonly Ingot[] = legs.map(({ c, r }, i) => {
  // 停在表的两边，别挡着砖；左边的填左腿，右边的填右腿
  const side = c < 4 ? -1 : 1, slot = (r - 3) * 3 + Math.abs(c - 4) - 2, out = Math.abs(c - 4) - 2, wild = (k: number) => ((i * k) % 89) / 89 - 0.5;
  return { cell: [(c - 4) * pitch, (r - 4) * pitch], at: (r < 6 ? cue.thighs + 0.05 * (r - 3) : cue.shins + 0.05 * (r - 6)) + 0.02 * out - 0.06, cloud: [side * (400 + 88 * (slot % 3) + 34 * wild(37)), -285 + 114 * Math.floor(slot / 3) + 58 * (slot % 3 === 1 ? 1 : 0) + 40 * wild(53)], hue: hueOf(c + 3 * r), spin: ((i * 53) % 100) / 100 - 0.5 };
});
const waiting: readonly Spot[] = [[-478, -150], [478, -150], [-478, 150], [478, 150]];
if (ingots.length + bladeIngots !== ingotsOwed) throw new Error('锻造台的配方和要贷的锭对不上');
/** 炸开、停在半空慢慢浮；轮到了再一头扎进自己那格 */
const flightLong = 0.34;
const looseAt = (g: Ingot, u: number): Spot => {
  const out = pop(span(u, cue.burst, cue.burst + 0.46), 0.9), k = rush(span(u, g.at - flightLong, g.at), 2.2), sway = 11 * Math.sin(u * 2.6 + 9 * g.spin);
  return [lerp(g.cloud[0] * out, g.cell[0], k), lerp(g.cloud[1] * out + sway, g.cell[1], k)];
};
const paintIngot = (g: Brush, x: number, y: number, size: number, roll: number, a: number, gain: number) => { g.push(x, y, 1, 0, 0, roll); g.icon('infinity_ingot', 0, 0, size, a, gain); g.pop(); };

// ── 那张 9×9 ──
/** 九块砖一排，从正中往两边铺，三排一排压一排；工具台占正中三格见方 */
const bricks = forgeRecipe.flatMap((row, r) => [...row].flatMap((what, c) => (what === 'B' ? [{ c, r, at: cue.bricks + 0.035 * Math.abs(c - 4) - 0.05 * (r - 1) - 0.06 }] : [])));
const landed = (u: number, at: number) => flash(u - at, 8);
/** 整张表跟着每一把料往下一沉 */
const jolt = (u: number) => [cue.bricks + 0.05, cue.station, cue.thighs, cue.shins].reduce((sum, at) => sum + flash(u - at, 9), 0);
const paintBoard = (g: Brush, u: number) => {
  const k = pop(span(u, cue.burst + 0.2, cue.burst + 0.44), 1.1), gone = span(u, cue.fuse - 0.16, cue.fuse), half = 4.5 * pitch + 10;
  if (k <= 0 || gone >= 1) return;
  g.veil((1 - gone) * clamp01(k));
  g.box(-half * k, -half * k, half * k, half * k, boardLine, 1, 1.1);
  g.box(-half * k + 4, -half * k + 4, half * k - 4, half * k - 4, boardFill, 1);
  for (let r = 0; r < 9; r++) for (let c = 0; c < 9; c++) {
    const x = (c - 4) * pitch * k, y = (r - 4) * pitch * k, h = (pitch / 2 - 2) * k;
    g.box(x - h, y - h, x + h, y + h, slotLine, 0.9);
    g.box(x - h + 2.5, y - h + 2.5, x + h - 2.5, y + h - 2.5, slotFill, 1);
  }
  g.pop();
};
/** 落稳的一格：亮框、图标 */
const paintFilled = (g: Brush, name: string, [x, y]: Spot, size: number, line: Rgb, lit: number, frame = 0) => {
  const h = size / 2 + 4;
  g.box(x - h, y - h, x + h, y + h, lerpV(line, white, 0.7 * lit), 0.85, 1 + 0.8 * lit);
  g.box(x - h + 3, y - h + 3, x + h - 3, y + h - 3, lerpV(slotFill, line, (name === 'brick_cube' ? 0.4 : 0.16) + 0.4 * lit), 1);
  g.icon(name, x, y, size * (1 + 0.14 * lit), 1, (name === 'brick_cube' ? 1.35 : 1.02) + 0.6 * lit, frame);
};

const paintRecipe = (g: Brush, u: number) => {
  // 九格一并：每三格见方往自己的正中收，变成一整块
  const fold = rush(span(u, cue.fuse - 0.2, cue.fuse), 2.4);
  const toGroup = ([x, y]: Spot): Spot => { const near = (v: number) => Math.round(v / (3 * pitch)) * 3 * pitch; return [lerp(x, near(x), fold), lerp(y, near(y), fold)]; };
  for (const b of bricks) {
    const k = span(u, b.at - 0.2, b.at), home: Spot = [(b.c - 4) * pitch, (b.r - 4) * pitch];
    if (k <= 0) continue;
    if (k < 1) { const y = lerp(-560, home[1], rush(k, 1.8)); g.beam(home[0], y, home[0], y - 170, 40, brickLine, 0.7 * k, 1, 0, 1.1); g.icon('brick_cube', home[0], y, icon * 1.1, 1, 1.2); continue; }
    paintFilled(g, 'brick_cube', toGroup(home), icon * lerp(1, 1.3, fold), brickLine, Math.max(landed(u, b.at), fold));
  }
  const s = span(u, cue.station - 0.2, cue.station);
  if (s > 0) {
    const y = lerp(-620, 0, rush(s, 1.8)), size = icon + 2 * pitch;
    if (s < 1) { g.beam(0, y, 0, y - 260, 120, hex('#c99a5b'), 0.6 * s, 1, 0, 1.1); g.icon('toolstation', 0, y, size, 1, 1.15); }
    else paintFilled(g, 'toolstation', [0, 0], size, hex('#c99a5b'), landed(u, cue.station));
  }
  ingots.forEach((q, i) => {
    if (u >= q.at) { paintFilled(g, 'infinity_ingot', toGroup(q.cell), icon * lerp(1, 1.3, fold), q.hue, Math.max(landed(u, q.at), fold)); return; }
    const [x, y] = looseAt(q, u), k = span(u, q.at - flightLong, q.at), age = u - cue.burst, size = lerp(lerp(40, 92, settle(span(age, 0, 0.3), 2)), icon, rush(k, 2));
    if (age < 0.4 || k > 0) { const [tx, ty] = looseAt(q, u - 0.07); g.beam(x, y, tx, ty, size * 0.55, q.hue, k > 0 ? 0.8 * k : 0.7 * (1 - age / 0.4), 1, 0, 1.15); }
    g.glow(x, y, size * 1.1, q.hue, 0.22);
    paintIngot(g, x, y, size, (1 - k) * (2.6 * q.spin * (1 + age)), 1, 1.02 + 0.8 * flash(age, 6) + 0.12 * Math.sin(u * 6 + i));
  });
};

// ── 并成锻造台 ──
/** 并完就是游戏里那张 3×3：三块砖、工具台、四个无尽块 */
const grid = [['brick_cube', -1, -1], ['brick_cube', 0, -1], ['brick_cube', 1, -1], ['infinity_block_cube', -1, 0], ['toolstation', 0, 0], ['infinity_block_cube', 1, 0], ['infinity_block_cube', -1, 1], ['infinity_block_cube', 1, 1]] as const;
const forgeSize = 430;
const paintFused = (g: Brush, u: number) => {
  const age = u - cue.fuse, k = rush(span(u, cue.fuse + 0.2, cue.forged), 2.6), step = 3 * pitch * lerp(1, 0.36, k), size = 3 * pitch * lerp(0.94, 0.6, k);
  g.push(0, 0, 1 + 0.05 * flash(age, 9), 0, 0, 0.5 * k * k);
  grid.forEach(([name, c, r], i) => {
    const metal = name === 'infinity_block_cube', x = c * step, y = r * step;
    g.glow(x, y, size * 0.85, metal ? hueOf(2 * i + 1) : violet, (metal ? 0.42 : 0.16) + 0.4 * flash(age, 6) + 0.4 * k);
    g.icon(name, x, y, size * (1 + 0.12 * flash(age, 8)), 1, (metal ? 1.02 : 1.3) + 0.35 * flash(age, 9) + 0.5 * k, u * 9);
  });
  g.pop();
  grid.forEach(([name, c, r], i) => { if (name === 'infinity_block_cube') paintSparks(g, c * 3 * pitch, r * 3 * pitch, age, 0.45, 16, 190, 8, hueOf(2 * i + 1), i * 4); });
};
const paintForge = (g: Brush, u: number) => {
  const age = u - cue.forged, fall = span(u, cue.drop, cue.smithy), y = -46 * settle(span(u, cue.drop - 0.16, cue.drop), 2) + 900 * rush(fall, 2), size = forgeSize * (1 + 0.24 * flash(age, 8)), stretch = 1 + 0.4 * fall;
  g.glow(0, y, 420, violet, 0.5 + 0.5 * flash(age, 5), 1);
  if (fall > 0) for (const dx of [-120, -40, 40, 120]) g.beam(dx, y, dx * 0.9, y - 620 * fall, 60, hueOf(Math.round(dx / 40) + 4), 0.5, 1, 0, 1.1);
  g.icon('toolforge', 0, y, size / stretch ** 0.5, 1, 1.1 + 0.9 * flash(age, 6), u * 9, 0, white, 0, size * stretch);
  [0, 3, 5].forEach((ray, i) => paintWave(g, 0, 0, age - 0.05 * i, 0.6, 120, 760 - 130 * i, 11, hueOf(ray), 0.75));
  for (let i = 0; i < 4; i++) paintSparks(g, 0, 0, age, 0.6, 26, 560, 10, hueOf(i * 2 + 1), i * 5);
};

/** 从炸开到掉出画框 */
export const paintTableFrom = (g: Brush, u: number) => {
  const age = u - cue.burst, done = u - cue.forged, glow = settle(span(age, 0, 0.3)) * (1 - span(u, cue.drop, cue.smithy)), kick = flash(age, 3.4) + (done > 0 ? flash(done, 3.4) : 0), rest = 0.3 + 0.7 * Math.max(1 - span(u, cue.burst + 0.3, cue.bricks), span(u, cue.fuse, cue.forged));
  g.push(middle[0], middle[1], 1 + 0.02 * jolt(u), 0, -7 * jolt(u));
  // 背后慢慢转的八色光，填料的时候收暗，免得抢了那张表
  g.push(0, 0, 1, 0, 0, 0.22 * age);
  for (let i = 0; i < 16; i++) { const a = (i / 16) * 2 * Math.PI, far = i % 2 ? 760 : 980; g.beam(0, 0, far * Math.cos(a), far * Math.sin(a), i % 2 ? 90 : 150, hueOf(i), (0.2 * rest + 0.45 * kick) * glow, 1, 0, 1); }
  g.pop();
  g.glow(0, 0, 780, violet, 0.42 * glow, 1, 460);
  g.glow(0, 0, 620, white, 0.5 * flash(age, 7), 1);
  [0, 2, 5].forEach((ray, i) => paintWave(g, 0, 0, age - 0.05 * i, 0.75, 60, 900 - 170 * i, 12, hueOf(ray), 0.75));
  for (let i = 0; i < 4; i++) paintSparks(g, 0, 0, age, 0.8, 34, 720, 11, hueOf(i * 2 + 1), i * 5);
  if (u < cue.fuse) { paintBoard(g, u); paintRecipe(g, u); } else if (u < cue.forged) paintFused(g, u); else paintForge(g, u);
  // 四把料落定的那一下，从那几格往外荡一圈
  for (const [at, y] of [[cue.bricks + 0.05, -3 * pitch], [cue.thighs, 0], [cue.shins, 3 * pitch]] as const) paintWave(g, 0, y, u - at, 0.4, 3 * pitch, 6.4 * pitch, 8, violet, 0.45);
  waiting.forEach((home, i) => {
    const out = pop(span(u, cue.burst, cue.burst + 0.42), 1.15), fall = span(u, cue.drop + 0.03 * i, cue.smithy + 0.03 * i), x = home[0] * out, y = home[1] * out + 9 * Math.sin(u * 3.2 + i * 1.7) + 760 * rush(fall, 2.1), size = 150 * lerp(0.4, 1, settle(span(age, 0, 0.26), 2));
    g.glow(x, y, 150, lerpV(hueOf(i * 2), white, 0.3), 0.36 + 0.4 * flash(age, 5));
    if (fall > 0) g.beam(x, y, x, y - 420 * fall, 70, hueOf(i * 2), 0.6, 1, 0, 1.1);
    paintIngot(g, x, y, size, 0.08 * Math.sin(u * 2.3 + i), 1, 1.05 + 0.8 * flash(age, 6));
  });
  g.pop();
};
