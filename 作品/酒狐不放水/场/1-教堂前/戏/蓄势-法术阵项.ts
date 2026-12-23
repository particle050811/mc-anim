// 法术墙的数据：第 31 小节她把会的全倒出来，第 32 小节第一拍全部停在半空，像一道拍下来的浪悬在酒狐头上。一条一发：什么法术、几时出手、停在哪、放大几倍。画在 蓄势-法术阵.tsx。纯数据、纯函数。
// 停的位置照大全景那一镜（wallCam）的画面摆：先把那一帧当一张画排好，再倒推每一发从她身边的阵里飞过来要多快，所以别的机位看到的也是同一道浪。
// 排法：人在左下，四周空出一圈暗的，只留几把尖的指着她；外面一层大的，火在右、紫和白在上、绿和石头贴着地；再远的越来越小，收到她身边。
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, easeOutCubic, mulberry32, rad } from '@engine/core/数学.ts';
import { vCross, vMad, vNorm, vSub } from '@库/特效/向量.ts';
import { b, slashSpot } from './交接.ts';
import { groundY } from './小工具.ts';

/** 全场停住的那一刻：第 32 小节第一拍，歌的低频在这里抽空 */
export const stopAt = b(32);
/** 蓄势自己画到什么时候：出刀那一刻起由 世界斩-画面.tsx 接着画，分成南北两半、一发发碎掉 */
export const wallEnd = b(33);
/** 刹住要的那一小截（秒）：停得脆，又不是一帧定死 */
export const brake = 0.032;
/** 停住以后还剩多快：看得出不是定格 */
const creep = 0.004;
/** 飞着的东西走的钟：停拍以前是真的秒，停拍那几帧刹住，之后几乎不动 */
export const wallSec = (t: number): number => (t <= stopAt ? t : stopAt + brake * (1 - Math.exp(-(t - stopAt) / brake)) + creep * (t - stopAt));
/** 刹住以后停在哪一秒：每一发按这一刻飞到位来算 */
export const settled = stopAt + brake;

const foot: V3 = [slashSpot[0], slashSpot[1], groundY];
/** 酒狐脚下往东、往北、离地几格 */
export const near = (e: number, n: number, up = 0): V3 => [foot[0] + e, foot[1] + n, foot[2] + up];
/** 每一发都冲着她的脸去 */
export const focus = near(0.56, 0.13, 1.02);

/** 大全景停住那一刻的机位：人在左下，她在右边，浪从右边远处卷过来、压到人头顶 */
export const wallCam = { pos: near(-7, -7.2, 0.6), tgt: near(9, -0.5, 6.6), fov: 76 } as const;
const [ahead, right, upward, half] = (() => {
  const f = vNorm(vSub(wallCam.tgt, wallCam.pos)), r = vNorm(vCross(f, [0, 0, 1]));
  return [f, r, vCross(r, f), Math.tan(rad(wallCam.fov) / 2)] as const;
})();
/** 大全景画面里的一点（左上 0,0、右下 1,1）、离镜头多深 → 场景 */
export const onCanvas = (u: number, v: number, depth: number): V3 => vMad(vMad(vMad(wallCam.pos, ahead, depth), right, (2 * u - 1) * half * (16 / 9) * depth), upward, (1 - 2 * v) * half * depth);
/** 画面横着 u 那一列、深 depth 处的地面 */
export const onFloor = (u: number, depth: number): V3 => {
  const p = onCanvas(u, 0.5, depth), k = (groundY - p[2]) / upward[2];
  return vMad(p, upward, k);
};
/** 围着她的脸：az 从正东往北转几度，el 往上几度，离脸几格 */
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
const stand = (id: string, at: V3, age: number, size = 1, o: { beat?: number; hang?: number; aura?: string } = {}): Stander => ({ kind: 'stand', id, at, beat: o.beat ?? 1, age, size, hang: o.hang ?? 0, aura: o.aura, seed: next() });
const beam = (id: string, at: V3, beat: number, age: number, size = 1, o: { grow?: number; from?: V3 } = {}): Beam => ({ kind: 'beam', id, at, beat, age, size, grow: o.grow ?? 0.3, from: o.from, seed: next() });
const slab = (at: V3, beat: number, from: V3, axis: V3, turns: number, tilt: V3, size = 1): Slab => ({ kind: 'slab', id: 'monolith', at, beat, from, axis, turns, tilt, size, seed: next() });

