// 2D 那一镜里的八样料（纯函数）：黑点 → 永恒奇点 → 水晶矩阵锭 → 终望珍珠 → 超级煲 → 基岩 → 寰宇肉丸 → 唱片残片 → 中子锭，一拍一样，最后八样一起撞回正中。
// 配方照 Re:Avaritia 1.4.5（data/avaritia/recipes）。每一步都是正中那样东西自己变过去：像素重新排队，或者圆的压扁成圆的，配料从外面进来凑齐。u 是拍，第 k 样在 u = 6 + k 做好。
import { clamp01, lerp, mulberry32, smoothstep01 } from '@engine/core/数学.ts';
import { hex, mixRgb, white, type Brush, type Rgb } from './笔.ts';
import { flash, pop, rush, settle, span, thud } from './缓动.ts';
import { flowSets, type Part } from './像素流.ts';
import { pixelsOf, type Pixel } from './图集.ts';
import { center, coreSize, dishes } from './版式.ts';
import { firstDish, hitAt, paintBadge, paintCamera, paintSlam, paintSlots, paintWall, soupFrame, wallSpot, wallTurn } from './底盘.ts';

const [cx, cy] = center;
const icon = (g: Brush, name: string, x: number, y: number, size: number, frame = 0): Part => ({ list: pixelsOf(g.atlas, name, frame), x, y, size });
const core = (g: Brush, k: number): Part => icon(g, dishes[k]!.icon, cx, cy, coreSize);
const rand = mulberry32(145);
const jitter = Array.from({ length: 256 }, () => [rand(), rand(), rand(), rand()] as const);
/** 第 k 样怎么变成下一样：u 是那一镜的拍，x 是这一拍走到几成 */
type Step = (g: Brush, u: number, x: number) => void;
/** 从外面飞进来：from 出发、to 落脚，k 走到几成，后面拖几个影子 */
const fly = (g: Brush, name: string, from: readonly [number, number], to: readonly [number, number], size: readonly [number, number], k: number, spin = 0, glow?: Rgb) => {
  const e = settle(k, 2.2), at = (q: number) => [lerp(from[0], to[0], q), lerp(from[1], to[1], q)] as const;
  if (glow && k < 1) for (let n = 1; n < 5; n++) { const q = settle(k - n * 0.05, 2.2), [x, y] = at(q); if (k > n * 0.05) g.icon(name, x, y, lerp(size[0], size[1], q), { a: 0.28 * (1 - n / 5), flat: 0.8, tint: glow, add: 0.8, rot: spin * (1 - q) }); }
  const [x, y] = at(e);
  g.icon(name, x, y, lerp(size[0], size[1], e), { rot: spin * (1 - e) });
};

// ── 永恒奇点 → 水晶矩阵锭：四格钻石晶格夹两颗下界之星 ──
const latticeCell = 116;
const toCrystal: Step = (g, _u, x) => {
  const stars = [-0.5, 0.5].map((r) => icon(g, 'nether_star', cx, cy + r * latticeCell, 104));
  const merge = span(x, 0.85, 1), spots = [[-1, -0.5], [1, -0.5], [1, 0.5], [-1, 0.5]] as const;
  if (merge > 0) { flowSets(g, [...stars, ...spots.map(([c, r]) => icon(g, 'diamond_lattice', cx + c * latticeCell, cy + r * latticeCell, 104))], [core(g, 1)], merge, { burst: 0.12, late: 0.15, gain: 1 + merge }); return; }
  // 前面小半拍奇点还在正中，钻石先飞着
  if (x >= 0.42 && x < 0.62) flowSets(g, [core(g, 0)], stars, span(x, 0.42, 0.6), { swirl: 2.6, burst: 0.35, late: 0.4 });
  if (x >= 0.62) stars.forEach((s) => g.icon('nether_star', s.x, s.y, s.size * (1 + 0.2 * thud(x - 0.62, 3, 7)), { gain: 1.25 }));
  spots.forEach(([c, r], n) => {
    const x0 = cx + c * latticeCell, y0 = cy + r * latticeCell, land = 0.54 + n * 0.035, shut = land + 0.14;
    if (x < shut) for (let i = 0; i < 5; i++) {
      const [dx, dy] = [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]][i]!, k = span(x, land - 0.3 + i * 0.012, land + i * 0.012), close = rush(span(x, shut - 0.08, shut), 2), d = 30 * (1 - close);
      if (k > 0) fly(g, i < 4 ? 'diamond' : 'netherite_scrap', [cx + c * 820 + dx * 160 + dy * 60, cy + r * 1100 + dy * 130], [x0 + dx! * d, y0 + dy! * d], [300, 50], k, 5 * (c as number), hex('#6ff4ee'));
    } else {
      const age = x - shut;
      g.icon('diamond_lattice', x0, y0, 104 * (1 + 0.45 * flash(age, 14)), { flat: 1 - span(age, 0.02, 0.07), gain: 1 + flash(age, 9) });
    }
  });
};

