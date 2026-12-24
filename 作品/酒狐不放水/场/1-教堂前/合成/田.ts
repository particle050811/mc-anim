// 合成那一段的 06、07 格（纯函数）：按下开始，最外圈那二十七样精华松开，跟着镜头一起往下落，身后拖出一根根线；镜头先停稳，它们才落进田里，苗一列列熟；镜头顺着田走，走到哪收到哪：八份精华围一圈，挤成那样料。
// 田是真的透视：二十七种奇点各种一棵，前中后三排错开半格，再往后是别的田和水渠，近的亮、远的暗。规格照神秘农业：作物三十二格见方，长在湿耕地上。
import { clamp01, lerp, lerpV, mulberry32, smoothstep01 } from '@engine/core/数学.ts';
import { flash, pop, rush, settle, span } from './缓动.ts';
import { hex, white, type Brush } from './笔.ts';
import { cue } from './时刻.ts';
import { near, rowAt, viewAt, type View } from './镜头.ts';
import { paintBranch, paintHero, paintSparks, paintWave } from './部件.ts';
import { block, emerald, essence, green, ground, oreColor, ores, singularityCells, texel } from './版式.ts';
import { essenceNodes } from './星盘.ts';

/** 二十七棵各种在哪：最下一行奇点在最前排，中间那排错开半格 */
export const plots = ores.map((_, i) => { const row = Math.floor(i / 9); return { column: (i % 9) - 4 + (row === 1 ? 0.5 : 0), depth: near + 2 - row, front: row === 2 }; });
/** 落地、熟、收：都从左往右一列列来 */
const landAt = (i: number) => 9.74 + 0.018 * (i % 9) + 0.03 * (plots[i]!.depth - near);
const ripeAt = (i: number) => cue.ripe + 0.02 * (i % 9) + 0.05 * (plots[i]!.depth - near);
/** 收下来的八份精华过几拍挤成那样料 */
export const packed = 0.31;
export const reapAt = (i: number) => cue.reap + 0.045 * (i % 9) + (plots[i]!.front ? 0 : 0.1);

/** 线从二十七格底下出来，散开成田里的列距：树的坐标 y 那么深时 x 在哪 */
const fanFrom = 660;
export const fanX = (x0: number, x1: number, y: number) => x0 + Math.sign(x1 - x0) * Math.min(Math.abs(x1 - x0), Math.max(0, y - fanFrom));
/** 第 i 份精华这一刻落到哪（树的坐标的 y）：跟着镜头一起往下，镜头停稳它才落地 */
const fallY = (i: number, u: number, cy: number) => {
  const cell = essenceNodes[i]!, t0 = cue.detach + 0.006 * Math.abs((i % 9) - 4), lead0 = cell.y - viewAt(cue.detach)[1];
  return u < t0 ? cell.y : Math.min(ground, Math.max(cell.y, cy + lerp(lead0, ground - viewAt(cue.settled)[1], rush(span(u, 9.1, landAt(i)), 1.7))));
};

const soilNear = hex('#3b2413'), soilDark = hex('#26170d'), water = hex('#1f4e8f'), waterLight = hex('#7fc4ff'), leaf = hex('#1d6a2a'), dusk = hex('#0d2a26');
const rand = mulberry32(77);
const drizzle = Array.from({ length: 90 }, () => [rand() * 1400, rand(), 0.6 + rand() * 0.8] as const), fireflies = Array.from({ length: 34 }, () => [rand() * 1500 - 100, 330 + rand() * 260, rand() * 6, 0.4 + rand()] as const);
const isWater = (depth: number) => depth % 4 === 3;

