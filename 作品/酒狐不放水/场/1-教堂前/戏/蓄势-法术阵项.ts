// 法术墙的数据：第 31 小节她把会的全倒出来，第 32 小节第一拍全部停在半空，像一道拍下来的浪悬在酒狐头上。一条一发：什么法术、几时出手、停在哪、放大几倍。画在 蓄势-法术阵.tsx。纯数据、纯函数。
// 停的位置照大全景那一镜（wallCam）的画面摆：先把那一帧当一张画排好，再倒推每一发从杖尖飞过来要多快，所以别的机位看到的也是同一道浪。
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, easeOutCubic, rad } from '@engine/core/数学.ts';
import { vCross, vMad, vNorm, vSub } from '@库/特效/向量.ts';
import { b, slashSpot } from './交接.ts';
import { groundY } from './小工具.ts';

/** 全场停住的那一刻：第 32 小节第一拍，歌的低频在这里抽空 */
export const stopAt = b(32);
/** 蓄势自己画到什么时候：出刀那一刻起由 世界斩-画面.tsx 接着画，分成南北两半、一发发碎掉 */
export const wallEnd = b(33);
/** 刹住要的那一小截（秒）：停得脆，又不是一帧定死 */
const brake = 0.032;
/** 停住以后还剩多快：看得出不是定格 */
const creep = 0.004;
/** 飞着的东西走的钟：停拍以前是真的秒，停拍那几帧刹住，之后几乎不动 */
export const wallSec = (t: number): number => (t <= stopAt ? t : stopAt + brake * (1 - Math.exp(-(t - stopAt) / brake)) + creep * (t - stopAt));
/** 刹住以后停在哪一秒：每一发按这一刻飞到位来算 */
export const settled = stopAt + brake;

const foot: V3 = [slashSpot[0], slashSpot[1], groundY];
/** 酒狐脚下往东、往北、离地几格 */
export const near = (e: number, n: number, up = 0): V3 => [foot[0] + e, foot[1] + n, foot[2] + up];
/** 每一发都冲着她的头去 */
export const focus = near(0.5, 0.1, 1);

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
/** 围着她的头：az 从正东往北转几度，el 往上几度，离头几格 */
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
/** 从杖尖飞出来的：散开、拐弯、收拢到她身上。turn 末了有几成冲着她（0 = 一直线飞过去） */
export type Flyer = Common & { kind: 'fly'; turn: number };
/** 直接在那儿长出来、砸下来的。age 停住时演到第几秒，hang 停的那一点离它的落脚处多高（按没放大时算） */
export type Stander = Common & { kind: 'stand'; age: number; hang: number };
/** 从杖尖连过去的光束、吐息。grow 几秒伸到头，age 停住时演到第几秒 */
export type Beam = Common & { kind: 'beam'; grow: number; age: number };
export type WallSpell = Flyer | Stander | Beam;

let seeds = 700;
const fly = (id: string, at: V3, beat: number, size = 1, turn = 0.8): Flyer => ({ kind: 'fly', id, at, beat, size, turn, seed: (seeds += 13) });
const stand = (id: string, at: V3, age: number, size = 1, o: { beat?: number; hang?: number } = {}): Stander => ({ kind: 'stand', id, at, beat: o.beat ?? 1, age, size, hang: o.hang ?? 0, seed: (seeds += 13) });
const beam = (id: string, at: V3, beat: number, age: number, size = 1, grow = 0.3): Beam => ({ kind: 'beam', id, at, beat, age, size, grow, seed: (seeds += 13) });

