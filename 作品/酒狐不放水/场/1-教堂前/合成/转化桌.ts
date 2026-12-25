// 合成那一段的 09 格左半边（纯函数）：等价交换的转化桌。种田只种出一颗永恒奇点，扔进火苗那格换成 EMC、学会；右边那圈里八样主料各取 440 份（刀和锻造台一共要的），取一样树上亮一道角。
// 用户 12-24：工业做到这一步，账上本来就有点存款；余额照真实价钱一路减成负数，蹭「贷款」的梗；游戏里不许欠，这里就是不讲道理。这是小巧思，只有左下角那行数字会说，别放大、别变色、别停下来提示。
// 格子和字的位置照 ProjectE 1.12.2 的 TransmutationContainer、GUITransmutation；价钱是 1.20.1 的 ProjectE 默认表加 Re:Avaritia 1.4.5 自带的联动。
import { lerp, smoothstep01 } from '@engine/core/数学.ts';
import { flash, pop, rush, settle, span } from './缓动.ts';
import { hex, white, type Brush } from './笔.ts';
import { cue, litAt } from './时刻.ts';
import { toPage, viewAt, type View } from './镜头.ts';
import { paintCount } from './部件.ts';
import { catalystsOwed, rays, singularityCells, texel, type Ray } from './版式.ts';
import { mainCell, seatOf } from './星盘.ts';

// 永恒奇点按无需额外模组的 14 种原料计价，每种一万份。星盘另展示 13 种依赖模组标签的奇点，未指定整合包，不把它们算入基础价。
// 超级煲里金胡萝卜和闪烁的西瓜片共用 16 粒金粒。ProjectE 的 HiddenFractionSpecificTest 按 2048 ÷ 9 截尾，BaseRecipeTypeMapper 扣回蜂蜜瓶返还的玻璃瓶。
const stew = 22_361 + 16 * Math.floor(2048 / 9) - 1;
/** 一份值多少 EMC */
export const price: Record<Ray['id'], number> = { S: 575_530_000, SE: 458_752, E: 337_944, SW: 41_472, NE: stew, W: 20_000, NW: 5_376, N: 1_024 };
/** 原来的存款，数是 Agent 填的，约合 6.7 颗永恒奇点。用户 12-24：要有零头，别凑成刚好够几颗，像真实的存款 */
export const savings = 3_862_917_453;
/** 料从桌上飞到树上要几拍；几时取的 */
const flight = 0.24;
export const pullAt = (id: Ray['id']) => litAt[id] - flight;
/** 桌上还剩多少 EMC：存款加上进账的一颗永恒奇点，再一样样往外取 */
export const balanceAt = (u: number) => rays.reduce((left, { id }) => (u >= pullAt(id) ? left - catalystsOwed * price[id] : left), savings + (u < cue.deposit ? 0 : price.S));

/** 底图只画上半截：底下的物品栏用户 12-24 说不用展示。从第 cut 行起补几行空的，接上原来的底边（底图第 192 行起五行） */
const cut = 116, blank = 4, brim = { from: 192, tall: 5 } as const;
const sheet = { x: 14, y: 193, w: 229, h: cut + blank + brim.tall, scale: 8 / 3 } as const, ink = hex('#404040');
/** 右边那圈：外圈十二格从正上顺时针，再里圈四格。照游戏里的排法，贵的在前 */
const seats = [[158, 9], [176, 13], [193, 30], [199, 50], [193, 70], [176, 87], [158, 91], [140, 87], [123, 70], [116, 50], [123, 30], [140, 13], [158, 31], [177, 50], [158, 69], [139, 50]] as const;
const known = ['eternal', 'crystal_matrix_ingot', 'endest_pearl', 'nether_star', 'diamond_lattice', 'neutron_ingot', 'stew', 'bedrock_cube', 'emerald', 'diamond', 'cosmic_meatballs', 'neutron_nugget', 'gold_ingot', 'ender_pearl', 'record_fragment', 'neutron_pile'] as const;
const burner = [107, 97] as const;

/** 桌子的左上角：跟着镜头从上面落下来；树往正中挪的时候，它往左让开 */
const cornerAt = (u: number): readonly [number, number] => {
  const view = viewAt(u), rest = viewAt(cue.deposit + 0.3);
  return [sheet.x - 2.1 * smoothstep01(span(u, cue.leave, 15.97)) * (sheet.w * sheet.scale) / 2, sheet.y - Math.max(0, view[1] - viewAt(cue.grid + 0.1)[1]) * rest[2]];
};
/** 一格的正中落在页面哪里 */
const slotAt = (u: number, [sx, sy]: readonly [number, number]) => { const [x, y] = cornerAt(u); return [x + (sx + 8) * sheet.scale, y + (sy + 8) * sheet.scale] as const; };
const digits = (n: number) => String(n).replace(/\B(?=(\d{3})+$)/g, ',');

