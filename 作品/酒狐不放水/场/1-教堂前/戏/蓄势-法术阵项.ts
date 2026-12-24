// 法术墙的数据：第 31 小节她吓得离了地，把会的全倒出来，第 32 小节第一拍全部停在半空，像一道拍下来的浪悬在酒狐头上。一条一发：什么法术、几时出手、停在哪、放大几倍。画在 蓄势-法术阵.tsx。纯数据、纯函数。
// 停的位置照停住那一刻的画面（蓄势-机位.ts 的 onCanvas）摆：先把那一帧当一张画排好，再倒推每一发从她身边的阵里飞过来要多快。镜头接着往南转、推到酒狐脸前，路上看得见的另有两组：擦过酒狐右手边的、悬在镜头要走的那条弧线两边的。
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, easeOutCubic, mulberry32, rad } from '@engine/core/数学.ts';
import { vMad } from '@库/特效/向量.ts';
import { b } from './交接.ts';
import { apart, focus, near, onCanvas, onFloor, passCam, shotFrom, stopAt } from './蓄势-机位.ts';

export { focus };
/** 蓄势自己画到什么时候：出刀那一刻起由 世界斩-画面.tsx 接着画，一发发碎掉 */
export const wallEnd = b(33);
/** 刹住要的那一小截（秒）：停得脆，又不是一帧定死 */
export const brake = 0.032;
/** 停住以后还剩多快：看得出不是定格 */
const creep = 0.004;
/** 飞着的东西走的钟：停拍以前是真的秒，停拍那几帧刹住，之后几乎不动 */
export const wallSec = (t: number): number => (t <= stopAt ? t : stopAt + brake * (1 - Math.exp(-(t - stopAt) / brake)) + creep * (t - stopAt));
/** 刹住以后停在哪一秒：每一发按这一刻飞到位来算 */
export const settled = stopAt + brake;

/** 围着酒狐的脸：az 从正东往北转几度，el 往上几度，离脸几格 */
export const ring = (az: number, el: number, r: number): V3 => vMad(focus, [Math.cos(rad(el)) * Math.cos(rad(az)), Math.cos(rad(el)) * Math.sin(rad(az)), Math.sin(rad(el))], r);

type Common = {
  id: string;
  /** 停在哪（场景坐标） */
  at: V3;
  /** 第 31 小节第几拍起手 */
  beat: number;
  size: number;
  seed: number;
};
/** 从阵里飞出来的：散开、拐弯、收拢到酒狐身上。turn 末了有几成冲着她（0 = 一直线飞过去） */
export type Flyer = Common & { kind: 'fly'; turn: number };
/** 直接在那儿长出来、砸下来的。age 停住时演到第几秒，hang 停的那一点离它的落脚处多高（按没放大时算），aura 黑的东西背后垫一圈光才看得见 */
export type Stander = Common & { kind: 'stand'; age: number; hang: number; aura?: string };
/** 从阵里、杖尖上连过去的光束、吐息；from 是另外给的起点（天上劈下来的）。grow 几秒伸到头，age 停住时演到第几秒 */
export type Beam = Common & { kind: 'beam'; grow: number; age: number; from?: V3 };
/** 连根拔起来砸过来的黑曜石柱：从 from 出发，路上绕 axis 翻 turns 圈，停住时歪成 tilt（弧度） */
export type Slab = Common & { kind: 'slab'; from: V3; axis: V3; turns: number; tilt: V3 };
export type WallSpell = Flyer | Stander | Beam | Slab;