export const wall: readonly WallSpell[] = [
  // ── 贴着她的一圈尖的：剑、冰刺、毒刺、箭，尖都冲着她 ──
  fly('sword', ring(6, 2, 1.35), 1.9, 1.7),
  fly('sword', ring(-38, 24, 2.1), 1.7, 1.7),
  fly('sword', ring(44, 34, 2.4), 1.8, 1.7),
  fly('sword', ring(-8, 58, 2.5), 1.6, 1.7),
  fly('ice_spike', ring(22, 16, 2.2), 1.5, 1.8),
  fly('ice_spike', ring(-58, 8, 2.6), 1.8, 1.8),
  fly('ice_spike', ring(70, 48, 2.9), 1.4, 1.8),
  fly('poison_dart', ring(-20, 38, 2.9), 1.7, 2),
  fly('poison_dart', ring(62, 14, 2.7), 1.6, 2),
  fly('soul_bolt', ring(-30, 6, 3.4), 0.6, 1.6),
  fly('soul_bolt', ring(26, 52, 3.8), 0.7, 1.6),
  // ── 近：浪尖上几样大的 ──
  fly('lavaball', onCanvas(0.84, 0.26, 9.5), 0.5, 2.4),
  fly('wither_skull', onCanvas(0.54, 0.17, 9.5), 0.8, 2.3),
  fly('electrocute', onCanvas(0.9, 0.58, 9), 0.7, 1.8),
  fly('ice_storm', onCanvas(0.1, 0.4, 10), 0.4, 1.2),
  fly('magic_bolt', onCanvas(0.3, 0.28, 9), 0.6, 1.5),
  fly('smack_stone', onCanvas(0.7, 0.4, 10), 1.1, 2.2),
  fly('fireball', onCanvas(0.7, 0.62, 11), 1, 2.4),
  // ── 中 ──
  fly('bouncy_bubble', onCanvas(0.8, 0.46, 13), 0.6, 2.6),
  fly('surging', onCanvas(0.42, 0.24, 13), 0.7, 2),
  fly('steaming', onCanvas(0.66, 0.2, 13), 0.6, 2),
  fly('cyclone', onCanvas(0.22, 0.5, 15), 0.4, 1.6),
  fly('stellar', onCanvas(0.4, 0.12, 14), 0.3, 1.5),
  fly('razor_wind', onCanvas(0.58, 0.36, 14), 1.7, 2),
  fly('blossoming', onCanvas(0.74, 0.28, 15), 0.9, 2),
  fly('bombardment', onCanvas(0.93, 0.42, 15), 0.4, 1.8, 0.3),
  // ── 天上的 ──
  stand('teeth', onCanvas(0.2, 0.14, 10), 1.1, 1.8, { hang: 8.5 }),
  stand('iceology', onCanvas(0.38, 0.08, 12), 1.4, 1.5, { hang: 5 }),
  stand('meteor_shower', near(14, 6), 1),
  stand('arrow_rain', near(9, 7), 1, 1.3),
  // ── 地上的 ──
  stand('biting', near(1.6, 0.6), 0.6),
  stand('biting', near(3, 5), 0.6),
  stand('shredding', near(1, -7), 0.8, 1.1),
  stand('quaking', near(6, 0), 0.42, 1.2),
  stand('ghost_fire', onFloor(0.47, 17), 1.2, 1.8),
  stand('flame_strike', onFloor(0.76, 20), 4.7, 0.9),
  stand('overgrowth', onFloor(0.2, 20), 1.6, 1.5),
  stand('barricade', onFloor(0.4, 26), 1.8, 1.5),
  stand('biomine', onFloor(0.88, 10), 2.4),
  stand('earth_punch', onFloor(0.56, 15), 1.35, 1.6),
  stand('eruption', onFloor(0.5, 34), 4, 1.3),
  stand('trident_storm', onFloor(0.66, 16), 4.8, 1.3),
  stand('rupture', onCanvas(0.58, 0.42, 32), 3.4, 1.9, { hang: 1.5 }),
  // ── 光束、吐息 ──
  beam('corruption', onCanvas(0.22, 0.2, 16), 1.4, 1.2),
  beam('water_jet', onCanvas(0.92, 0.12, 13), 1.5, 1.2),
  beam('leeching', onCanvas(0.76, 0.08, 13), 1.8, 1.1),
  beam('sonic_boom', onCanvas(0.97, 0.7, 13), 2.2, 0.5),
  beam('killing', onCanvas(0.3, 0.42, 17), 3.4, 0.16),
  beam('shocking', onCanvas(0.5, 0.05, 15), 1.6, 1.2),
  beam('fire_breath', onCanvas(0.7, 0.46, 18), 1, 1.4),
  beam('frost_breath', onCanvas(0.46, 0.34, 18), 1, 1.4),
  beam('wind_blast', onCanvas(0.42, 0.55, 16), 2.4, 0.4),
];

/** 第 i 发停在哪（场景坐标）：世界斩照它分南北两半 */
export const frozenAt = (i: number): V3 => wall[i]!.at;
/** 光束伸到几成 */
export const beamReach = (s: Beam, t: number) => easeOutCubic(clamp01((wallSec(t) - b(31, s.beat)) / s.grow));