// ── 水晶矩阵锭 → 终望珍珠：锭里的星光拉出来当中心，末影珍珠和末地石一圈圈长成九乘九，它本来就是颗大珍珠的样子 ──
const pearlRows = ['   EEE   ', ' EEPPPEE ', ' EPPPPPE ', 'EPPPNPPPE', 'EPPNSNPPE', 'EPPPNPPPE', ' EPPPPPE ', ' EEPPPEE ', '   EEE   '];
const pearlCells = pearlRows.flatMap((row, r) => [...row].map((ch, c) => ({ ch, c: c - 4, r: r - 4 }))).filter((q) => q.ch !== ' ' && q.ch !== 'S').sort((a, b) => Math.hypot(a.c, a.r) - Math.hypot(b.c, b.r));
const cellNames: Record<string, string> = { E: 'end_stone_cube', P: 'ender_pearl', N: 'neutron_ingot' };
const toPearl: Step = (g, _u, x) => {
  // 镜头一路往后退：一格从 150 像素缩到 32，九格正好是一颗珍珠的大小
  const cell = 190 * (32 / 190) ** smoothstep01(span(x, 0.48, 0.97)), heat = rush(span(x, 0.88, 1), 2), turn = 0.5 * rush(span(x, 0.76, 1), 2);
  g.push(1, turn);
  for (const [i, q] of [...pearlCells.entries()].reverse()) {
    const d = Math.hypot(q.c, q.r), t0 = 0.45 + 0.068 * d + 0.02 * jitter[i]![0], k = span(x, t0, t0 + 0.13);
    if (k <= 0) continue;
    const e = pop(k, 1.4), far = lerp(2.3, 1, settle(k, 2.4));
    g.icon(cellNames[q.ch]!, cx + q.c * cell * far, cy + q.r * cell * far, cell * 1.02 * e * lerp(2.6, 1, settle(k, 2.4)), { flat: heat, gain: 1 + 0.6 * heat, rot: (1 - settle(k)) * 3 });
  }
  g.pop();
  if (x < 0.56) flowSets(g, [core(g, 1)], [icon(g, 'nether_star', cx, cy, cell)], span(x, 0.42, 0.55), { swirl: 1.2, burst: 0.2 });
  else g.icon('nether_star', cx, cy, cell * 1.05, { gain: 1.2 + heat, flat: heat });
};

