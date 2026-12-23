// 2D 那一镜的收尾（纯函数）：八样并成的白点炸成一颗无尽催化剂，一颗分成四排，四排各铺成十一颗，右下角的个数跟着往上跳；每排十一颗沿着横躺的 8 字跑进自己的配方格，
// 补上水晶矩阵锭和中子锭，整张配方收成一个无尽锭。配方照 Re:Avaritia 1.4.5 的 infinity_ingot。最后一帧和锻刀那边的第一帧是同一张（交料.ts），除了四个锭和底色什么都不剩。
import { clamp01, lerp, mulberry32, smoothstep01 } from '@engine/core/数学.ts';
import { handoverColor, ingotRow } from '../交料.ts';
import { hex, mixRgb, white, type Brush, type Rgb } from './笔.ts';
import { flash, pop, rush, settle, span, thud } from './缓动.ts';
import { flowSets, type Part } from './像素流.ts';
import type { Pixel } from './图集.ts';
import { center, dishes } from './版式.ts';

const [cx, cy] = center;
/** 各段的时刻（拍）：炸开、分四排、铺成十一列、起跑、跑到位、补水晶、补中子、收拢、四个锭、排成一排 */
export const last = { burst: 14, rows: 14.5, columns: 14.75, all: 15, run: 15.28, lock: 16, crystal: 16.25, neutron: 16.5, press: 16.74, ingots: 17, line: 17.34 } as const;

// ── 个数：照游戏里堆叠数的样子，白字带一格黑影，挂在右下角 ──
const glyphs: Record<string, readonly string[]> = {
  '0': ['.###.', '#...#', '#..##', '#.#.#', '##..#', '#...#', '.###.'], '1': ['..#..', '.##..', '..#..', '..#..', '..#..', '..#..', '#####'], '2': ['.###.', '#...#', '....#', '..##.', '.#...', '#...#', '#####'],
  '3': ['.###.', '#...#', '....#', '..##.', '....#', '#...#', '.###.'], '4': ['...##', '..#.#', '.#..#', '#...#', '#####', '....#', '....#'], '6': ['..##.', '.#...', '#....', '####.', '#...#', '#...#', '.###.'], '8': ['.###.', '#...#', '#...#', '.###.', '#...#', '#...#', '.###.'],
};
const digits = (text: string): readonly Pixel[] => [...text].flatMap((ch, n) => glyphs[ch]!.flatMap((row, y) => [...row].flatMap((on, x) => (on === '#' ? [{ x: (x + 0.5 + (n - text.length) * 6) / 16, y: (y - 6.5) / 16, s: 1 / 16, r: 1, g: 1, b: 1 }] : []))));
const shadowed = (g: Brush, p: Part) => { for (const q of p.list) g.px(p.x + (q.x + 1 / 16) * p.size, p.y + (q.y + 1 / 16) * p.size, (p.size / 16) * 1.02, [0.12, 0.12, 0.16]); g.pixels(p.list, p.x, p.y, p.size, { gain: 1.1 }); };

// ── 一颗 → 四排 → 四排十一列 ──
const gapX = 92, gapY = 118, starSize = 96;
/** 往两边铺，离正中第 m 列几时出来 */
export const stepAt = (m: number) => (m === 0 ? last.rows : last.columns + (m - 1) * 0.0625);
/** 第 r 排第 c 颗铺开时在哪；还没轮到它是 undefined */
const rowSpot = (r: number, c: number, u: number) => {
  const m = Math.abs(c - 5), side = Math.sign(c - 5), t0 = stepAt(m);
  if (u < t0) return undefined;
  const e = pop(span(u, t0, t0 + 0.12), 1.8), y = cy + (r - 1.5) * gapY * pop(span(u, last.rows, last.rows + 0.18), 1.5);
  return { x: cx + side * (Math.max(0, m - 1) + (m ? e : 0)) * gapX, y, size: starSize * (m ? 1 : lerp(3.2, 1.18, settle(span(u, last.rows, last.rows + 0.2)))) * (1 + 0.3 * flash(u - last.all, 7)) };
};

