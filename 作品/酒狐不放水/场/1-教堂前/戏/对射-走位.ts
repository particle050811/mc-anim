// 对射（2:2～4:2）的时刻和走位（纯数据、纯函数）：几时开弓、几时亮剑、谁在哪、跑多快。姿势在 对射-动作，镜头在 对射-机位，特效和声音在 对射-特效。
// 时刻照歌的十六分音符排（一拍四支箭）；跨段的几把剑和瞬步的时刻在 交接.ts。
import type { V3 } from '@engine/core/坐标.ts';
import { rad } from '@engine/core/数学.ts';
import { facing, type PosAt } from '../轨.ts';
import { b, blades, blinks, onGround, starts, toCircle, toSalvo } from './交接.ts';
import type { Span } from './类型.ts';

/** 弓连射一下隔多久：十六分音符 */
export const beat16 = 0.42612 / 4;
/** 箭从弓口到酒狐跟前飞几秒 */
export const arrowSec = 8 / 60;
export const cue = {
  /** 弓成形；头一支箭磕在刀上，后面两支各晚一个十六分音符 */
  bow: b(2, 2.36), parry: b(2, 2.75), hits: [b(2, 2.75), b(2, 3), b(2, 3.25)],
  /** 顶不住了，转身往西跑；她扇一下翅膀飘出院子 */
  turn: b(2, 3.4), flap: b(2, 3.55),
  /** 红箭上天；八把剑从这一刻起一把一把亮 */
  signal: b(3), lit: b(3),
  /** 四把剑出手；被箭打碎的两把各在几时碎 */
  volley: [b(3, 1), b(3, 1.1), blades.west.shoot, blades.wing.shoot], smashed: [b(3, 1.5), b(3, 1.75)],
  /** 弓换回杖、拍飞第三把、第四把扎进翅膀 */
  swap: b(3, 1.9), swat: blades.west.swat, pierced: blades.wing.hit,
  /** 大火球出手；横一刀、竖一刀；十字劈开火球；十字砸在横杖上；杖尾顿地埋下火陷阱 */
  fire: b(3, 3.3), slash: [b(3, 3.8), b(4, 0.25)], split: b(4, 0.6), block: b(4, 1.3), trap: b(4, 1.65),
  gone: blinks.toHer[0], arrive: blinks.toHer[1],
} as const;

/** 每支箭：几时到、奔谁去。blade 打在刀上、ground 钉在脚后跟的地上、sky 上天的红箭、sword 打幻影剑（第几把，miss 是没打中的） */
export type Arrow = { loose: number; hit: number; at: 'blade' | 'ground' | 'sky' | 'sword' | 'miss'; which: number };
const flown = (hit: number, at: Arrow['at'], which: number, sec = arrowSec): Arrow => ({ loose: hit - sec, hit, at, which });
export const arrows: readonly Arrow[] = [
  ...cue.hits.map((t, i) => flown(t, 'blade', i)), flown(b(2, 3.5), 'ground', 0), flown(b(2, 3.75), 'ground', 1),
  { loose: cue.signal, hit: cue.signal + 0.5, at: 'sky', which: 0 },
  flown(b(3, 1.25), 'miss', 0, 6 / 60), flown(cue.smashed[0], 'sword', 0, 6 / 60), flown(cue.smashed[1], 'sword', 1, 6 / 60),
];
/** 每次松弦的时刻 */
export const arrowLoose = arrows.map((a) => a.loose);