// ── 终望珍珠 → 超级煲：珍珠化成一口锅，二十来样吃的往锅口里掉 ──
export const foods = ['wheat', 'carrot', 'potato', 'beetroot', 'apple', 'melon_slice', 'cactus_cube', 'red_mushroom', 'brown_mushroom', 'pumpkin_cube', 'sugar_cane', 'cocoa_beans', 'golden_carrot', 'golden_apple', 'glistering_melon_slice', 'sweet_berries', 'honey_bottle', 'kelp', 'chorus_fruit', 'poisonous_potato', 'bamboo', 'nether_wart', 'crimson_fungus', 'warped_fungus', 'sea_pickle', 'pitcher_pod'];
const mouth = [cx, cy - 0.19 * coreSize] as const;
/** 第 i 样吃的几时掉进锅里（这一拍走到几成） */
export const fallOf = (i: number) => 0.58 + (0.35 * i) / foods.length;
const paintSoup = (g: Brush, u: number, x: number, full: number, look: { gain?: number } = {}) => g.icon('stew_overlay', cx, cy + (1 - full) * -0.19 * coreSize, coreSize, { frame: soupFrame(u), sx: full, sy: full, gain: look.gain ?? 1.2, a: full > 0 ? 1 : 0, rot: 0.02 * thud(x, 3, 5) });
const toStew: Step = (g, u, x) => {
  const swap = span(x, 0.42, 0.57);
  if (swap > 0 && swap < 1) flowSets(g, [core(g, 2)], [icon(g, 'ultimate_stew', cx, cy, coreSize)], swap, { swirl: 0.7, burst: 0.12, late: 0.25 });
  let bump = 0, eaten = 0;
  foods.forEach((_, i) => { bump += thud(x - fallOf(i), 4, 16); if (x > fallOf(i)) eaten++; });
  // 每掉进去一样，锅沉一下
  const sy = 1 - 0.02 * bump;
  if (swap >= 1) { g.icon('ultimate_stew', cx, cy + (coreSize * (1 - sy)) / 2, coreSize, { sy, sx: 2 - sy }); paintSoup(g, u, x, clamp01(eaten / 9), { gain: 1.1 + 0.5 * clamp01(bump) }); }
  foods.forEach((name, i) => {
    const t1 = fallOf(i), k = span(x, t1 - 0.26, t1), [a, b, c] = jitter[i + 20]!;
    if (k > 0 && k < 1) {
      const x0 = cx + (a - 0.5) * 1180, y0 = -120 - 60 * b, e = rush(k, 1.5), px = lerp(x0, mouth[0] + (c - 0.5) * 80, e), py = lerp(y0, mouth[1], k * k * 0.7 + k * 0.3) - 60 * Math.sin(Math.PI * k), size = lerp(132, 46, e);
      for (let n = 1; n < 4; n++) g.icon(name, px - (n * (mouth[0] - x0)) / 30, py - n * 22 * k, size, { a: 0.16, rot: (a - 0.5) * 9 * k, add: 0.5 });
      g.icon(name, px, py, size, { rot: (a - 0.5) * 9 * k });
    }
    const age = x - t1;
    if (age > 0 && age < 0.16) for (let n = 0; n < 4; n++) { const s = (n - 1.5) * 0.7 + (b - 0.5); g.px(mouth[0] + s * 900 * age, mouth[1] - 700 * age * (0.6 + c * 0.6) + 3600 * age * age, 13 * (1 - age / 0.16), mixRgb(hex('#ffe14f'), hex('#ff7a3c'), a), { gain: 1.2 }); }
  });
  // 离镜头最近的几样，又大又快地从眼前掉过去
  for (let i = 0; i < 7; i++) { const [a, b, c] = jitter[i + 60]!, k = span(x, 0.2 + 0.5 * b, 0.52 + 0.5 * b), side = i % 2 ? 1 : -1; if (k > 0 && k < 1) g.icon(foods[(i * 5) % foods.length]!, cx + side * (400 + 230 * a), lerp(-220, 960, k), 230 + 90 * c, { rot: (a - 0.5) * 5 * (k + 0.4), tint: [0.8, 0.74, 0.6] }); }
};

