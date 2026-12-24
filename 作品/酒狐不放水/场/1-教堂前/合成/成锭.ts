// 合成那一段的 11、12 格（纯函数）：收成的那颗催化剂往后退，原来是整屏一张无尽之锭配方的正中一格，料一圈圈踩着拍拍满。
// 整张配方往四边翻开，成了一间六面都是料的屋子，镜头在里头；屋子拧着往里连压三下，砸成四个锭。锭排开、挨个亮一下，一起往下掉出画框，下一镜砸在锻冶场的砧面上。
import { clamp01, lerp, lerpV, mod } from '@engine/core/数学.ts';
import { flash, pop, rush, settle, span } from './缓动.ts';
import { hex, shape, white, type Brush, type Rgb } from './笔.ts';
import { cue, hopAt, pressAt, ringAt } from './时刻.ts';
import { paintSparks, paintWave } from './部件.ts';
import { track } from './镜头.ts';
import { bigCell, paintOne } from './合成树.ts';
import { ingotRecipe, rays } from './版式.ts';

// ── 一格料 ──
/** 一格 128、图标 112（一粒像素 7）：九列五排正好铺满一屏 */
const pitch = 128, icon = 112;
type Cell = { x: number; y: number; c: number; r: number; name: string; ring: number; line: Rgb; hue: Rgb; at: number };
const cellFill = hex('#150d24'), crystalLine = hex('#4fb3b0'), neutronLine = hex('#8a84a0'), violet = hex('#b9a4ff');
const cells: readonly Cell[] = ingotRecipe.flatMap((row, r) => [...row].map((what, c) => {
  const i = c - 4, j = r - 2, ring = Math.max(Math.abs(i), Math.abs(j)), hue = rays[mod(c + 3 * r, 8)]!.color;
  return { x: i * pitch, y: j * pitch, c, r, ring, hue, name: what === 'X' ? 'infinity_catalyst' : what === 'C' ? 'crystal_matrix_ingot' : 'neutron_ingot', line: what === 'X' ? lerpV(hue, white, 0.25) : what === 'C' ? crystalLine : neutronLine, at: ringAt[ring]! + (ring ? 0.13 * mod(Math.atan2(j, i) / (2 * Math.PI) + 0.25, 1) : 0) };
}));
const frameOf = (name: string, u: number) => (name === 'neutron_ingot' ? u * 2.5 : 0);
/** 一格：框、深底、图标。横轴、竖轴是一格宽、一格高在页面上的方向；heat 越大越烧成一块亮料 */
const paintCell = (g: Brush, cell: Cell, u: number, x: number, y: number, ax: number, ay: number, bx: number, by: number, light: number, heat = 0, a = 1) => {
  const s = g.atlas.sprites[cell.name]!, v = s.y + mod(Math.floor(frameOf(cell.name, u)), s.frames) * s.size, k = icon / pitch, hot = lerpV(cell.hue, white, 0.6 * heat * heat), burn = heat ** 3;
  g.quad(x, y, ax * 0.97, ay * 0.97, bx * 0.97, by * 0.97, shape.solid, 0, 0, 0, 0, 0, lerpV(cell.line, hot, heat), a, light * (1 + 0.4 * heat), 0, 0);
  g.quad(x, y, ax * 0.91, ay * 0.91, bx * 0.91, by * 0.91, shape.solid, 0, 0, 0, 0, 0, lerpV(cellFill, hot, burn), a, 1, 0, 0);
  g.quad(x, y, ax * k, ay * k, bx * k, by * k, shape.sprite, 0, s.x, v, s.x + s.size, v + s.size, lerpV(white, hot, burn), a, light * 1.05 * (1 + 0.5 * heat), 0, 0.9 * burn);
};