const paintField = (g: Brush, u: number, view: View, show: number) => {
  const [cx] = view;
  g.veil(show);
  g.glow(640, rowAt(view, 60).y, 760, dusk, 0.9, 1, 150);
  for (let depth = 36; depth >= near; depth--) {
    const here = rowAt(view, depth), back = rowAt(view, depth + 0.5), front = rowAt(view, depth - 0.5), light = Math.exp(-(depth - near) / 8.5);
    if (back.y > 740) continue;
    if (isWater(depth)) {
      g.box(0, back.y, 1280, front.y, water, 1, 0.25 + 0.75 * light);
      for (let k = 0; k < 14; k++) { const wide = here.size * (0.35 + 0.5 * ((k * 37) % 10) / 10), x = ((((k * 173 + depth * 61 + u * 26 * (k % 2 ? 1 : -0.6) - cx * here.size / block) % 1500) + 1500) % 1500) - 110; g.box(x, lerp(back.y, front.y, 0.2 + 0.6 * ((k * 53) % 10) / 10), x + wide, lerp(back.y, front.y, 0.2 + 0.6 * ((k * 53) % 10) / 10) + Math.max(1, here.size * 0.03), waterLight, 0.55 * light); }
      continue;
    }
    g.box(0, back.y, 1280, front.y, lerpV(soilDark, soilNear, light), 1, 0.35 + 0.65 * light);
    const from = Math.floor(cx / block - 660 / here.size) - 1, to = Math.ceil(cx / block + 660 / here.size) + 1, shift = depth % 2 ? 0.5 : 0;
    if (depth <= 9) for (let c = from; c <= to; c++) g.icon('farmland_moist', here.x(c + shift), (back.y + front.y) / 2, here.size, 1, 1.1 * light, 0, 0, white, 0, front.y - back.y);
    for (let c = from; c <= to; c++) {
      const column = c + shift, x = here.x(column), hero = depth < near + 3 && Math.abs(c) <= 4 ? (2 - (depth - near)) * 9 + c + 4 : -1;
      if (hero >= 0) paintPlot(g, u, hero, x, here.y, here.size, light);
      else {
        const kind = 18 + ((((c * 2 + depth * 5) % 9) + 9) % 9);
        if (here.size > 30) g.icon(`crop_${ores[kind]!.id}`, x, here.y - here.size * 0.47, here.size, 1, 0.52 * light);
        else { g.box(x - here.size * 0.22, here.y - here.size * 0.42, x + here.size * 0.22, here.y, leaf, 1, 0.8 * light); g.dot(x, here.y - here.size * 0.5, here.size * 0.32, oreColor[kind]!, 1, 0.75 * light); }
      }
    }
    if (depth === near) for (let c = from; c <= to; c++) g.icon('dirt', front.x(c), front.y + front.size / 2, front.size, 1, 0.55);
  }
  // 雨丝和萤火
  for (const [x, at, v] of drizzle) { const y = ((at + u * 0.55 * v) % 1) * 820 - 60; g.box(x - y * 0.06, y, x - y * 0.06 + 1.4, y + 26 * v, hex('#9fd0ff'), 0.2); }
  for (const [x, y, beat, v] of fireflies) { const fx = x + 26 * Math.sin(u * v + beat) - cx * 0.6, on = Math.max(0, Math.sin(u * 2.1 * v + beat)); g.dot(fx, y + 14 * Math.cos(u * 1.3 * v + beat), 3.4, hex('#d9ff8a'), 0.85 * on, 1.5); }
  g.pop();
};
const paintPlot = (g: Brush, u: number, i: number, x: number, y: number, size: number, light: number) => {
  const land = landAt(i), ripe = ripeAt(i), reap = reapAt(i), color = oreColor[i]!, k = span(u, ripe, ripe + 0.14), cutDown = u >= reap;
  const stage = u < land ? 1 : u < ripe ? Math.min(3, 1 + Math.floor(3 * span(u, land, ripe))) : Math.min(7, 3 + Math.floor(5 * k)), grow = pop(k, 2.4), glow = flash(u - ripe - 0.1, 3) + 0.5 * flash(u - reap, 6);
  if (glow > 0.02 && u > ripe) g.glow(x, y - size * 0.4, size * 0.9, color, 0.5 * glow * light);
  const bend = 1 - 0.16 * flash(u - reap, 9);
  if (cutDown) g.icon(`mystical_resource_crop_${Math.min(7, 4 + Math.floor((u - reap) * 5))}`, x, y - size * 0.47 * bend, size, 1, 0.95 * light, 0, 0, white, 0, size * bend);
  else if (k >= 0.7) { g.icon(`crop_${ores[i]!.id}`, x, y - size * 0.47 * grow, size, 1, (1.05 + 0.7 * flash(u - ripe - 0.1, 5)) * light, 0, 0, white, 0, size * grow); }
  else g.icon(`mystical_resource_crop_${stage}`, x, y - size * 0.47, size, 1, (0.8 + 0.2 * k) * light);
  paintSparks(g, x, y - size * 0.1, u - land, 0.34, 7, size * 0.5, size * 0.07, lerpV(color, white, 0.2), i);
  if (plots[i]!.front) paintSparks(g, x, y - size * 0.62, u - ripe - 0.1, 0.5, 10, size * 0.7, size * 0.07, color, i + 5);
};

/** 田里第 i 棵头顶、离地 high 格的地方在页面哪里 */
const above = (view: View, i: number, high: number) => { const r = rowAt(view, plots[i]!.depth); return [r.x(plots[i]!.column), r.y - high * r.size, r.size] as const; };
/** 一列挤成的料悬在离地几格 */
export const hoverHigh = 3.25;
const ringOf = [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]] as const;