// ── 四张配方：九格宽、五格高 ──
const cell = 56;
const grids = [[340, 190], [940, 190], [340, 530], [940, 530]] as const;
const pattern = ['NNNNNNNNN', 'NCXXCXXCN', 'NXCCXCCXN', 'NCXXCXXCN', 'NNNNNNNNN'];
const others = pattern.flatMap((row, r) => [...row].map((ch, c) => ({ ch, c: c - 4, r: r - 2 }))).filter((q) => q.ch !== 'X');
/** 十一颗照横 8 字的走法排队：正中一颗，右边一圈，左边一圈；phase 是在 8 字上走到哪 */
const loop = [[0, 0, 0], [1, -1, 0.34], [2, -1, 0.73], [3, 0, Math.PI / 2], [2, 1, Math.PI - 0.73], [1, 1, Math.PI - 0.34], [-1, -1, Math.PI + 0.34], [-2, -1, Math.PI + 0.73], [-3, 0, Math.PI * 1.5], [-2, 1, Math.PI * 2 - 0.73], [-1, 1, Math.PI * 2 - 0.34]] as const;
const track = (phase: number) => [3 * Math.sin(phase), -1.15 * Math.sin(2 * phase)] as const;
const runner = (r: number, c: number, u: number) => {
  const from = rowSpot(r, c, Math.min(u, last.run + 0.02))!, [gx, gy] = grids[r]!, [lx, ly, phase] = loop[c]!, t = span(u, last.run + 0.01 * c, last.lock - 0.1 + 0.01 * c);
  const join = smoothstep01(span(t, 0, 0.5)), lock = smoothstep01(span(t, 0.78, 1)), [kx, ky] = track(phase - (1 - settle(t, 2)) * Math.PI * 2.6), x = gx + lerp(kx, lx, lock) * cell, y = gy + lerp(ky, ly, lock) * cell;
  return { x: lerp(from.x, x, join), y: lerp(from.y, y, join) - 40 * Math.sin(Math.PI * join) * (1 - join), size: lerp(from.size, cell * 0.98, smoothstep01(t)) * (1 + 0.5 * flash(u - last.lock, 6)), t };
};
/** 整张配方往中间收：一格格挤成锭那么大。返回缩到几成 */
const squeeze = (u: number) => lerp(1, 0.4, rush(span(u, last.press, last.ingots), 2.4));

const rand = mulberry32(711);
const dust = Array.from({ length: 210 }, () => ({ a: rand() * Math.PI * 2, at: rand(), v: 0.35 + rand() * 0.75, size: 3 + rand() * 6, hue: Math.floor(rand() * 8) }));
const sparks = Array.from({ length: 72 }, () => ({ a: rand() * Math.PI * 2, far: 0.4 + rand(), size: 8 + rand() * 12, hue: Math.floor(rand() * 8), spin: rand() * 9 }));
const hue = (i: number): Rgb => dishes[((i % 8) + 8) % 8]!.color;
const rayAngle = (i: number) => (i * Math.PI) / 4;
/** 催化剂那九帧是八色一路变白：每到一下就白一闪，马上退回八种颜色 */
const beats = [last.burst, last.rows, last.all, last.lock, last.neutron];
const starFrame = (u: number) => Math.min(8, Math.floor(9 * flash(u - beats.filter((t) => t <= u).at(-1)!, 9)));

const paintSpace = (g: Brush, u: number) => {
  const env = 1 - rush(span(u, last.press, last.ingots + 0.05), 1.6), age = u - last.burst, slow = 0.35 * age;
  g.box(-40, -40, 1320, 760, hex(handoverColor));
  if (env <= 0) return;
  // 八种颜色的星云，绕着正中慢慢转
  for (let i = 0; i < 8; i++) { const a = rayAngle(i) + slow * 0.5, r = 470 + 40 * Math.sin(u * 1.3 + i * 2); g.glow(cx + Math.cos(a) * r * 1.25, cy + Math.sin(a) * r * 0.72, 430, hue(i), (0.3 + 0.25 * flash(age % 1, 4)) * env); }
  // 星点从正中往外飞，像在往前冲；收成锭的时候全被吸过去
  const pull = rush(span(u, last.press - 0.06, last.ingots), 2);
  for (const d of dust) {
    const t = (d.at + d.v * (0.9 * age + 0.5 * (1 - flash(age, 3)))) % 1, r = 60 + 900 * t * t, x0 = cx + Math.cos(d.a + slow * 0.3) * r, y0 = cy + Math.sin(d.a + slow * 0.3) * r * 0.8, [gx, gy] = grids[(x0 < cx ? 0 : 1) + (y0 < cy ? 0 : 2)]!;
    g.px(lerp(x0, gx, pull), lerp(y0, gy, pull), d.size * (0.5 + 1.3 * t) * (1 - 0.6 * pull), mixRgb(hue(d.hue), white, 0.45), { a: Math.min(1, t * 5) * (1 - pull ** 3), gain: 1.2 });
  }
};