// ── 11 整屏一张配方 ──
/** 接上停住的那一拍：图标一粒 24 像素，退到一粒 7 像素。每拍满一圈画面刚好装下那一圈 */
const zoomOut = track([[cue.away, Math.log(bigCell / 7), 0], [ringAt[1], Math.log(1.85)], [ringAt[2], Math.log(1.14)], [ringAt[3], Math.log(1.03)], [cue.open, 0, 0]]);
const paintSheet = (g: Brush, u: number) => {
  const kick = ringAt.slice(1).reduce((sum, at) => sum + flash(u - at - 0.02, 9), 0), zoom = Math.exp(zoomOut(u)) * (1 + 0.035 * kick) * (1 + 0.05 * rush(span(u, cue.open - 0.22, cue.open), 2));
  g.glow(640, 360, lerp(520, 900, span(u, cue.away, ringAt[3])), violet, 0.3 + 0.25 * kick, 1, 620);
  if (u < cue.away + 0.3) paintOne(g, u, 16 * 7 * zoom, 1 - span(u, cue.away, cue.away + 0.24));
  g.push(640, 360, zoom);
  for (const cell of cells) {
    const age = u - cell.at, fresh = flash(age, 6);
    if (age < 0 && cell.ring) continue;
    const size = pitch * (1 + 0.16 * flash(age, 9)), show = cell.ring ? 1 : span(u, cue.away + 0.02, cue.away + 0.2);
    paintCell(g, cell, u, cell.x, cell.y, size, 0, 0, size, 1.02 + 1.1 * fresh * (cell.ring ? 1 : 0), 0, show);
  }
  // 正中那颗从停住的那一拍一直亮着，不跟着格子淡进来
  if (u < cue.away + 0.3) g.icon('infinity_catalyst', 0, 0, icon, 1, 1.05 + 0.2 * (1 - span(u, cue.away, cue.away + 0.3)));
  // 还在路上的：从镜头这边往格子里拍，越近越小
  for (const cell of cells) {
    const k = span(u, cell.at - 0.24, cell.at), e = rush(k, 1.7);
    if (!cell.ring || k <= 0 || k >= 1) continue;
    const out = lerp(2.3, 1, e), size = icon * lerp(2.1, 1, e), x = cell.x * out, y = cell.y * out, back = lerp(2.3, 1, rush(clamp01(k - 0.3), 1.7));
    g.beam(x, y, cell.x * back, cell.y * back, size * 0.7, cell.line, 0.5 * k, 1, 0, 1.1);
    g.icon(cell.name, x, y, size, 0.35 + 0.65 * k, 1.25, frameOf(cell.name, u));
  }
  g.pop();
  for (let ring = 1; ring < ringAt.length; ring++) paintWave(g, 640, 360, u - ringAt[ring]! - 0.03, 0.55, (ring + 0.4) * pitch * zoom, (ring + 2.4) * pitch * zoom, 8, rays[ring * 2 - 1]!.color, 0.5);
};