// ── 超级煲 → 基岩：锅正滚着，一块基岩从镜头这边砸进去 ──
const toBedrock: Step = (g, u, x) => {
  const boil = span(x, 0.1, 0.7), shiver = 5 * boil * Math.sin(u * 150), k = rush(span(x, 0.8, 1), 1.9);
  if (x > 0.12) {
    g.icon('ultimate_stew', cx + shiver, cy, coreSize * (1 + 0.02 * boil * Math.sin(u * 60)));
    g.icon('stew_overlay', cx + shiver, cy, coreSize, { frame: soupFrame(u), gain: 1.35 + 0.4 * boil });
  }
  for (let i = 0; i < 22; i++) {
    const [a, b, c, d] = jitter[i + 80]!, t = (x * 1.9 + a) % 1, r = (10 + 20 * b) * Math.sin(Math.PI * Math.min(1, t * 1.15));
    if (x * 1.9 + a < 0.4 || t > 0.86) continue;
    g.disc(mouth[0] + (c - 0.5) * 150 + 26 * Math.sin(t * 7 + d * 6), mouth[1] - 250 * t - 6, r, mixRgb(hex('#fff2b0'), hex('#ff9a3c'), d), 6, { a: 0.9 * (1 - t), gain: 1.1 });
  }
  // 落下来的影子先到
  g.disc(cx, cy, 230 * smoothstep01(span(x, 0.35, 0.95)), [0, 0, 0], 12, { a: 0.55 * span(x, 0.35, 0.9) });
  // 第 23 小节末那一下多出来的底鼓：巨大的一块先压进画面顶上，悬着；最后几帧才砸下去
  const enter = settle(span(x, 0.4, 0.5), 3);
  if (enter > 0) {
    const size = lerp(1560, coreSize * 1.14, k), y = lerp(lerp(-1500, -474 + 26 * span(x, 0.5, 0.82), enter) + 16 * thud(x - 0.5, 4, 8), cy, k);
    for (let i = 0; i < 14 && k > 0; i++) { const [a, b] = jitter[i + 110]!; g.beam(cx + (a - 0.5) * size * 0.8, y - 500 - 500 * b, cx + (a - 0.5) * size * 0.8, y, 12 + 22 * b, hex('#ffd9a0'), 0.55 * k, 0, 1); }
    g.icon('bedrock_cube', cx, y, size, { rot: 0.12 * (1 - k) });
  }
};

// ── 基岩 → 寰宇肉丸：这一砸把十二样肉都震了起来，基岩缩成一粒中子，肉一块块裹上去 ──
const meats = ['porkchop', 'beef', 'mutton', 'cod', 'salmon', 'tropical_fish', 'pufferfish', 'rabbit', 'chicken', 'rotten_flesh', 'spider_eye', 'egg'];
const meatSpot = (i: number) => { const a = (i / 12) * Math.PI * 2 + 0.3, r = i % 2 ? 92 : 58; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.94] as const; };
const toMeatballs: Step = (g, _u, x) => {
  // 上一拍那口锅被砸得四散
  const pot = pixelsOf(g.atlas, 'stew');
  if (x < 0.55) for (const [n, p] of pot.entries()) {
    if (n % 2) continue;
    const [a, b] = jitter[n % 256]!, t = x / 0.55, out = 1 + (2.6 + 3.4 * a) * settle(t, 2);
    g.px(cx + p.x * coreSize * out, cy + p.y * coreSize * out * 0.8 - 300 * t * b + 760 * t * t, 18 * (1 - 0.6 * t), [p.r, p.g, p.b], { rot: (a - 0.5) * 12 * t });
  }
  for (let i = 0; i < 18; i++) { const [a, b, c] = jitter[i + 130]!, t = span(x, 0.02 + 0.1 * c, 0.6 + 0.1 * c); if (t > 0 && t < 1) g.px(1280 * a + 80 * (b - 0.5) * t, 740 - (560 + 500 * b) * 4 * t * (1 - t) * 0.5, 26 * (1 - t * 0.6), mixRgb(hex('#ffcf4a'), hex('#ff5a14'), t), { gain: 1.4 }); }
  const shrink = span(x, 0.42, 0.58), wrap = span(x, 0.86, 1);
  const nugget = icon(g, 'neutron_nugget', cx, cy, 150);
  if (shrink > 0 && shrink < 1) flowSets(g, [core(g, 4)], [nugget], shrink, { burst: -0.2, late: 0.2 });
  else if (shrink >= 1 && wrap <= 0) g.icon('neutron_nugget', cx, cy, 150 * (1 + 0.2 * thud(x - 0.58, 3, 8)));
  if (wrap > 0) { flowSets(g, meats.map((m, i) => icon(g, m, ...meatSpot(i), 124)), [core(g, 5)], wrap, { swirl: 0.8, burst: 0.08, late: 0.2, gain: 1 + 0.6 * wrap }); return; }
  meats.forEach((name, i) => {
    const [a, b] = jitter[i + 160]!, ring = ((i * 5) % 12) * (Math.PI / 6) + 0.2, x0 = cx + Math.cos(ring) * 440, up = span(x, 0.02 + 0.06 * a, 0.5), top = cy + Math.sin(ring) * 236, land = 0.64 + 0.016 * i, k = rush(span(x, land - 0.24, land), 1.8), [tx, ty] = meatSpot(i);
    if (up <= 0) return;
    const y0 = lerp(860, top, settle(up, 2)), px = lerp(x0, tx, k), py = lerp(y0, ty, k), size = lerp(170 + 50 * b, 124, k) * (1 + 0.2 * thud(x - land, 3, 9));
    if (k > 0 && k < 1) for (let n = 1; n < 4; n++) { const q = rush(span(x - n * 0.012, land - 0.24, land), 1.8); g.icon(name, lerp(x0, tx, q), lerp(y0, ty, q), size, { a: 0.2, flat: 0.6, tint: hex('#ff8a7a'), add: 0.6 }); }
    g.icon(name, px, py, size, { rot: (1 - k) * (b - 0.5) * 7 * (0.3 + up) });
  });
};

