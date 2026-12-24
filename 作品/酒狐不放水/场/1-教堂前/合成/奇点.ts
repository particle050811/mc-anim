// 合成那一段的 08 格（纯函数）：料顺着原来那根线往上冲，一千份挤成一颗奇点；上两行从两边快进，最下一行由外往里，正中绿宝石最后落；二十七颗转着合成一颗永恒奇点，冲回合成树正下那个框。
import { clamp01, lerp, lerpV, mulberry32, smoothstep01 } from '@engine/core/数学.ts';
import { flash, pop, rush, span } from './缓动.ts';
import { hex, white, type Brush } from './笔.ts';
import { cue, litAt } from './时刻.ts';
import { viewAt, type View } from './镜头.ts';
import { paintHero, paintSlot, paintSparks, paintWave } from './部件.ts';
import { block, emerald, essence, green, ground, oreColor, ores, red, singularityCells, texel, type Cell } from './版式.ts';
import { mainCell, seatAt } from './星盘.ts';
import { fanX, hoverHigh, plots } from './田.ts';

/** 最下一行离正中第几列：几时塞满 */
const fullAt = [cue.full, 12.86, 12.7, 12.52, 12.32] as const;
/** 上两行那十八颗几时到：由外往里，上一行先 */
const sideAt = (i: number) => 11.98 + 0.045 * (4 - Math.abs((i % 9) - 4)) + 0.13 * Math.floor(i / 9) + 0.012 * (i % 2);
export const doneAt = (i: number) => (i < 18 ? sideAt(i) : fullAt[Math.abs(i - emerald)]!);
/** 一粒粒料进格子的间隔（拍）、每拍走多远、走到哪算进去了：停在数字底下，不压着数 */
const every = 0.017, speed = 1500, mouth = 482;
/** 每粒左右、前后偏多少：料是一把一把的，不排成一条，九列也不对齐 */
const rand = mulberry32(1000), loose = Array.from({ length: 128 }, () => rand() * 2 - 1);

const heart: Cell = singularityCells[13]!;
/** 二十七颗转着并到正中：k 走到几成。靠里的先动身，外面的后甩进来，拧成漩涡 */
const gather = (c: Cell, k: number) => { const dx = c.x - heart.x, dy = c.y - heart.y, lag = 0.42 * Math.min(1, Math.hypot(dx, dy) / 180), own = span(k, lag, 0.58 + lag), turn = 3.6 * own ** 1.3, s = 1 - rush(own, 1.5), cos = Math.cos(turn) * s, sin = Math.sin(turn) * s; return [heart.x + dx * cos - dy * sin, heart.y + dx * sin + dy * cos] as const; };

const paintStreams = (g: Brush, u: number, cy: number) => {
  const rel0 = ground - hoverHigh * block - viewAt(cue.rise)[1], s = smoothstep01(span(u, cue.rise, cue.grid)), rest = viewAt(cue.grid + 0.1)[1];
  for (let c = -4; c <= 4; c++) {
    const i = emerald + c, x0 = singularityCells[i]!.x, x1 = plots[i]!.column * block, n = Math.floor((fullAt[Math.abs(c)]! - cue.grid) / every);
    for (let k = n; k >= 0; k--) {
      const left = cue.grid + k * every - u, y = cy + lerp(rel0, mouth - rest, s) + s * (speed * Math.max(0, left) + (k ? 13 * loose[(k * 11 + c * 7 + 63) % 128]! : 0));
      if (left <= 0 || y > cy + 420) continue;
      const wide = clamp01((y - mouth) / 160), x = fanX(x0, x1, y) + (k ? loose[(k * 5 + c * 13 + 64) % 128]! * 16 * wide : 0), size = 16 * texel * lerp(0.55, k ? 0.56 : 1.1, wide);
      if (c === 0 && k === 0) paintHero(g, ores[i]!.item, x, y, size); else g.icon(ores[i]!.item, x, y, size, 1, 1.05 + 0.4 * (1 - wide));
    }
  }
  // 上两行：从两边斜着飞进来
  for (let i = 0; i < 18; i++) for (let k = 0; k < 4; k++) {
    const cell = singularityCells[i]!, t = span(u, sideAt(i) - 0.34 + 0.05 * k, sideAt(i) - 0.02 + 0.03 * k), way = (i % 9) - 4 || (i < 9 ? 1 : -1);
    if (t > 0 && t < 1) { const e = rush(t, 1.7), far = Math.sign(way) * (330 + 40 * k); g.icon(essence(i), lerp(cell.x + far, cell.x, e), lerp(cell.y + 250, cell.y, e) - 60 * Math.sin(Math.PI * e), 16 * texel * 0.9, clamp01(t * 6), 1); }
  }
};