/** 白点炸开：八圈颜色推出去，八道长光，正中就是催化剂的图标 */
const paintBurst = (g: Brush, u: number) => {
  const age = u - last.burst;
  for (let i = 0; i < 8; i++) {
    const t = span(age, 0.022 * i, 0.5 + 0.03 * i), a = rayAngle(i), long = lerp(300, 1500, settle(age / 0.2)) * (1 - smoothstep01(span(age, 0.3, 0.62)));
    if (t < 1) g.ring(cx, cy, 90 + 940 * settle(t, 2.2), 0.9, hue(i), 16, { a: 1 - t, add: 0.35, gain: 1.2 });
    if (long > 1) g.beam(cx, cy, cx + Math.cos(a) * long, cy + Math.sin(a) * long, 130 + 160 * flash(age, 6), hue(i), 1, 1, 0.1, 1.25);
  }
  if (age < 0.8) for (const s of sparks) { const t = age / 0.8, r = 100 + 760 * s.far * settle(t, 2.4); g.px(cx + Math.cos(s.a) * r, cy + Math.sin(s.a) * r, s.size * (1 - t), mixRgb(hue(s.hue), white, 0.3), { rot: s.spin * t, gain: 1.4 }); }
  g.glow(cx, cy, 380, white, 0.55 * flash(age, 5) * (1 - smoothstep01(span(age, 0.3, 0.6))));
  if (u < last.rows) g.icon('infinity_catalyst', cx, cy, lerp(1500, 340, settle(age / 0.24, 3)) * (1 + 0.05 * thud(age - 0.22, 3, 7)) * lerp(1, 0.92, rush(span(age, 0.42, 0.5), 2)), { frame: starFrame(u), gain: 1.1 });
};

const paintStars = (g: Brush, u: number) => {
  const running = u >= last.run, frame = starFrame(u), held = u < last.press;
  if (!held) return;
  for (let r = 0; r < 4; r++) for (let c = 0; c < 11; c++) {
    const s = running ? runner(r, c, u) : rowSpot(r, c, u);
    if (!s) continue;
    const moving = running ? 1 - span(u, last.lock - 0.12, last.lock) : 0;
    if (moving > 0) for (let n = 1; n < 6; n++) { const q = runner(r, c, Math.max(last.run, u - n * 0.022)); g.icon('infinity_catalyst', q.x, q.y, q.size * (1 - n * 0.09), { flat: 0.85, tint: hue(r * 2 + n), a: 0.34 * (1 - n / 6) * moving, add: 0.8 }); }
    const born = u - stepAt(Math.abs(c - 5));
    g.icon('infinity_catalyst', s.x, s.y, s.size, { frame, flat: 0.9 * flash(born, 14), gain: 1 + 0.5 * flash(u - last.lock, 7) + 0.4 * flash(u - last.all, 7) });
  }
};