export const paintFarm = (g: Brush, u: number, view: View) => {
  const show = smoothstep01(span(u, 8.85, 9.45)) * (1 - smoothstep01(span(u, cue.rise + 0.15, cue.grid - 0.05)));
  if (show > 0) paintField(g, u, view, show);
  const [, cy, zoom] = view;
  // 往下冲、往上冲时两边掠过去的光丝
  const rushing = clamp01(Math.abs(viewAt(u + 0.02)[1] - viewAt(u - 0.02)[1]) / 0.04 / 2200), way = viewAt(u + 0.02)[1] > cy ? 1 : -1;
  if (rushing > 0.05) for (let i = 0; i < 70; i++) { const x = (i * 211.7) % 1280, fast = 0.7 + ((i * 37) % 60) / 60, long = 60 + 240 * rushing * fast, y = ((((i * 97.3) - (cy * zoom * fast * 0.9)) % 1100) + 1100) % 1100 - 200; if (Math.abs(x - 640) > 90) g.box(x, y, x + 2.67, y + long, way > 0 ? hex('#7dffb0') : hex('#cfd8ff'), 0.3 * rushing * fast); }
  // 九根线：去的时候从星盘上各自那一格拖下来，镜头停在田里时换成通往九列奇点格的，精华落到哪拖到哪，熟了换成那样料的颜色
  g.push(640, 360, zoom, view[0], cy);
  for (let c = -4; c <= 4; c++) {
    const i = emerald + c, down = u < cue.ripe, x0 = (down ? essenceNodes : singularityCells)[i]!.x, top = down ? essenceNodes[i]!.y : 460, x1 = plots[i]!.column * block, end = Math.min(fallY(i, u, cy) - 14, ground - 105), mine = span(u, ripeAt(i), ripeAt(i) + 0.1);
    if (u < cue.detach || end <= top + 30) continue;
    const color = lerpV(green, oreColor[i]!, mine), points: readonly (readonly [number, number])[] = end <= fanFrom ? [[x0, top], [x0, end]] : [[x0, top], [x0, fanFrom], [fanX(x0, x1, end), Math.min(end, fanFrom + Math.abs(x1 - x0))], ...(end > fanFrom + Math.abs(x1 - x0) ? [[x1, end] as const] : [])];
    paintBranch(g, points, 4.8, 1, color, 0.8, 1.05);
    // 订单一截截往下走；开始收了就换成光往上走
    const up = u >= reapAt(i) + packed;
    for (let k = 0; k < 6; k++) { const y = up ? cy + 420 - (((u * 1500 + k * 170 + c * 61) % 1020) + 1020) % 1020 : cy - 420 + ((((u - 8) * 1300 + k * 170 + c * 61) % 1020) + 1020) % 1020; if (y > top + 10 && y + 30 < end) for (let j = 0; j < 6; j++) g.dot(fanX(x0, x1, y + 5 * j), y + 5 * j + 3, 6.8, lerpV(color, white, 0.7), 0.85, 1.3); }
  }
  g.pop();
  // 落下来的精华
  if (u >= cue.detach && u < 10) plots.forEach((plot, i) => {
    if (u >= landAt(i)) return;
    const y = fallY(i, u, cy), depth = lerp(near, plot.depth, smoothstep01(span(y, 700, 1700))), r = rowAt(view, depth), x = r.x(fanX(essenceNodes[i]!.x, plot.column * block, y) / block), py = r.y - ((ground - y) / block) * r.size, size = (16 * texel * r.size) / block, fast = clamp01((y - essenceNodes[i]!.y) / 400) * (1 - 0.6 * span(u, 9.5, 9.8));
    g.beam(x, py, x, py - 150 * fast, size * 1.1, oreColor[i]!, 0.55 * fast, 1, 0);
    g.icon(essence(i), x, py, size * (1 + 0.5 * flash(u - cue.detach, 8)), 1, 1.05 + 0.5 * flash(u - cue.detach, 6));
  });
  // 收：后两排各飞出一份，直接往上去；最前一排八份围一圈，挤成那样料，悬着等
  plots.forEach((plot, i) => {
    const t = u - reapAt(i);
    if (t <= 0 || u > cue.grid) return;
    if (!plot.front) { const k = span(t, 0, 0.6); if (k < 1) { const [x, y, size] = above(view, i, 0.7 + 9 * rush(k, 1.8)); g.veil(0.9, 0.75); g.beam(x, y, x, y + 90 * k, size * 0.3, oreColor[i]!, 0.5, 1, 0); g.icon(essence(i), x, y, size * 0.36, 1); g.pop(); } return; }
    if (u >= cue.rise) return;
    const out = settle(span(t, 0, 0.15), 2.2), shut = rush(span(t, 0.2, packed), 2), [x, , size] = above(view, i, 0), y0 = above(view, i, 0.75)[1], y1 = above(view, i, hoverHigh)[1], y = lerp(y0, y1, out), done = t - packed;
    if (shut < 1) for (const [dx, dy] of ringOf) g.icon(essence(i), x + dx * size * 0.34 * out * (1 - shut), y + dy * size * 0.34 * out * (1 - shut), size * 0.3, 1, 1.05 + 0.6 * shut);
    if (done > 0) {
      const big = size * 0.45 * (1 + 0.5 * flash(done, 9)), bob = 4 * Math.sin(u * 5 + i);
      g.glow(x, y1 + bob, size * 0.55, oreColor[i]!, 0.4 + 0.5 * flash(done, 5));
      if (i === emerald) paintHero(g, ores[i]!.item, x, y1 + bob, big); else g.icon(ores[i]!.item, x, y1 + bob, big, 1, 1.05 + 0.7 * flash(done, 7));
      paintWave(g, x, y1, done, 0.4, 14, size * 0.55, 3.4, oreColor[i]!, 0.9);
      paintSparks(g, x, y1, done, 0.4, 8, size * 0.6, 4.4, oreColor[i]!, i);
    }
  });
};