// ── 翻开成一间屋子，拧着往里压 ──
/** 眼睛离那张配方多远（页面像素）：越小透视越冲 */
const eye = 620, halfWide = 4.5 * pitch, halfHigh = 2.5 * pitch;
/** 屋子还剩多大：每一下都是先慢后快，压到一拍上 */
const roomAt = (u: number) => 1 - 0.36 * rush(span(u, pressAt[0] - 0.26, pressAt[0]), 3) - 0.31 * rush(span(u, pressAt[1] - 0.19, pressAt[1]), 3) - 0.33 * rush(span(u, pressAt[2] - 0.2, pressAt[2]), 2.4);
const pressed = (u: number, decay: number) => pressAt.reduce((sum, at) => sum + flash(u - at, decay), 0);
const twistAt = (u: number) => -0.07 * settle(span(u, cue.open, cue.open + 0.5), 2) + pressAt.reduce((sum, at, i) => sum + [0.2, 0.3, 0.55][i]! * rush(span(u, at - 0.24, at), 3), 0);
type Placed = { cell: Cell; /** 接出来的那张：翻到底了才露出来 */ far: boolean; z: number; x: number; y: number; ax: number; ay: number; bx: number; by: number };
const paintRoom = (g: Brush, u: number) => {
  const turn = (Math.PI / 2) * settle(span(u, cue.open, cue.open + 0.55), 2.3), c = Math.cos(turn), s = Math.sin(turn), deep = 560 * settle(span(u, cue.open, cue.open + 0.6), 2) + 260 * span(u, cue.open + 0.4, pressAt[2]);
  const room = roomAt(u), heat = 0.24 * span(u, cue.open + 0.3, pressAt[0]) + 0.76 * rush(span(u, pressAt[0] - 0.1, pressAt[2]), 1.8), beat = pressed(u, 8), core = eye / (eye + deep);
  const at = (x: number, y: number, z: number) => { const k = eye / (eye + z); return [640 + x * k * room, 360 + y * k * room] as const; };
  // 屋子越压越小，朝镜头这头跟着往里缩，四面收在差不多的地方
  const placed: Placed[] = [], front = 130 + 150 * rush(span(u, pressAt[0], pressAt[2]), 1.3);
  for (const cell of cells) for (let wall = 0; wall < 6; wall++) {
    // 上下两面绕着上下边翻，左右两面绕着左右边翻；along 是离那条边多远
    // 上下两面只有五排深，往镜头这边再接一张（wall 4、5），屋子才盖得满画面
    const upright = wall < 2 || wall > 3, sign = wall % 2 ? 1 : -1, along = upright ? halfHigh - sign * cell.y + (wall > 3 ? 2 * halfHigh : 0) : halfWide - sign * cell.x, z = deep - along * s;
    if (eye + z < front ) continue;
    const x = upright ? cell.x : sign * (halfWide - along * c), y = upright ? sign * (halfHigh - along * c) : cell.y, h = pitch / 2, near = z - h * s, far = z + h * s;
    const [p, q] = upright ? [at(x - h, y, z), at(x + h, y, z)] : [at(x, y - h, z), at(x, y + h, z)];
    const [m, n] = upright ? [at(x, y - sign * h * c, near), at(x, y + sign * h * c, far)] : [at(x - sign * h * c, y, near), at(x + sign * h * c, y, far)];
    const [cx, cy] = at(x, y, z), across = [q[0] - p[0], q[1] - p[1]] as const, up = [n[0] - m[0], n[1] - m[1]] as const, flip = sign;
    placed.push(upright ? { cell, far: wall > 3, z, x: cx, y: cy, ax: across[0], ay: across[1], bx: up[0] * flip, by: up[1] * flip } : { cell, far: false, z, x: cx, y: cy, ax: up[0] * flip, ay: up[1] * flip, bx: across[0], by: across[1] });
  }
  placed.sort((a, b) => b.z - a.z);
  const shake = 9 * beat;
  g.push(640 + shake * Math.sin(u * 131), 360 + shake * Math.sin(u * 173 + 1), 1, 640, 360, twistAt(u));
  g.glow(640, 360, 420 * core + 460 * heat, lerpV(violet, white, 0.4 * heat), 0.7 + 0.3 * beat, 1);
  for (const p of placed) {
    // 尽头那团光照着，越靠里越亮
    const lit = lerp(0.62, 1.2, clamp01(1 - (deep - p.z) / 900)) + 0.5 * beat;
    paintCell(g, p.cell, u, p.x, p.y, p.ax, p.ay, p.bx, p.by, lit, clamp01(heat), clamp01((eye + p.z - front) / 60) * (p.far ? span(turn, 1.38, 1.5) : 1));
  }
  // 尽头剩下的那一颗：料都往它身上压
  g.icon('infinity_catalyst', 640, 360, icon * core * lerp(1.15, 2.1, heat) * (1 + 0.25 * beat), 1, 1.15 + 0.5 * beat + 0.5 * heat);
  g.glow(640, 360, 190 + 210 * heat, white, 0.25 * heat + 0.3 * beat, 1);
  for (let i = 0; i < 40; i++) {
    // 往里吸的光丝，屋子每压一下跟着抽一下
    const a = i * 2.39996, go = mod(((i * 37) % 100) / 100 - u * 1.7, 1), r = 90 + 700 * go;
    g.beam(640 + Math.cos(a) * r, 360 + Math.sin(a) * r, 640 + Math.cos(a) * (r + 60 + 150 * go), 360 + Math.sin(a) * (r + 60 + 150 * go), 9, rays[i % 8]!.color, 0.7 * heat * (1 - go), 0.3, 1, 1.1);
  }
  g.pop();
  pressAt.slice(0, 2).forEach((t, i) => paintWave(g, 640, 360, u - t, 0.4, 260 - 90 * i, 660 - 120 * i, 10, i ? hex('#ffb3e6') : hex('#a8e8ff'), 0.7));
};