// ── 寰宇肉丸 → 唱片残片：肉丸拍扁成一张唱片，四撮中子从四面撞上来，唱片裂成四瓣 ──
const noteShape = ['...##', '...#.#', '...#.#', '...#', '.###', '####', '.##'];
const paintNote = (g: Brush, x: number, y: number, s: number, c: Rgb, a: number) => noteShape.forEach((row, r) => [...row].forEach((ch, i) => { if (ch === '#') g.box(x + i * s, y + r * s, x + (i + 1) * s + 0.4, y + (r + 1) * s + 0.4, c, { a, gain: 1.2 }); }));
const discSize = 330;
const quarters = (g: Brush, open: number): Part[] => ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([sx, sy]) => ({ list: pixelsOf(g.atlas, 'music_disc_mellohi').filter((p: Pixel) => p.x < 0 === sx < 0 && p.y < 0 === sy < 0), x: cx + sx * 66 * open, y: cy + sy * 44 * open, size: discSize }));
const toFragment: Step = (g, u, x) => {
  const press = span(x, 0.42, 0.55), strike = 0.77, open = settle(span(x, strike, strike + 0.09), 2), join = span(x, 0.87, 1);
  // 音符盒跟着歌一跳一跳
  for (let i = 0; i < 7; i++) { const [a, b, c] = jitter[i + 180]!, t = span(x, 0.42 + 0.26 * a, 0.98); if (t > 0) paintNote(g, cx + (b - 0.5) * 560 + 24 * Math.sin(t * 6 + i), cy - 40 - 330 * t - 60 * c, 9, dishes[i % 8]!.color, 1 - t * t); }
  if (join > 0) { flowSets(g, quarters(g, open), [core(g, 6)], join, { swirl: 0.5, late: 0.2, gain: 1 + 0.6 * join }); return; }
  if (press < 1) flowSets(g, [core(g, 5)], [icon(g, 'music_disc_mellohi', cx, cy, discSize)], press, { late: 0.15, swirl: 0.3 });
  else for (const q of quarters(g, open)) g.pixels(q.list, q.x, q.y + 7 * Math.sin(u * Math.PI * 8) * (1 - open), q.size, { gain: 1 + 1.2 * flash(x - strike, 9) });
  ([[0, -1], [1, 0], [0, 1], [-1, 0]] as const).forEach(([sx, sy], i) => {
    const come = span(x, 0.4 + 0.03 * i, 0.6 + 0.03 * i), hit = rush(span(x, 0.7, strike), 2), d = lerp(lerp(860, 205, settle(come, 2.4)), 0, hit);
    if (come > 0 && hit < 1) { g.glow(cx + sx * d, cy + sy * d, 110, hex('#ff8ad0'), 0.4); g.icon('neutron_pile', cx + sx * d, cy + sy * d, 128, { rot: (1 - come) * 4 }); }
  });
  if (x > strike) g.ring(cx, cy, 60 + 420 * settle(span(x, strike, strike + 0.22), 2), 0.88, white, 12, { a: 1 - span(x, strike, strike + 0.22), add: 0.8 });
};