/** 一串带速度的点连成的路：几时在哪、那一刻每秒走几格（离地几格）。过每个点速度都接得上，不会到一个点停一下 */
type Way = readonly [frame: number, p: V3, v: V3];
const path = (keys: readonly Way[]): PosAt => (t) => {
  const f = (t - starts.salvo) * 60;
  let i = 0;
  while (i + 2 < keys.length && keys[i + 1]![0] <= f) i++;
  const [f0, p0, v0] = keys[i]!, [f1, p1, v1] = keys[i + 1]!, h = (f1 - f0) / 60, x = Math.min(1, Math.max(0, (f - f0) / (f1 - f0))), x2 = x * x, x3 = x2 * x;
  return onGround([0, 1, 2].map((k) => (2 * x3 - 3 * x2 + 1) * p0[k]! + (x3 - 2 * x2 + x) * h * v0[k]! + (3 * x2 - 2 * x3) * p1[k]! + (x3 - x2) * h * v1[k]!) as V3);
};
/** 冲进来 → 被三支箭顶得往后犁 → 往西拐一道弧 → 往里一兜，直冲 → 踩住两刀 → 跟在十字后头穿过火 */
const run = path([
  [0, toSalvo.fox, toSalvo.foxSpeed], [10, [46, -99.65, 0], [0.4, 14, 0]], [19, [46.1, -98.35, 0], [0.2, 3, 0]],
  [22, [46.12, -98.75, 0], [0, -13, 0]], [25.5, [46.15, -99.35, 0], [0, -7.5, 0]], [28.5, [46.2, -100, 0], [0, -14, 0]], [32, [46.2, -100.7, 0], [-1, -9, 0]],
  [38, [45.6, -101.7, 0], [-10, -8, 0]], [51, [42.8, -103.1, 0], [-15.5, -7, 0]], [64, [39.7, -105.2, 0], [-12.5, -13, 0]], [77, [37.9, -108.4, 0], [-3, -14.5, 0]],
  [88, [38.5, -110.3, 0], [9, -4, 0]], [98, [40.4, -110.3, 0], [13, 4, 0]], [112, [43.6, -108.7, 0], [14, 8.5, 0]], [126, [46, -106.9, 0], [8, 6, 0]], [136, [46.8, -106.1, 0], [3.4, 3, 0]],
  [149, [47.25, -105.7, 0], [1.4, 1, 0]], [162, [47.6, -105.5, 0], [3, 1.4, 0]], [174, [48.9, -104.9, 0], [8, 3.2, 0]], [192, [51.3, -104, 0], [9, 3, 0]],
]);
export const foxAt: PosAt = (t) => (t >= cue.arrive ? onGround(toCircle.fox) : run(Math.min(t, cue.gone)));
/** 落了地还往南滑 → 开弓压着射 → 扇一下翅膀飘出院子 → 稳在西北边打剑、放火球 → 往后飘 → 十字推退三格 */
export const herAt = path([
  [0, toSalvo.her, toSalvo.herSpeed], [20, [44.2, -85.1, 0.05], [6.5, -3.6, 0.3]], [36, [46.6, -86.8, 0.35], [11, -9.5, 1.2]], [51, [49.5, -90.4, 0.75], [12.5, -17, 1]],
  [64, [52, -94.2, 0.9], [9.5, -15.5, 0]], [77, [53.5, -97.1, 0.8], [5, -8.5, -0.4]], [103, [55, -99, 0.6], [2.4, -1.8, -0.4]], [125, [55.9, -99.6, 0.5], [1.4, -0.6, 0]],
  [128, [56.15, -99.55, 0.55], [5, 1.4, 1]], [138, [56.6, -99.7, 0.6], [1.6, -0.5, 0]], [166, [57.3, -99.95, 0.55], [1.2, -0.2, 0]], [187, [57.8, -100.1, 0.4], [0.8, 0, 0]],
  [189, [58.25, -100.2, 0.38], [17, -2.4, -0.5]], [197, [59.7, -100.45, 0.2], [4, -0.4, -1]], [205, [toCircle.her[0], toCircle.her[1], toCircle.her[2]], [0.4, 0, 0]],
]);
/** 被箭顶着往后退、站住两刀的时候，脚往哪滑都面朝着她 */
export const eyesOn: readonly Span[] = [[starts.salvo, cue.turn + 0.02], [cue.fire, cue.split]];
const heading = facing(foxAt, herAt, [cue.arrive], { locked: eyesOn });
/** 酒狐身上的方向（往右、往前、往上几格）→ 场景里的方向 */
export const foxWay = (t: number, right: number, ahead: number, up: number): V3 => { const a = rad(heading(t)); return [Math.cos(a) * right - Math.sin(a) * ahead, Math.sin(a) * right + Math.cos(a) * ahead, up]; };

// ── 大火球和十字 ──
const from = (p: V3, q: V3, k: number): V3 => [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, p[2] + (q[2] - p[2]) * k];
/** 十字劈开火球的地方；十字砸在横杖上的地方 */
export const splitSpot = onGround([51.9, -103.1, 1.35]);
export const blockSpot: V3 = (() => { const p = herAt(cue.block); return [p[0] - 0.5, p[1] - 0.24, p[2] + 1.3]; })();
/** 火球从杖尖出去的地方；一出手就胀到这么大（直径，格） */
export const ballFrom: V3 = (() => { const p = herAt(cue.fire); return [p[0] - 0.95, p[1] - 0.5, p[2] + 1.35]; })();
export const ballSize = 1.9;
/** 火球的球心：起步沉，越飞越快。劈开以后各瓣从 splitSpot 接着往前飞，自己算 */
export const ballAt = (t: number): V3 => { const u = Math.min(1, Math.max(0, (t - cue.fire) / (cue.split - cue.fire))); return from(ballFrom, splitSpot, u ** 1.35); };
/** 十字横的、竖的各从哪出去：都在他身前 */
export const crossFrom: readonly [V3, V3] = [((q: V3): V3 => [q[0] + 1.05, q[1] + 0.58, q[2] + 1.2])(foxAt(cue.slash[0])), ((q: V3): V3 => [q[0] + 1.75, q[1] + 0.95, q[2] + 1.25])(foxAt(cue.slash[1]))];
/** 十字的中点（灯跟着它走）：竖的叠上去以前看横的 */
export const crossAt = (t: number): V3 => {
  if (t >= cue.split) return from(splitSpot, blockSpot, Math.min(1, (t - cue.split) / (cue.block - cue.split)));
  const i = t < cue.slash[1] ? 0 : 1;
  return from(crossFrom[i], splitSpot, Math.max(0, (t - cue.slash[i]) / (cue.split - cue.slash[i])));
};
