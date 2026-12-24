// 蓄势的机位，三镜，一镜讲一件事：1 隔着酒狐左腰上那把带鞘的刀，用长焦看亚波伦；2 从酒狐左后方起一镜到底，全场停住时镜头不停，从停在半空的法术中间穿过去，推到酒狐的眼睛；3 贴着左手看推镡。
// 法术停在哪要照第 2 镜的画面摆（蓄势-法术阵项.ts），所以和 蓄势.ts 分开放。纯函数。
import type { Cam } from '@engine/core/机位.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { lerp, rad } from '@engine/core/数学.ts';
import { vCross } from '@库/特效/向量.ts';
import { b, onGround, perch, slashSpot } from './交接.ts';
import { aspect, cam, flowing } from './小工具.ts';

/** 全场停住的那一刻：第 32 小节第一拍，歌的低频在这里抽空 */
export const stopAt = b(32);
/** 三镜各从几时起 */
export const shotFrom = { look: b(31), pour: b(31, 2), thumb: b(32, 2) } as const;

const foot = onGround(slashSpot);
/** 酒狐脚下往东、往北、离地几格 */
export const near = (e: number, n: number, up = 0): V3 => [foot[0] + e, foot[1] + n, foot[2] + up];
/** 压低以后酒狐的脸 */
export const focus = near(0.56, 0.13, 1.02);
/** 亚波伦离酒狐几格 */
export const apart = perch[0] - slashSpot[0];

type Aim = { turn: number; pitch: number; fov: number };
const axesOf = ({ turn, pitch }: Aim) => {
  const a = rad(turn), e = rad(pitch), ahead: V3 = [Math.cos(e) * Math.cos(a), Math.cos(e) * Math.sin(a), Math.sin(e)], right: V3 = [Math.sin(a), -Math.cos(a), 0];
  return { ahead, right, up: vCross(right, ahead) };
};
/** 画面上一点（左上 0,0、右下 1,1）每离镜头一格往哪挪 */
const rayOf = (aim: Aim, u: number, v: number): V3 => {
  const { ahead, right, up } = axesOf(aim), half = Math.tan(rad(aim.fov) / 2), x = (2 * u - 1) * half * aspect, y = (1 - 2 * v) * half;
  return [0, 1, 2].map((i) => ahead[i]! + x * right[i]! + y * up[i]!) as unknown as V3;
};
/** 倒推镜头架在哪：p 要落在画面 (u, v)、离镜头 depth 格；镜头朝正东往北 turn 度、抬 pitch 度 */
const framed = (p: V3, u: number, v: number, depth: number, aim: Aim): Cam => {
  const ray = rayOf(aim, u, v), { ahead } = axesOf(aim), at = (i: number) => p[i]! - depth * ray[i]!, pos: V3 = [at(0), at(1), at(2)];
  return cam(pos, [pos[0] + ahead[0], pos[1] + ahead[1], pos[2] + ahead[2]], aim.fov);
};

// ── 1 隔着刀看她 ──
/** 镜头在酒狐身后十格、偏她左手边，右边近处是腰上的刀。先凑近了看亚波伦的眼睛往哪瞄；她一蹦，镜头跟着往后一缩、往上一抬，把她脚底下那一截也让进来。back 缩到几成 */
export const lookCam = (back: number, k: number): Cam => cam(near(-10 + 0.4 * k, 1.3, 0.67), near(apart, lerp(-0.92, -1.3, back), lerp(1.08, 2.15, back)), lerp(5.8 - 0.25 * k, 10, back));

// ── 2 一镜到底 ──
const frame = (n: number) => b(31) + n / 60;
/** 镜头转多快（每帧几度）：先几乎不动，停拍前就转起来，全场停住时已经在路上；快的那一截一帧不到两度，看得清 */
const turning: readonly (readonly [frame: number, speed: number])[] = [[51, 0.1], [78, 0.25], [98, 1.25], [108, 1.85], [137, 1.85], [153.5, 0.35]];
const turnAt = (t: number): number => {
  let turn = -26;
  const now = (t - b(31)) * 60;
  if (now <= turning[0]![0]) return turn - turning[0]![1] * (now - turning[0]![0]);
  for (let i = 0; i + 1 < turning.length; i++) {
    const [f0, v0] = turning[i]!, [f1, v1] = turning[i + 1]!, x = Math.min(now, f1) - f0;
    if (x <= 0) break;
    turn -= v0 * x + ((v1 - v0) * x * x) / (2 * (f1 - f0));
  }
  const [end, rest] = turning.at(-1)!;
  return now > end ? turn - rest * (now - end) : turn;
};
const track = (...keys: (readonly [frame: number, value: number])[]) => flowing(keys.map(([f, v]) => [frame(f), v] as const), 0.11);
const pitch = track([40, 4], [55, 4], [102, 9], [126, 5], [150, -1], [160, -1]), fov = track([40, 50], [55, 50], [102, 56], [128, 46], [150, 28], [162, 27.5]);
const depth = track([40, 5.3], [55, 5.2], [102, 4.6], [128, 2.7], [148, 1.5], [165, 1.3]), across = track([40, 0.755], [60, 0.755], [102, 0.72], [132, 0.55], [150, 0.5], [160, 0.5]), down = track([40, 0.56], [60, 0.56], [102, 0.63], [132, 0.52], [150, 0.49], [160, 0.49]);
/** 盯着酒狐身上哪儿：先是腰，压低以后是脸 */
const toFace = track([40, 0], [80, 0], [104, 1], [160, 1]);
export const passCam = (t: number): Cam => {
  const k = toFace(t);
  return framed(near(0.56 * k, 0.13 * k, 1.02), across(t), down(t), depth(t), { turn: turnAt(t), pitch: pitch(t), fov: fov(t) });
};
/** 全场停住那一刻的画面：画面上一点、离镜头多深 → 场景。法术照这张画摆 */
const still = { turn: turnAt(stopAt), pitch: pitch(stopAt), fov: fov(stopAt) } as const, lens = passCam(stopAt).pos;
export const onCanvas = (u: number, v: number, deep: number): V3 => { const ray = rayOf(still, u, v); return [lens[0] + deep * ray[0], lens[1] + deep * ray[1], lens[2] + deep * ray[2]]; };
/** 画面横着 u 那一列、深 deep 处的地面 */
export const onFloor = (u: number, deep: number): V3 => { const p = onCanvas(u, 0.5, deep), { up } = axesOf(still), k = (foot[2] - p[2]) / up[2]; return [p[0] + k * up[0], p[1] + k * up[1], p[2] + k * up[2]]; };

// ── 3 推镡 ──
/** 从酒狐左手边稍后看：鞘横着，镡和鞘口之间的缝正对镜头，上头是下巴 */
export const thumbCam = (k: number): Cam => cam(near(-0.36 + 0.04 * k, 1.14 - 0.12 * k, 1.0 - 0.03 * k), near(-0.02 - 0.04 * k, 0.19, 0.82 - 0.04 * k), 34);
