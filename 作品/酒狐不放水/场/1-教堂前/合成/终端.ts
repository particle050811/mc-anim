// 合成那一段的 01、02 格（纯函数）：AE2 的无线终端和合成计划。点「无尽拔刀剑」，它弹起来、底下翻成合成计划，落进第一格；要造的东西一格格往外算，「开始」是灰的；点左边「打开合成树」，刀飞上去当树根。
// 底图、格子和按钮的位置照 AE2 15.3.4 的 guis/*.png、screens/*.json；「打开合成树」是 AE2: Crafting Tree 加的按钮，图标自己画。库存里的东西和数量是 Agent 填的，合成计划里的数量照配方算。
import { lerp, smoothstep01 } from '@engine/core/数学.ts';
import { flash, pop, rush, settle, span } from './缓动.ts';
import { hex, white, type Brush, type Rgb } from './笔.ts';
import { cue } from './时刻.ts';
import { paintCount, paintSparks } from './部件.ts';
import { toPage, viewAt } from './镜头.ts';
import { trunk } from './版式.ts';

const ink = hex('#413f54'), black: Rgb = [0, 0, 0];
/** 终端、合成计划摆在页面哪里、一个界面像素几个页面像素 */
export const terminalSheet = { x: 250, y: 24, w: 195, h: 168, scale: 4 } as const;
const planSheet = { x: 290, y: 16, w: 238, h: 206, scale: 10 / 3 } as const;
const stock = [['diamond', '3.2K'], ['gold_ingot', '18K'], ['iron_ingot', '41K'], ['blade', '合成'], ['redstone', '64K'], ['lapis_lazuli', '22K'], ['copper_ingot', '9.1K'], ['amethyst_shard', '1.4K'], ['nether_star', '96'], ['ender_pearl', '4.8K'], ['end_stone_cube', '12K'], ['netherite_scrap', '310'], ['emerald', '2.6K'], ['coal', '80K'], ['quartz', '15K'], ['glowstone_dust', '7K'], ['dragon_egg', '1'], ['obsidian_cube', '33K'], ['golden_apple', '640'], ['beef', '2.1K'], ['music_disc_mellohi', '30'], ['porkchop', '1.9K'], ['melon_slice', '15K'], ['deepslate_cube', '1.8M'], ['honey_bottle', '256'], ['egg', '980'], ['pufferfish', '71']] as const;
const bladeSlot = 3;
const wanted = [['blade', '1'], ['infinity_ingot', '4'], ['infinity_catalyst', '44'], ['eternal', '44'], ['crystal_matrix_ingot', '84'], ['neutron_ingot', '316'], ['cosmic_meatballs', '44'], ['stew', '44'], ['endest_pearl', '44'], ['record_fragment', '44'], ['bedrock_cube', '44'], ['diamond_lattice', '336'], ['singularity_redstone', '44'], ['singularity_gold', '44'], ['singularity_diamond', '44']] as const;
const slotAt = (i: number) => [terminalSheet.x + (16 + 18 * (i % 9)) * terminalSheet.scale, terminalSheet.y + (26 + 18 * Math.floor(i / 9)) * terminalSheet.scale] as const;
const planAt = (i: number) => [planSheet.x + (9 + 68 * (i % 3)) * planSheet.scale, planSheet.y + (19 + 23 * Math.floor(i / 3)) * planSheet.scale] as const;
const [bladeX, bladeY] = slotAt(bladeSlot), [firstX, firstY] = [planAt(0)[0] + 55 * planSheet.scale, planAt(0)[1] + 11 * planSheet.scale];
const treeButton = { x: planSheet.x - 27 * planSheet.scale, y: planSheet.y + 14 * planSheet.scale };

/** 原版按钮：0 按不了、1 平常、2 指着 */
export const paintButton = (g: Brush, x: number, y: number, w: number, scale: number, label: string, state: number, a = 1) => {
  g.piece('buttons', 0, 20 * state, Math.floor(w / 2), 20, x, y, scale, a);
  g.piece('buttons', 200 - Math.ceil(w / 2), 20 * state, Math.ceil(w / 2), 20, x + Math.floor(w / 2) * scale, y, scale, a);
  g.text(label, x + (w * scale) / 2, y + 6 * scale, scale, state === 0 ? hex('#a0a0a0') : state === 2 ? hex('#ffffa0') : white, 0.5, a);
};
const arrow = ['#..........', '##.........', '#o#........', '#oo#.......', '#ooo#......', '#oooo#.....', '#ooooo#....', '#oooooo#...', '#ooooooo#..', '#oooooooo#.', '#ooooo#####', '#oo#oo#....', '#o#.#oo#...', '##..#oo#...', '#....#oo#..', '.....#oo#..', '......##...'];
const paintCursor = (g: Brush, x: number, y: number, scale: number, a = 1) => arrow.forEach((row, r) => { for (let c = 0; c < row.length; c++) if (row[c] !== '.') g.box(x + c * scale, y + r * scale, x + (c + 1) * scale, y + (r + 1) * scale, row[c] === '#' ? black : white, a); });
const paintRim = (g: Brush, x0: number, y0: number, x1: number, y1: number, t: number, color: Rgb, a: number, gain = 1) => { g.box(x0, y0, x1, y0 + t, color, a, gain); g.box(x0, y1 - t, x1, y1, color, a, gain); g.box(x0, y0 + t, x0 + t, y1 - t, color, a, gain); g.box(x1 - t, y0 + t, x1, y1 - t, color, a, gain); };