let seeds = 700;
const next = () => (seeds += 13);
const fly = (id: string, at: V3, beat: number, size = 1, turn = 0.25): Flyer => ({ kind: 'fly', id, at, beat, size, turn, seed: next() });
const stand = (id: string, at: V3, age: number, size = 1, o: { beat?: number; hang?: number; aura?: string } = {}): Stander => ({ kind: 'stand', id, at, beat: o.beat ?? 2, age, size, hang: o.hang ?? 0, aura: o.aura, seed: next() });
const beam = (id: string, at: V3, beat: number, age: number, size = 1, o: { grow?: number; from?: V3 } = {}): Beam => ({ kind: 'beam', id, at, beat, age, size, grow: o.grow ?? 0.3, from: o.from, seed: next() });
const slab = (at: V3, beat: number, from: V3, axis: V3, turns: number, tilt: V3, size = 1): Slab => ({ kind: 'slab', id: 'monolith', at, beat, from, axis, turns, tilt, size, seed: next() });

/** 停在酒狐鼻尖前的那把剑：剑尖离鼻子一拃 */
export const noseSword = fly('sword', ring(-6, 2, 0.72), 2.5, 0.85, 0.94);

export const wall: readonly WallSpell[] = [
  // ── 指着酒狐的一圈：剑、冰刺、毒刺 ──
  noseSword,
  fly('sword', ring(-34, 20, 1.9), 2.4, 1.6, 0.9),
  fly('sword', ring(44, 34, 2.1), 2.5, 1.6, 0.9),
  fly('sword', ring(-14, 52, 2.2), 2.3, 1.6, 0.9),
  fly('sword', ring(-78, 34, 2.5), 2.2, 1.6, 0.9),
  fly('ice_spike', ring(18, 12, 2.8), 2.4, 1.4, 0.9),
  fly('ice_spike', ring(-62, 6, 2.8), 2.5, 1.4, 0.9),
  fly('ice_spike', ring(72, 40, 3), 2.2, 1.4, 0.9),
  fly('poison_dart', ring(-26, 32, 3.6), 2.4, 1.2, 0.8),
  // ── 浪尖上几样大的 ──
  fly('lavaball', onCanvas(0.3, 0.22, 8.5), 1.9, 2.2, 0.12),
  fly('wither_skull', onCanvas(0.47, 0.17, 7.5), 2, 2.2, 0.2),
  fly('electrocute', onCanvas(0.2, 0.64, 9), 2, 1.6, 0.2),
  fly('ice_storm', onCanvas(0.86, 0.2, 9), 1.9, 1.7, 0.25),
  fly('magic_bolt', onCanvas(0.63, 0.3, 7.5), 2, 1.4, 0.3),
  fly('smack_stone', onCanvas(0.38, 0.36, 7), 2.2, 2, 0.2),
  fly('fireball', onCanvas(0.48, 0.56, 7.5), 2.2, 2, 0.2),
  slab(onCanvas(0.57, 0.1, 8), 2.1, near(17, 5, 1), [0.3, 0.9, 0.2], 0.8, [0.5, -0.9, 0.8], 1.15),
  slab(onCanvas(0.1, 0.16, 9), 2.2, near(18, 7, 1), [0.8, 0.2, 0.5], 0.7, [0.7, -0.7, 0.4], 1.15),
  slab(onCanvas(0.92, 0.38, 10), 2, near(16, -7, 1), [0.2, 1, 0.3], 0.9, [-0.8, 0.9, 0.1], 1.15),
  // ── 中 ──
  fly('bouncy_bubble', onCanvas(0.25, 0.42, 10), 2.1, 2.2, 0.2),
  fly('surging', onCanvas(0.67, 0.16, 10), 2, 2, 0.3),
  fly('steaming', onCanvas(0.4, 0.1, 11), 2, 1.8, 0.2),
  fly('cyclone', onCanvas(0.92, 0.55, 13), 1.9, 1.6, 0.2),
  fly('stellar', onCanvas(0.77, 0.24, 12), 1.9, 1.4, 0.3),
  fly('razor_wind', onCanvas(0.44, 0.33, 11), 2.6, 1.9, 0.2),
  fly('blossoming', onCanvas(0.33, 0.56, 12), 2.2, 1.9, 0.15),
  fly('bombardment', onCanvas(0.06, 0.3, 12), 2.1, 1.7, 0.05),
  fly('soul_bolt', onCanvas(0.55, 0.42, 9), 2, 2, 0.35),
  // ── 擦过酒狐右手边、没冲准的：镜头转到南面时垫在她身后 ──
  fly('fireball', near(1.6, -3.4, 1.9), 2, 1.5, 0.1),
  fly('soul_bolt', near(-0.8, -4.4, 2.7), 2.1, 1.6, 0.1),
  fly('sword', near(0.6, -2.3, 1.7), 2.4, 1.6, 0.1),
  fly('ice_spike', near(2.8, -2.7, 0.9), 2.3, 1.6, 0.1),
  fly('surging', near(3.6, -4.9, 3.2), 2.2, 1.6, 0.1),
  fly('poison_dart', near(-1.4, -2.9, 0.8), 2.3, 1.5, 0.1),
  fly('magic_bolt', near(5, -7, 2.2), 2.2, 1.4, 0.1),
  fly('bouncy_bubble', near(-3.4, -6.2, 1.8), 2, 1.8, 0.1),
  fly('lavaball', near(-3.2, -12.5, 6.8), 2, 2, 0.12),
  fly('electrocute', near(-16, -7, 3.6), 1.9, 1.7, 0.1),
  fly('wither_skull', near(1.2, -14.5, 8.6), 2, 2.2, 0.15),
  fly('magic_bolt', near(-5.4, -11, 8.8), 1.9, 1.6, 0.2),
  fly('surging', near(-0.6, -15, 4.2), 2, 2, 0.2),
  fly('soul_bolt', near(-8.8, -14, 11.5), 1.9, 2.2, 0.2),
  slab(near(-6.6, -16, 11), 2.1, near(18, -12, 1), [0.5, 0.6, 0.4], 0.8, [0.5, 1.1, -0.4], 1.25),
  // ── 天上的 ──
  stand('teeth', onCanvas(0.52, 0.06, 9), 1.1, 1.8, { hang: 8, aura: '#8a1420' }),
  stand('iceology', onCanvas(0.8, 0.08, 10), 1.4, 1.5, { hang: 5 }),
  stand('meteor_shower', near(9, -3), 1),
  stand('arrow_rain', near(5, -6), 1, 1.3),
  // ── 地上的 ──
  stand('biting', near(9.5, -0.6), 0.8, 1.15),
  stand('shredding', near(9.5, -5), 0.9, 1.15),
  stand('quaking', near(9, 3.6), 0.42, 1.2),
  stand('ghost_fire', onFloor(0.5, 20), 1.2, 1.3),
  stand('flame_strike', onFloor(0.3, 13), 4.7, 0.9),
  stand('overgrowth', onFloor(0.95, 12), 1.6, 1.5),
  stand('barricade', onFloor(0.56, 18), 1.8, 1.6),
  stand('eruption', onFloor(0.24, 20), 4, 1.3),
  stand('trident_storm', onFloor(0.37, 11), 4.8, 1.2),
  stand('rupture', onCanvas(0.32, 0.26, 24), 3.4, 1.9, { hang: 1.5 }),
  // ── 光束、吐息、劈下来的雷 ──
  beam('corruption', onCanvas(0.52, 0.02, 11), 2, 1.2, 1.4),
  beam('water_jet', onCanvas(0.42, 0.22, 9), 2.1, 1.2, 1.8),
  beam('leeching', onCanvas(0.3, 0.02, 10), 2.4, 1.1),
  beam('killing', onCanvas(0.38, 0.68, 9), 3.4, 0.16, 1.4),
  beam('shocking', onCanvas(0.62, 0.1, 11), 2.2, 1.2),
  beam('fire_breath', onCanvas(0.36, 0.48, 9.5), 1.9, 1.4),
  beam('frost_breath', onCanvas(0.46, 0.74, 10), 2, 1.4),
  beam('wind_blast', onCanvas(0.24, 0.78, 9), 2.8, 0.4),
  beam('thunderbolt', onFloor(0.27, 22), 3.5, 0.2, 3, { grow: 0.05, from: onCanvas(0.25, -0.1, 22) }),
  beam('thunderbolt', onFloor(0.63, 20), 3.7, 0.18, 3, { grow: 0.05, from: onCanvas(0.67, -0.1, 21) }),
  // ── 冲过了头、停在酒狐西南边天上的：推到眼睛那一刻垫在身后 ──
  fly('fireball', near(-14, -10.5, 10.8), 1.9, 2.2, 0.1),
  fly('ice_spike', near(-13.5, -6.5, 6.2), 2, 2, 0.1),
  fly('poison_dart', near(-15, -9, 9), 1.9, 2, 0.1),
  fly('stellar', near(-12.5, -13.5, 12), 2, 1.6, 0.1),
];