/** 停在她鼻尖前的那把剑：剑尖离鼻子一拃 */
export const noseSword = fly('sword', ring(-3, 1, 1.02), 1.9, 1.5, 0.94);

export const wall: readonly WallSpell[] = [
  // ── 指着她的一圈：剑、冰刺、毒刺 ──
  noseSword,
  fly('sword', ring(-40, 20, 1.9), 1.7, 1.6, 0.9),
  fly('sword', ring(38, 26, 2), 1.8, 1.6, 0.9),
  fly('sword', ring(-14, 52, 2.2), 1.6, 1.6, 0.9),
  fly('sword', ring(78, 40, 2.5), 1.5, 1.6, 0.9),
  fly('sword', ring(-78, 34, 2.5), 1.4, 1.6, 0.9),
  fly('ice_spike', ring(18, 12, 2.6), 1.5, 1.4, 0.9),
  fly('ice_spike', ring(-62, 6, 2.8), 1.8, 1.4, 0.9),
  fly('ice_spike', ring(58, 58, 3), 1.4, 1.4, 0.9),
  fly('poison_dart', ring(-26, 32, 3.6), 1.7, 1.2, 0.8),
  // ── 近：浪尖上几样大的 ──
  fly('lavaball', onCanvas(0.83, 0.25, 9.5), 0.55, 2.4, 0.12),
  fly('wither_skull', onCanvas(0.55, 0.16, 9), 0.8, 2.4, 0.2),
  fly('electrocute', onCanvas(0.9, 0.6, 9), 0.7, 1.8, 0.2),
  fly('ice_storm', onCanvas(0.12, 0.4, 11), 0.55, 1.9, 0.25),
  fly('magic_bolt', onCanvas(0.29, 0.27, 9), 0.6, 1.5, 0.3),
  fly('smack_stone', onCanvas(0.7, 0.4, 10), 1.1, 2.4, 0.2),
  fly('fireball', onCanvas(0.68, 0.6, 11), 1, 2.4, 0.2),
  slab(onCanvas(0.45, 0.34, 9.5), 1.1, near(17, 5, 1), [0.3, 0.9, 0.2], 0.8, [0.5, -0.9, 0.8], 1.25),
  slab(onCanvas(0.97, 0.3, 9), 0.9, near(19, -7, 1), [0.8, 0.2, 0.5], 0.7, [0.7, -0.7, 0.4], 1.25),
  slab(onCanvas(0.13, 0.2, 12), 1.3, near(15, 9, 1), [0.2, 1, 0.3], 0.9, [-0.8, 0.9, 0.1], 1.25),
  // ── 中 ──
  fly('bouncy_bubble', onCanvas(0.8, 0.45, 13), 0.65, 2.6, 0.2),
  fly('surging', onCanvas(0.4, 0.17, 13), 0.7, 2.2, 0.3),
  fly('steaming', onCanvas(0.67, 0.19, 13), 0.6, 2, 0.2),
  fly('cyclone', onCanvas(0.22, 0.52, 16), 0.55, 1.8, 0.2),
  fly('stellar', onCanvas(0.36, 0.36, 15), 0.5, 1.4, 0.3),
  fly('razor_wind', onCanvas(0.6, 0.33, 14), 1.7, 2, 0.2),
  fly('blossoming', onCanvas(0.75, 0.24, 16), 0.9, 2, 0.15),
  fly('bombardment', onCanvas(0.93, 0.44, 15), 0.5, 1.8, 0.05),
  fly('soul_bolt', onCanvas(0.5, 0.47, 13), 0.7, 2.2, 0.35),
  // ── 南边天上：大全景的框外头，末了从她左前方看全身剪影时垫在身后 ──
  fly('lavaball', near(-3.2, -12.5, 6.8), 0.75, 2, 0.12),
  fly('electrocute', near(-16, -7, 3.6), 0.6, 1.7, 0.1),
  fly('wither_skull', near(1.2, -14.5, 8.6), 0.9, 2.2, 0.15),
  fly('magic_bolt', near(-5.4, -11, 8.8), 0.65, 1.6, 0.2),
  fly('surging', near(-0.6, -15, 4.2), 0.85, 2, 0.2),
  fly('soul_bolt', near(-8.8, -14, 11.5), 0.55, 2.2, 0.2),
  slab(near(-6.6, -16, 11), 0.95, near(18, -12, 1), [0.5, 0.6, 0.4], 0.8, [0.5, 1.1, -0.4], 1.25),
  // ── 天上的 ──
  stand('teeth', onCanvas(0.34, 0.1, 10), 1.1, 2, { hang: 8, aura: '#8a1420' }),
  stand('iceology', onCanvas(0.2, 0.09, 13), 1.4, 1.6, { hang: 5 }),
  stand('meteor_shower', near(14, 6), 1),
  stand('arrow_rain', near(9, 7), 1, 1.3),
  // ── 地上的 ──
  stand('biting', near(5, -4), 0.8, 1.15),
  stand('biting', near(3, 6), 0.8, 1.15),
  stand('shredding', near(0, -10), 0.9, 1.15),
  stand('quaking', near(7, 3), 0.42, 1.2),
  stand('ghost_fire', onFloor(0.55, 20), 1.2, 2),
  stand('flame_strike', onFloor(0.76, 20), 4.7, 0.9),
  stand('overgrowth', onFloor(0.17, 21), 1.6, 1.5),
  stand('barricade', onFloor(0.43, 27), 1.8, 1.6),
  stand('biomine', onFloor(0.86, 10.5), 2.4),
  stand('eruption', onFloor(0.5, 34), 4, 1.3),
  stand('trident_storm', onFloor(0.68, 15), 4.8, 1.3),
  stand('rupture', onCanvas(0.58, 0.42, 32), 3.4, 1.9, { hang: 1.5 }),
  // ── 光束、吐息、劈下来的雷 ──
  beam('corruption', onCanvas(0.62, 0.02, 15), 1.4, 1.2, 1.4),
  beam('water_jet', onCanvas(0.93, 0.1, 13), 1.5, 1.2, 2),
  beam('leeching', onCanvas(0.77, 0.06, 13), 1.8, 1.1),
  beam('sonic_boom', onCanvas(0.98, 0.7, 13), 2.2, 0.58),
  beam('killing', onCanvas(0.3, 0.44, 17), 3.4, 0.16, 1.4),
  beam('shocking', onCanvas(0.5, 0.04, 15), 1.6, 1.2),
  beam('fire_breath', onCanvas(0.7, 0.46, 18), 1, 1.4),
  beam('frost_breath', onCanvas(0.45, 0.4, 18), 1, 1.4),
  beam('wind_blast', onCanvas(0.42, 0.56, 16), 2.4, 0.4),
  beam('thunderbolt', onFloor(0.49, 30), 3.5, 0.2, 3, { grow: 0.05, from: onCanvas(0.47, -0.1, 30) }),
  beam('thunderbolt', onFloor(0.94, 26), 3.7, 0.18, 3, { grow: 0.05, from: onCanvas(0.99, -0.1, 28) }),
  // ── 冲过了头、停在她西南边天上的：同样只为最后那一镜 ──
  fly('fireball', near(-14, -10.5, 10.8), 0.6, 2.2, 0.1),
  fly('ice_spike', near(-13.5, -6.5, 6.2), 0.8, 2, 0.1),
  fly('poison_dart', near(-15, -9, 9), 0.7, 2, 0.1),
  fly('stellar', near(-12.5, -13.5, 12), 0.75, 1.6, 0.1),
];