// ── 唱片残片 → 中子锭：残片染成中子的颜色碎成九撮，墙上的中子收集器再吐七十二撮，八十一撮并成九粒，九粒并成一锭 ──
const neutronGrey = hex('#9a93b8');
let dyed: readonly Pixel[] | undefined;
const dyedFragment = (g: Brush) => (dyed ??= pixelsOf(g.atlas, 'record_fragment').map((p) => { const [r, gr, b] = mixRgb([p.r, p.g, p.b], neutronGrey, 0.78); return { ...p, r, g: gr, b }; }));
const toNeutron: Step = (g, u, x) => {
  const { zoom, roll } = wallTurn(u), cell = 42, wide = 118, join = span(x, 0.86, 1), c = Math.cos(roll) * zoom, s = Math.sin(roll) * zoom;
  const nuggetSpot = (n: number) => [cx + ((n % 3) - 1) * wide, cy + (Math.floor(n / 3) - 1) * wide] as const;
  if (join > 0) { flowSets(g, Array.from({ length: 9 }, (_, n) => icon(g, 'neutron_nugget', ...nuggetSpot(n), 128)), [core(g, 7)], join, { late: 0.15, burst: 0.06, gain: 1 + 0.8 * join }); return; }
  // 残片先染成中子的灰紫，再碎成正中那九撮
  const dye = span(x, 0.27, 0.38), middle = Array.from({ length: 9 }, (_, n) => icon(g, 'neutron_pile', cx + ((n % 3) - 1) * cell, cy + (Math.floor(n / 3) - 1) * cell, 50));
  if (x < 0.38 && dye > 0) g.icon('record_fragment', cx, cy, coreSize * 1.12, { flat: 0.78 * dye, tint: mixRgb(white, neutronGrey, dye) });
  else if (x >= 0.38 && x < 0.52) flowSets(g, [{ list: dyedFragment(g), x: cx, y: cy, size: coreSize * 1.12 }], middle, span(x, 0.38, 0.52), { burst: 0.14, late: 0.25 });
  let id = 0;
  for (let j = -4; j < 4; j++) for (let i = -6; i < 6; i++, id++) {
    if (id % 12 === 11 || id >= 88) continue;
    const n = id - Math.floor(id / 12), slot = (n * 37) % 81, col = slot % 9, row = Math.floor(slot / 9), block = Math.floor(row / 3) * 3 + Math.floor(col / 3);
    // 正中那九撮是残片碎出来的，其余从墙上飞来
    const own = block === 4, [wx, wy] = wallSpot(i, j), x0 = cx + (wx - cx) * c - (wy + 26 - cy) * s, y0 = cy + (wx - cx) * s + (wy + 26 - cy) * c, t0 = 0.18 + 0.12 * jitter[n]![0], k = own ? (x < 0.52 ? 0 : 1) : span(x, t0, t0 + 0.28), shut = 0.62 + 0.01 * block, close = rush(span(x, shut, shut + 0.09), 2), [bx, by] = nuggetSpot(block);
    if (k <= 0 || close >= 1) continue;
    const tx = lerp(cx + (col - 4) * cell, bx, close), ty = lerp(cy + (row - 4) * cell, by, close);
    if (k < 0.3) g.glow(x0, y0, 70, hex('#d8c4ff'), 0.7 * (1 - k / 0.3));
    fly(g, 'neutron_pile', [x0, y0], [tx, ty], [92, 50], k, 0, hex('#bfa0ff'));
  }
  for (let n = 0; n < 9; n++) { const age = x - (0.62 + 0.01 * n + 0.09), [bx, by] = nuggetSpot(n); if (age > 0) { g.glow(bx, by, 110, hex('#c08bff'), 0.8 * flash(age, 10)); g.icon('neutron_nugget', bx, by, 128 * (1 + 0.5 * flash(age, 13)), { flat: 1 - span(age, 0.02, 0.07), gain: 1 + flash(age, 9) }); } }
};