/** 擦着酒狐过去的流光：没冲准的那些，笔直射过来，从她身边掠过去砸在身后。launch 几时出手，at 掠过她身边的那一点。停拍时还在半路的也停住。贴着镜头那条路的不要，免得一条光横在镜头前 */
export type Stray = { at: V3; launch: number; speed: number; length: number; width: number; tint: number; seed: number };
/** 镜头走过的那条弧线 */
const lensPath = Array.from({ length: 24 }, (_, i) => passCam(shotFrom.pour + ((shotFrom.thumb - shotFrom.pour) * i) / 23).pos);
/** 从她那儿射到 at 再往后飞，离镜头那条路最近几格 */
const clearOf = (at: V3) => { const from = near(apart, 0, 3.4), d = [at[0] - from[0], at[1] - from[1], at[2] - from[2]] as const, long = d[0] ** 2 + d[1] ** 2 + d[2] ** 2; return Math.min(...lensPath.map((p) => { const k = Math.min(1.6, Math.max(0, ((p[0] - from[0]) * d[0] + (p[1] - from[1]) * d[1] + (p[2] - from[2]) * d[2]) / long)); return Math.hypot(from[0] + k * d[0] - p[0], from[1] + k * d[1] - p[1], from[2] + k * d[2] - p[2]); })); };
/** 停住以后镜头看着酒狐的脸：这道光离那条视线最近几格。近了就是一条光横在眼睛上 */
const clearOfFace = (at: V3) => { const from = near(apart, 0, 4.8); return Math.min(...lensPath.slice(12).flatMap((p) => Array.from({ length: 9 }, (_, i) => vMad(p, [focus[0] - p[0], focus[1] - p[1], focus[2] - p[2]], i / 8))).flatMap((q) => Array.from({ length: 40 }, (_, j) => { const w = vMad(from, [at[0] - from[0], at[1] - from[1], at[2] - from[2]], 0.75 + j / 48); return Math.hypot(w[0] - q[0], w[1] - q[1], w[2] - q[2]); }))); };
export const strays: readonly Stray[] = (() => {
  const rand = mulberry32(3107), count = 72;
  return Array.from({ length: count }, (_, i): Stray => {
    const a = Math.PI * (0.02 + 0.96 * rand()), r = 0.95 + 4.2 * rand() ** 1.4, speed = 46 + 22 * rand();
    return { at: near(0, r * Math.cos(a), 0.5 + 0.85 * r * Math.sin(a)), launch: b(31, 1.7 + (1.7 * i) / count), speed, length: speed * (0.05 + 0.05 * rand()), width: 0.035 + 0.05 * rand(), tint: i, seed: 40 + i };
  // 第 1 镜正对着她的脸：这时候出手的流光头朝镜头，会像一道竖着的光插在她额头上，等切到第 2 镜再放
  }).filter((s) => s.launch > shotFrom.pour && clearOf(s.at) > 0.9 && clearOfFace(s.at) > 1);
})();

/** 第 i 发停在哪（场景坐标）：世界斩照它分南北两半 */
export const frozenAt = (i: number): V3 => wall[i]!.at;
/** 光束伸到几成 */
export const beamReach = (s: Beam, t: number) => easeOutCubic(clamp01((wallSec(t) - b(31, s.beat)) / s.grow));