export const paintTable = (g: Brush, u: number, view: View) => {
  if (u < cue.rise || u >= cue.one) return;
  const { w, h, scale } = sheet, [x, y] = cornerAt(u);
  if (y < -h * scale) return;
  g.veil(1, 0.9);
  g.piece('transmute', 0, 0, w, cut, x, y, scale);
  for (let i = 0; i < blank; i++) g.piece('transmute', 0, cut - 1, w, 1, x, y + (cut + i) * scale, scale);
  g.piece('transmute', 0, brim.from, w, brim.tall, x, y + (cut + blank) * scale, scale);
  g.text('转化桌', x + 6 * scale, y + 8 * scale, scale, ink, 0, 1, false);
  g.text('EMC：', x + 6 * scale, y + 92 * scale, scale, ink, 0, 1, false);
  // 欠到十二位数，照原来的字号会压到书和火苗那两颗按钮，小一号
  g.text(digits(balanceAt(u)), x + 6 * scale, y + 102.5 * scale, 7 / 3, ink, 0, 1, false);
  known.forEach((icon, i) => {
    const ray = rays.find((r) => r.icon === icon), [px, py] = slotAt(u, seats[i]!), hover = ray ? flash(Math.abs(u - pullAt(ray.id)), 9) : 0;
    // 永恒奇点没学会之前，那一格是空的
    if (icon === 'eternal' && u < cue.deposit) return;
    if (hover > 0.02) g.box(px - 8 * scale, py - 8 * scale, px + 8 * scale, py + 8 * scale, white, 0.5 * hover);
    g.icon(icon, px, py, 16 * scale * (ray ? 1 - 0.14 * hover : 1), 1, 1, u * (ray?.fps ?? 0) * 0.426);
  });
  g.pop();
  paintDeposit(g, u);
  paintTaken(g, u, view);
};
/** 种出来的那一颗飞进火苗那格 */
const paintDeposit = (g: Brush, u: number) => {
  const from = cue.eternal + 0.06, k = span(u, from, cue.deposit), left = viewAt(from), [x0, y0] = toPage(left, singularityCells[13]!.x, singularityCells[13]!.y), [x1, y1] = slotAt(u, burner);
  if (u < from || u >= cue.deposit) return;
  const at = (q: number) => { const e = rush(q, 1.5); return [lerp(x0, x1, e), lerp(y0, y1, e) - 130 * Math.sin(Math.PI * e)] as const; }, [x, y] = at(k), [tx, ty] = at(Math.max(0, k - 0.16));
  g.beam(x, y, tx, ty, 34, rays.find((r) => r.id === 'S')!.color, 0.8, 1, 0, 1.1);
  g.icon('eternal', x, y, lerp(16 * texel * 2.2 * left[2], 16 * sheet.scale, rush(k, 1.5)), 1, 1.15, u * 8.5);
};
/** 取出来的一组料飞到树上自己的位子 */
const paintTaken = (g: Brush, u: number, view: View) => {
  for (const r of rays) {
    const k = span(u, pullAt(r.id), litAt[r.id]);
    if (k <= 0 || k >= 1) continue;
    const from = slotAt(u, seats[known.indexOf(r.icon as (typeof known)[number])]!), to = toPage(view, ...seatOf(r)), at = (q: number) => { const e = lerp(settle(q, 1.6), rush(q, 1.6), q); return [lerp(from[0], to[0], e), lerp(from[1], to[1], e) - 46 * Math.sin(Math.PI * e)] as const; };
    const [x, y] = at(k), [tx, ty] = at(Math.max(0, k - 0.22)), size = lerp(16 * sheet.scale, 16 * mainCell * view[2], k) * pop(0.55 + 0.45 * k, 1.4);
    g.beam(x, y, tx, ty, 26, r.color, 0.75, 1, 0, 1.1);
    g.icon(r.icon, x, y, size, 1, 1.05, u * r.fps * 0.426);
    paintCount(g, String(catalystsOwed), x + size / 2, y + size / 2, 8 / 3);
  }
};