// ── 八样一起撞回正中 ──
const toOne: Step = (g, u, x) => {
  const melt = span(x, 0.36, 0.54), seed = pixelsOf(g.atlas, 'infinity_catalyst').filter((p) => Math.hypot(p.x, p.y) < 0.2);
  let got = 0, last = 9;
  for (let i = 0; i < 8; i++) { const age = u - hitAt(i); if (age >= 0) { got++; last = Math.min(last, age); } }
  const size = 250 * (1 + 0.1 * got) * (1 + 0.24 * flash(last, 16)) * (1 - rush(span(x, 0.93, 0.995), 2));
  dishes.forEach((d, i) => { const age = u - hitAt(i); if (age < 0) return; const [sx, sy] = d.slot, a = Math.atan2(sy - cy, sx - cx) + 0.4 * x, long = (180 + 420 * flash(age, 5)) * (1 - span(x, 0.92, 1)); g.beam(cx, cy, cx + Math.cos(a) * long, cy + Math.sin(a) * long, 60, d.color, 1, 1, 0, 1.4); g.ring(cx, cy, 60 + 330 * settle(age / 0.25, 2), 0.9, d.color, 10, { a: 0.8 * (1 - clamp01(age / 0.25)), add: 0.8 }); });
  if (got) g.glow(cx, cy, (90 + 42 * got) * (1 - 0.85 * rush(span(x, 0.9, 1), 1.5)), white, 0.35 + 0.07 * got);
  if (melt < 1) flowSets(g, [core(g, 7)], [{ list: seed, x: cx, y: cy, size: 250 }], melt, { swirl: 1.6, gain: 1 + melt });
  else g.pixels(seed, cx, cy, size, { gain: 1.3 + 0.1 * got });
};

/** 八步，各自站稳多久才开始变（这一拍的几成）；early 是站着的时候配料已经在往里飞的那几步 */
const steps: readonly { run: Step; hold: number; early?: true }[] = [
  { run: toCrystal, hold: 0.42, early: true }, { run: toPearl, hold: 0.42 }, { run: toStew, hold: 0.42, early: true }, { run: toBedrock, hold: 0.12 },
  { run: toMeatballs, hold: 0.42, early: true }, { run: toFragment, hold: 0.42 }, { run: toNeutron, hold: 0.27, early: true }, { run: toOne, hold: 0.36 },
];
/** 音符盒搭的音柱，上下两排，只在做唱片那一拍冒出来 */
const paintBars = (g: Brush, u: number, x: number) => {
  const tint = mixRgb(hex('#ff6fc0'), white, 0.2), cell = 64;
  for (let i = -10; i < 10; i++) {
    const late = 0.012 * Math.abs(i), up = pop(span(x, 0.26 + late, 0.46 + late), 2) * (1 - rush(span(x, 0.9, 1), 2)), tall = (90 + 110 * Math.abs(Math.sin(i * 1.7 + u * 9)) + 60 * flash((x * 4) % 1, 3)) * up;
    for (let y = 0; y < tall; y += cell) for (const at of [752 - tall + y, -32 + tall - y]) g.icon('note_block', cx + (i + 0.5) * cell, at, 63, { tint });
  }
};
export const paintDishes = (g: Brush, u: number) => {
  const k = Math.min(7, Math.floor(u - firstDish)), x = u - firstDish - k;
  g.box(0, 0, 1280, 720, hex('#04040c'));
  paintCamera(g, u, 0.6);
  paintWall(g, u);
  g.pop();
  g.shade([0, 0, 0], 0.62, 0.4);
  paintCamera(g, u, 0.85);
  if (k === 5) paintBars(g, u, x);
  paintBadge(g, u);
  paintSlots(g, u);
  g.pop();
  paintCamera(g, u, 1);
  // 正中：上一样落定以后站小半拍，让人看清，再变成下一样；配料这时候已经在往里飞
  const { run, hold, early } = steps[k]!;
  paintSlam(g, u, k, x, x < hold);
  if (x >= hold || early) run(g, u, x);
  g.pop();
  // 砸下来那一下，整个画面被那样料的颜色照亮
  g.box(0, 0, 1280, 720, mixRgb(dishes[k]!.color, white, 0.35), { a: (k === 4 || k === 0 ? 0.5 : 0.28) * flash(x, 16), add: 1 });
};