// ── 12 四个锭 ──
const size = 240, spacing = 262;
const ingotAt = (i: number, u: number) => {
  const out = pop(span(u, cue.burst, cue.burst + 0.42), 1.15), hop = Math.sin(Math.PI * span(u, hopAt[i]!, hopAt[i]! + 0.32)), rise = settle(span(u, cue.drop - 0.24, cue.drop), 2), fall = span(u, cue.drop + 0.03 * i, cue.drop + 0.4 + 0.03 * i);
  return { x: lerp(640, 640 + (i - 1.5) * spacing, out), y: 360 + (i % 2 ? -1 : 1) * 120 * Math.sin(Math.PI * clamp01(out)) * (1 - span(u, cue.burst, cue.burst + 0.42)) - 34 * hop - 40 * rise + 780 * rush(fall, 2.3), fall };
};
const paintIngots = (g: Brush, u: number) => {
  const age = u - cue.burst, gone = span(u, cue.drop, cue.drop + 0.4), glow = settle(span(age, 0, 0.3)) * (1 - gone);
  // 背后慢慢转的八色光：把一排锭托出来
  g.push(640, 360, 1, 640, 360, 0.22 * age);
  for (let i = 0; i < 16; i++) { const a = (i / 16) * 2 * Math.PI, far = i % 2 ? 760 : 980; g.beam(640, 360, 640 + far * Math.cos(a), 360 + far * Math.sin(a), i % 2 ? 90 : 150, rays[i % 8]!.color, (0.2 + 0.5 * flash(age, 3.4)) * glow, 1, 0, 1); }
  g.pop();
  g.glow(640, 360, 760, violet, 0.42 * glow, 1, 420);
  g.glow(640, 360, 150, white, 0.5 * glow);
  g.glow(640, 360, 620, white, 0.55 * flash(age, 7), 1);
  [0, 2, 5].forEach((ray, i) => paintWave(g, 640, 360, age - 0.05 * i, 0.75, 60, 900 - 170 * i, 12, rays[ray]!.color, 0.75));
  for (let i = 0; i < 4; i++) paintSparks(g, 640, 360, age, 0.8, 34, 720, 11, rays[(i * 2 + 1) % 8]!.color, i * 5);
  // 往下掉的时候身后全是往上走的光丝
  if (gone > 0) for (let i = 0; i < 46; i++) { const x = (i * 389) % 1280, y = 900 - mod(((i * 211) % 1100) + 2600 * gone, 1500); g.beam(x, y, x, y + 120 + 260 * gone, 7, rays[i % 8]!.color, 0.55 * gone, 1, 0, 1); }
  for (let i = 0; i < 4; i++) {
    const p = ingotAt(i, u), lit = flash(u - hopAt[i]!, 5), born = settle(span(age, 0, 0.26), 2), big = size * lerp(0.4, 1, born) * (1 + 0.2 * flash(age, 7) + 0.1 * lit), stretch = 1 + 0.5 * p.fall;
    g.glow(p.x, p.y, 230, lerpV(rays[i * 2]!.color, white, 0.3), 0.32 * born + 0.5 * lit);
    if (age < 0.4 || p.fall > 0) for (let k = 1; k < 6; k++) { const q = ingotAt(i, u - k * 0.018); g.icon('infinity_ingot', q.x, q.y, big * (1 - 0.05 * k), 0.22 * (1 - k / 6), 1, 0, 0.75, rays[(i * 2 + k) % 8]!.color, 0.7); }
    g.icon('infinity_ingot', p.x, p.y, big / stretch ** 0.5, 1, 1.02 + 0.9 * flash(age, 6) + 0.5 * lit, 0, 0, white, 0, big * stretch);
    if (lit > 0.02) paintSparks(g, p.x, p.y, u - hopAt[i]!, 0.5, 14, 190, 7, rays[(i * 2 + 3) % 8]!.color, i * 7);
  }
};

export const paintIngotsFrom = (g: Brush, u: number) => {
  if (u < cue.away) return;
  if (u < cue.open) paintSheet(g, u);
  else if (u < cue.burst) paintRoom(g, u);
  else paintIngots(g, u);
};