const paintGrids = (g: Brush, u: number) => {
  if (u < last.lock - 0.06 || u >= last.ingots) return;
  const k = squeeze(u), heat = rush(span(u, last.press + 0.04, last.ingots), 2), frame = starFrame(u);
  grids.forEach(([gx, gy], n) => {
    const turn = (n % 2 ? 1 : -1) * 0.1 * rush(span(u, last.press, last.ingots), 2), cos = Math.cos(turn) * k, sin = Math.sin(turn) * k, at = (c: number, r: number) => [gx + (c * cos - r * sin) * cell, gy + (c * sin + r * cos) * cell] as const;
    g.glow(gx, gy, 380 * k, mixRgb(hue(n * 2), white, 0.3), 0.42 + 0.5 * flash(u - last.lock, 4) + 0.5 * heat);
    for (let r = -2; r <= 2; r++) for (let c = -4; c <= 4; c++) {
      const t0 = last.lock - 0.04 + 0.03 * Math.hypot(c, r * 1.4), e = pop(span(u, t0, t0 + 0.12), 1.6), [x, y] = at(c, r), h = (cell / 2) * 0.96 * e * k, b = 3 * k;
      if (e <= 0) continue;
      g.box(x - h, y - h, x + h, y + h, mixRgb(hue(n * 2), white, 0.35), { a: 0.7 * (1 - heat) });
      g.box(x - h, y - h, x + h - b, y + h - b, [0.02, 0.02, 0.04], { a: 0.85 * (1 - heat) });
      g.box(x - h + b, y - h + b, x + h - b, y + h - b, [0.13, 0.12, 0.19], { a: 0.9 * (1 - heat) });
    }
    if (u >= last.press) loop.forEach(([c, r]) => { const [x, y] = at(c, r); g.icon('infinity_catalyst', x, y, cell * 0.98 * lerp(k, 0.52, heat), { frame, flat: heat, gain: 1.2 + heat }); });
    others.forEach((q, i) => {
      const crystal = q.ch === 'C', order = crystal ? Math.abs(q.c) * 0.012 : (Math.atan2(q.r, q.c) / Math.PI + 1) * 0.08, t = span(u, (crystal ? last.crystal : last.neutron) - 0.14 + order, (crystal ? last.crystal : last.neutron) + order);
      if (t <= 0) return;
      const [x, y] = at(q.c, q.r), far = 1 - settle(t, 2), age = u - ((crystal ? last.crystal : last.neutron) + order), size = cell * 0.98 * lerp(k, 0.52, heat) * lerp(1, 3.4, far) * (1 + 0.35 * flash(age, 10));
      g.icon(crystal ? 'crystal_matrix_ingot' : 'neutron_ingot', x + (x - gx) * 1.5 * far + (gx < cx ? -1 : 1) * 160 * far, y + (y - gy) * 2 * far + (gy < cy ? -1 : 1) * 120 * far, size, { rot: far * (i % 2 ? 2 : -2), frame: u * 2.5, flat: Math.max(heat, 0.8 * flash(age, 14)), gain: 1 + 0.6 * flash(age, 8) + heat });
    });
  });
};

/** 四个锭：先在各自那张配方的正中砸出来，再排成一排，停在锻刀那边接手的位置上 */
const lineOf = [0, 2, 1, 3] as const;
export const ingotSpot = (n: number, u: number) => {
  const [gx, gy] = grids[n]!, i = lineOf[n]!, t = span(u, last.line + 0.03 * i, last.line + 0.34 + 0.03 * i), e = smoothstep01(t), x1 = ingotRow.x[i]!, side = n < 2 ? -1 : 1;
  return { x: lerp(gx, x1, e), y: lerp(gy, ingotRow.y, e) + side * 26 * Math.sin(Math.PI * e), size: lerp(206, ingotRow.size, e), landed: u - (last.line + 0.34 + 0.03 * i) };
};
const paintIngots = (g: Brush, u: number) => {
  const age = u - last.ingots, quiet = 1 - smoothstep01(span(u, 17.72, 17.95));
  if (age < 0) return;
  grids.forEach(([gx, gy], n) => {
    const s = ingotSpot(n, u), lit = flash(age, 3.2) * quiet;
    if (lit > 0.004) {
      g.glow(s.x, s.y, 330, mixRgb(hue(n * 2 + 1), white, 0.35), 0.9 * lit);
      for (let i = 0; i < 8; i++) { const a = rayAngle(i) + 0.25 * age, long = 120 + 420 * settle(age / 0.3); g.beam(s.x, s.y, s.x + Math.cos(a) * long, s.y + Math.sin(a) * long, 46, hue(i), 0.8 * lit, 1, 0, 1.3); }
    }
    const t = span(age, 0, 0.55);
    if (t < 1) {
      for (let i = 0; i < 3; i++) g.ring(gx, gy, 80 + (330 - 70 * i) * settle(t, 2.4), 0.88, hue(n * 2 + i * 2), 9, { a: (1 - t) * 0.9, add: 0.6 });
      sparks.slice(n * 18, n * 18 + 18).forEach((p) => g.px(gx + Math.cos(p.a) * (90 + 290 * p.far * settle(t, 2.4)), gy + Math.sin(p.a) * (60 + 230 * p.far * settle(t, 2.4)) + 120 * t * t, p.size * (1 - t), mixRgb(hue(p.hue), white, 0.3), { rot: p.spin * t, gain: 1.3 }));
    }
    const moving = span(u, last.line, last.line + 0.05) * (1 - clamp01(s.landed / 0.12));
    if (moving > 0) for (let i = 1; i < 6; i++) { const p = ingotSpot(n, u - i * 0.02); g.icon('infinity_ingot', p.x, p.y, p.size, { flat: 0.6, tint: hue(i + n * 2), a: 0.3 * (1 - i / 6) * moving, add: 0.8 }); }
    const bump = quiet * (0.55 * flash(age, 10) + 0.1 * thud(s.landed, 3.4, 11) * (s.landed > 0 ? 1 : 0));
    g.icon('infinity_ingot', s.x, s.y, s.size * (1 + bump), { flat: (1 - span(age, 0.03, 0.12)) * 1, gain: 1 + 0.9 * flash(age, 8) * quiet });
  });
};