export const paintSingularities = (g: Brush, u: number, view: View) => {
  if (u < cue.rise || u > litAt.S + 0.1) return;
  const [cx, cy, zoom] = view, merge = span(u, 13.18, cue.eternal), gone = smoothstep01(span(u, 13.2, 13.42));
  g.push(640, 360, zoom, cx, cy);
  if (gone < 1) {
    // 头顶那根枝，等着接永恒奇点
    singularityCells.forEach((c, i) => { const age = u - doneAt(i), hit = age > 0 ? flash(age, 6) : 0; paintSlot(g, c.x, c.y, age > 0 ? lerpV(green, white, 0.7 * hit) : red, 1 - gone, age > 0 ? 1 + 0.5 * hit : 0.75); });
  }
  if (u < cue.full + 0.05) paintStreams(g, u, cy);
  if (merge < 1) singularityCells.forEach((c, i) => {
    const age = u - doneAt(i), front = i >= 18;
    if (age <= 0) return;
    const [x, y] = merge > 0 ? gather(c, merge) : [c.x, c.y], size = 16 * texel * pop(span(age, 0, 0.1), front ? 3 : 2) * lerp(1, 0.55, merge) * (1 + (front ? 0.35 : 0.15) * flash(age, 9)), light = 1.05 + 0.6 * flash(age, 6) + 0.6 * merge, frame = u * 8;
    if (front) { g.glow(x, y, 46, oreColor[i]!, 0.5 * flash(age, 4)); paintWave(g, x, y, age, 0.36, 14, 52, 2.4, oreColor[i]!, 0.9); paintSparks(g, x, y, age, 0.4, 9, 60, 4, oreColor[i]!, i); }
    if (i === emerald && merge < 0.6) paintHero(g, `singularity_${ores[i]!.id}`, x, y, size, light, frame); else g.icon(`singularity_${ores[i]!.id}`, x, y, size, 1, light, frame);
  });
  // 每一列底下的数：一路跳到一千，满了就收
  if (u > cue.grid - 0.05) for (let c = -4; c <= 4; c++) {
    const full = fullAt[Math.abs(c)]!, k = span(u, cue.grid, full), cell = singularityCells[emerald + c]!, left = 1 - span(u, full + 0.12, full + 0.3);
    if (left > 0 && k > 0) g.text(String(Math.floor(1000 * k)), cell.x + 0.8, cell.y + 9.6 * texel, 1.6, k >= 1 ? lerpV(white, green, 0.5) : white, 0.5, left);
  }
  if (merge >= 0.75) {
    const age = u - cue.eternal, fly = rush(span(u, cue.eternal + 0.1, litAt.S), 1.7), y = lerp(heart.y, seatAt, fly), size = lerp(16 * texel * 2.2, 16 * mainCell, fly) * pop(span(merge, 0.75, 1), 2) * (1 + 0.3 * flash(age, 8));
    if (fly > 0) g.beam(0, y, 0, y + 170 * Math.sin(Math.PI * fly), 34, hex('#93fd7c'), 0.9, 1, 0, 1.2);
    g.glow(0, y, 110, hex('#93fd7c'), 0.45 + 0.4 * flash(age, 4));
    if (u < litAt.S) g.icon('eternal', 0, y, size, 1, 1.15 + 0.6 * flash(age, 6), u * 8.5);
    paintWave(g, 0, heart.y, age, 0.6, 30, 210, 5, hex('#93fd7c'), 0.9);
    paintSparks(g, 0, heart.y, age, 0.55, 26, 200, 6, hex('#93fd7c'), 3);
  }
  g.pop();
};