/** 擦着她过去的流光：没冲准的那些，笔直射过来，从她身边掠过去砸在身后。launch 几时出手，at 掠过她身边的那一点。停拍时还在半路的也停住，切到特写就不画了，免得横在镜头前 */
export type Stray = { at: V3; launch: number; speed: number; length: number; width: number; tint: number; seed: number };
export const strays: readonly Stray[] = (() => {
  const rand = mulberry32(3107), count = 64;
  return Array.from({ length: count }, (_, i): Stray => {
    const a = Math.PI * (0.02 + 0.96 * rand()), r = 0.95 + 4.2 * rand() ** 1.4, speed = 46 + 22 * rand();
    return { at: near(0, r * Math.cos(a), 0.5 + 0.85 * r * Math.sin(a)), launch: b(31, 0.6 + (2.1 * i) / count), speed, length: speed * (0.05 + 0.05 * rand()), width: 0.035 + 0.05 * rand(), tint: i, seed: 40 + i };
  });
})();

/** 第 i 发停在哪（场景坐标）：世界斩照它分南北两半 */
export const frozenAt = (i: number): V3 => wall[i]!.at;
/** 光束伸到几成 */
export const beamReach = (s: Beam, t: number) => easeOutCubic(clamp01((wallSec(t) - b(31, s.beat)) / s.grow));