const paintTerminal = (g: Brush, u: number) => {
  const { x, y, w, h, scale } = terminalSheet;
  g.piece('terminal', 0, 0, w, h, x, y, scale);
  g.text('终端', x + 8 * scale, y + 6 * scale, scale, ink, 0, 1, false);
  stock.forEach(([icon, n], i) => {
    const [sx, sy] = slotAt(i);
    if (i === bladeSlot) { g.box(sx - 32, sy - 32, sx + 32, sy + 32, white, 0.45 + 0.4 * flash(u - cue.pick, 6), 1.1); return; }
    g.icon(icon, sx, sy, 16 * scale);
    paintCount(g, n, sx + 30, sy + 32, 2);
  });
};
const barScale = 8 / 3;
/** 合成树那一页的底栏：取消、合成 CPU、开始。y 栏顶在哪，state、press 是「开始」的样子和按下去几成 */
export const paintBar = (g: Brush, y: number, state: number, press = 0, a = 1) => {
  g.box(0, y, 1280, 730, hex('#c6c6c6'), a);
  g.box(0, y, 1280, y + barScale, white, a);
  g.box(0, y - barScale, 1280, y, black, a);
  paintButton(g, 6 * barScale, y + 4 * barScale, 50, barScale, '取消', 1, a);
  paintButton(g, 640 - 90 * barScale, y + 4 * barScale, 180, barScale, '合成CPU：自动分配', 1, a);
  const [x, middle] = [1280 - 31 * barScale, y + 14 * barScale];
  g.push(x, middle, 1 - 0.1 * press, x, middle);
  g.veil(1, 1 - 0.3 * press);
  paintButton(g, 1280 - 56 * barScale, y + 4 * barScale, 50, barScale, '开始', state, a);
  g.pop(); g.pop();
};
export const barTop = 720 - 28 * barScale;
export const startButton = [1280 - 31 * barScale, barTop + 14 * barScale] as const;

const paintPlan = (g: Brush, u: number) => {
  const { x, y, w, h, scale } = planSheet, hot = u >= 1.5, bx = treeButton.x, by = treeButton.y;
  g.piece('plan', 0, 0, w, h, x, y, scale);
  g.text('合成计划 - 正在计算...', x + 8 * scale, y + 7 * scale, scale, ink, 0, 1, false);
  wanted.forEach(([icon, n], i) => {
    const t0 = i ? cue.plan + 0.02 + 0.042 * i : cue.plan, k = span(u, t0, t0 + 0.1), [cx, cy] = planAt(i);
    if (k <= 0) return;
    g.box(cx, cy, cx + 67 * scale, cy + 22 * scale, white, 0.75 * flash(u - t0, 5));
    if (i) g.icon(icon, cx + 55 * scale, cy + 11 * scale, 16 * scale * pop(k, 2.4), 1, 1, u * 4);
    g.text(`合成数量：${n}`, cx + 45 * scale, cy + 8 * scale, 2, ink, 1, k, false);
  });
  paintButton(g, x + 19 * scale, y + 138 * scale, 180, scale, '合成CPU：自动分配', 1);
  paintButton(g, x + 6 * scale, y + 181 * scale, 50, scale, '取消', 1);
  paintButton(g, x + 162 * scale, y + 181 * scale, 50, scale, '开始', 0);
  // 左边那颗「打开合成树」
  const hit = flash(u - cue.tree, 7);
  g.box(bx, by, bx + 22 * scale, by + 22 * scale, black);
  g.box(bx + scale, by + scale, bx + 21 * scale, by + 21 * scale, hot ? white : hex('#c6c6c6'), 1, 1 + 0.5 * hit);
  g.box(bx + 2 * scale, by + 2 * scale, bx + 21 * scale, by + 21 * scale, hot ? hex('#6f7ec4') : hex('#8b8b8b'));
  for (const [x0, y0, x1, y1] of [[10.5, 8, 11.5, 14], [5.5, 10.5, 16.5, 11.5], [5.5, 10.5, 6.5, 14], [15.5, 10.5, 16.5, 14]] as const) g.box(bx + x0 * scale, by + y0 * scale, bx + x1 * scale, by + y1 * scale, white);
  for (const [x0, y0, c] of [[9, 4, '#ff5a66'], [4, 14, '#8dff9e'], [9, 14, '#8dff9e'], [14, 14, '#8dff9e']] as const) g.box(bx + x0 * scale, by + y0 * scale, bx + (x0 + 4) * scale, by + (y0 + 4) * scale, hex(c));
  if (hot) {
    paintRim(g, bx - 2 * scale, by - 2 * scale, bx + 24 * scale, by + 24 * scale, scale, white, 0.85);
    const wide = g.textWidth('打开合成树') * 2.667 + 21, tx = Math.max(12, bx + 11 * scale - wide / 2), ty = by + 28 * scale;
    g.box(tx, ty, tx + wide, ty + 43, hex('#100010'), 0.94);
    paintRim(g, tx + 2.667, ty + 2.667, tx + wide - 2.667, ty + 40, 2.667, hex('#5000ff'), 0.6);
    g.text('打开合成树', tx + 10.667, ty + 10.667, 2.667, white);
  }
  if (u >= cue.tree) for (let i = 0; i < 2; i++) { const t = span(u, cue.tree + 0.05 * i, cue.tree + 0.3 + 0.05 * i), d = 90 * settle(t, 2); if (t > 0 && t < 1) paintRim(g, bx - d, by - d, bx + 22 * scale + d, by + 22 * scale + d, 4, white, 1 - t); }
};