const counts = ['4', '12', '20', '28', '36', '44'];
const paintCount = (g: Brush, u: number) => {
  if (u >= last.press + 0.1) return;
  const m = u < last.columns ? 0 : Math.min(5, Math.floor((u - last.columns) / 0.0625) + 1);
  const big = u < last.rows ? 250 : lerp(170, 176, 1), big44: Part = { list: digits('44'), x: cx + 5 * gapX + 96, y: cy + 1.5 * gapY + 92, size: 176 };
  if (u < last.rows) { const age = u - last.burst - 0.25; if (age > 0) shadowed(g, { list: digits('1'), x: cx + 190, y: cy + 170, size: big * (1 + 0.5 * flash(age, 12)) }); return; }
  if (u < last.run) {
    const born = u - stepAt(m), right = lerp(Math.max(0, m - 1), m, settle(born / 0.06)) * gapX;
    shadowed(g, { list: digits(counts[m]!), x: cx + right + 96, y: cy + 1.5 * gapY + 92, size: 176 * (1 + (m === 5 ? 0.7 : 0.35) * flash(born, 11)) });
    return;
  }
  // 四十四拆成四个十一，各跟着自己那一排
  const fours = grids.map(([gx, gy]) => ({ list: digits('11'), x: gx + 4.5 * cell + 6, y: gy + 2.5 * cell + 20, size: 92 })), k = span(u, last.run, last.run + 0.42), gone = rush(span(u, last.press, last.press + 0.1), 2);
  if (k < 1) flowSets(g, [big44], fours, k, { burst: 0.1, late: 0.4, gain: 1.1 });
  else for (const f of fours) shadowed(g, { ...f, size: f.size * (1 - gone) });
};

export const paintIngotsFrom = (g: Brush, u: number) => {
  const calm = 1 - smoothstep01(span(u, 17.6, 17.9)), beat = (t: number, w: number) => w * flash(u - t, 7), punch = (beat(last.burst, 0.12) + beat(last.rows, 0.04) + beat(last.all, 0.09) + beat(last.lock, 0.08) + beat(last.crystal, 0.03) + beat(last.neutron, 0.03) + beat(last.ingots, 0.12)) * calm;
  const shake = (14 * thud(u - last.burst, 4.6, 5) + 7 * thud(u - last.all, 4.4, 7) + 7 * thud(u - last.lock, 4.4, 7) + 14 * thud(u - last.ingots, 4.6, 6)) * calm;
  g.push(1 + punch * 0.5, 0, cx, cy, shake * 0.3, shake * 0.4);
  paintSpace(g, u);
  g.pop();
  g.push(1 + punch, 0.012 * thud(u - last.burst, 3, 5) * calm, cx, cy, shake * 0.5, shake);
  if (u < last.burst + 0.85) paintBurst(g, u);
  paintGrids(g, u);
  if (u >= last.rows) paintStars(g, u);
  paintIngots(g, u);
  paintCount(g, u);
  g.pop();
  // 白光只闪两三帧，最亮也留得住轮廓：全片最白的一下是世界斩，这里不抢
  const lit = 0.5 * flash(u - last.burst, 17) + 0.2 * flash(u - last.all, 18) + 0.2 * flash(u - last.lock, 18) + 0.34 * flash(u - last.ingots, 17);
  g.box(0, 0, 1280, 720, white, { a: clamp01(lit * calm), add: 0.5 });
};