/** 刀那颗图标：在终端里等着 → 点中弹起来 → 落进合成计划第一格 → 飞到树根 */
const paintBlade = (g: Brush, u: number) => {
  const root = toPage(viewAt(Math.max(cue.blade, u)), 0, trunk.blade), rootSize = 96 * viewAt(cue.blade)[2];
  if (u < cue.plan) {
    const up = settle(span(u, cue.pick, cue.pick + 0.16), 2), down = rush(span(u, cue.plan - 0.26, cue.plan), 2.4), size = lerp(lerp(64, 132, up), 160 / 3, down), x = lerp(bladeX, firstX, smoothstep01(span(u, cue.pick + 0.1, cue.plan))), y = lerp(bladeY, firstY, down) - 6 * up * (1 - down);
    if (up > 0) g.glow(x, y, size * 1.1, hex('#8fd8ff'), 0.45 * (1 - down));
    if (up > 0) for (const [dx, dy] of [[-3, 0], [3, 0], [0, -3], [0, 3]] as const) g.icon('blade', x + dx, y + dy, size, up, 1, 0, 1, white);
    g.icon('blade', x, y, size, 1, 1 + 0.35 * flash(u - cue.pick, 5));
  } else {
    const fly = smoothstep01(span(u, cue.tree + 0.02, cue.blade)), size = lerp((160 / 3) * (1 + 0.35 * flash(u - cue.plan, 8)), rootSize, fly);
    g.icon('blade', lerp(firstX, root[0], fly), lerp(firstY, root[1], fly) - 40 * Math.sin(Math.PI * fly), size, 1, 1 + 0.4 * flash(u - cue.plan, 7));
  }
};
const cursorAt = (u: number) => {
  const a = smoothstep01(span(u, 0.1, 0.45)), b = smoothstep01(span(u, 1.08, 1.6)), bx = treeButton.x + 13 * planSheet.scale, by = treeButton.y + 12 * planSheet.scale;
  return [lerp(lerp(900, bladeX + 8, a), bx, b), lerp(lerp(600, bladeY + 8, a) + 60 * Math.sin(Math.PI * b), by, b)] as const;
};
/** 从终端亮着，到合成计划退场（第 2 拍） */
export const paintOrdering = (g: Brush, u: number) => {
  const shut = rush(span(u, cue.pick + 0.08, cue.pick + 0.22), 2), open = pop(span(u, cue.pick + 0.2, cue.pick + 0.38), 1.3), leave = smoothstep01(span(u, cue.tree + 0.04, cue.tree + 0.21));
  if (shut < 1) { g.push(640, bladeY, 1, 640, bladeY, 0, 1 - shut); paintTerminal(g, u); g.pop(); }
  else if (open > 0 && leave < 1) { g.veil(1 - leave); g.push(640, bladeY, 1 - 0.1 * leave, 640, bladeY, 0, open * (1 - 0.1 * leave)); paintPlan(g, u); g.pop(); g.pop(); }
  if (u >= cue.pick) for (let i = 0; i < 3; i++) { const t = span(u, cue.pick + 0.04 * i, cue.pick + 0.34 + 0.04 * i), d = 36 + 130 * settle(t, 2); if (t > 0 && t < 1) paintRim(g, bladeX - d, bladeY - d, bladeX + d, bladeY + d, 4, white, 0.9 * (1 - t)); }
  paintSparks(g, firstX, firstY, u - cue.plan, 0.5, 14, 70, 6, hex('#bfe9ff'), 1);
  paintBlade(g, u);
  const [cx, cy] = cursorAt(u), pressed = Math.max(flash(Math.abs(u - cue.pick), 16), flash(Math.abs(u - cue.tree), 16));
  paintCursor(g, cx, cy, (8 / 3) * (1 - 0.16 * pressed), 1 - span(u, cue.tree + 0.08, cue.tree + 0.2));
};
