// S21b 的动作：第 3 拍冰枪从冠顶扎进来，整颗头往后一仰、从眼睛正中劈成两半；反拍光从裂口喷一次；第 4 拍枪再往下捅一截，枪尖从山腰戳出来，头往前一垂，獠牙一颗颗松掉。
// 冰枪走在冠的裂缝那个面里，从眼珠后面穿过去：位置从冠的姿势算，冠转了枪跟着转。
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, easeOutCubic, rad, smoothstep } from '@engine/core/数学.ts';
import { battleMountain, onMountain } from '../../地点/巨山.ts';
import { beatAt } from '../../手书/节拍.ts';
import { joltAt, strain } from '../../角色/姿势.ts';

export const hitAt = beatAt(21, 3), gushAt = beatAt(21, 3.5), driveAt = beatAt(21, 4), lastAt = beatAt(21, 4.5);

export type Head = { yaw: number; bow: number; roll: number };
/** 朝向和 S22a 一样，切过去不跳 */
const yaw = -50;
/** 两下之间绷着的姿势：仰着、往一边歪 */
const rest = { bow: -12, roll: 13 };
/** 冠这一刻的姿势：挨那一下猛地往后仰、弹回来绷着；枪再捅一截，又一仰，随后垂下来 */
export const headAt = (film: number): Head => {
  const hit = joltAt(film, hitAt + 0.05, 0.2, 0.06), drive = joltAt(film, driveAt + 0.03, 0.18, 0.05), sag = smoothstep(driveAt + 0.12, driveAt + 0.55, film), pain = strain(film);
  return { yaw: yaw + 5 * hit - 4 * drive, bow: rest.bow - 14 * hit - 9 * drive + 8 * sag + 0.7 * pain, roll: rest.roll + 6 * hit - 5 * drive - 3 * sag + 0.5 * pain };
};
/** 冠的本地坐标 → 舞台 */
export const headFrame = ({ yaw: turn, bow, roll }: Head) =>
  new THREE.Matrix4().makeTranslation(...battleMountain.seat).multiply(new THREE.Matrix4().makeRotationZ(rad(turn))).multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rad(bow), rad(roll), 0)));
export const pointOn = (m: THREE.Matrix4, p: V3): V3 => new THREE.Vector3(...p).applyMatrix4(m).toArray() as V3;
export const wayOn = (m: THREE.Matrix4, d: V3): V3 => new THREE.Vector3(...d).transformDirection(m).toArray() as V3;

const settled = headFrame({ yaw, ...rest });
const slant = rad(17);
/** 枪身多粗：1 = 四十米 */
export const shaftScale = 0.38;
/** 枪往哪扎；枪身上贴着眼珠后面的那一点 */
export const lanceDir = wayOn(settled, [0, -Math.sin(slant), -Math.cos(slant)]);
const behindEye = pointOn(settled, [0, 4.5, 15.5]);
/** 从眼珠后面顺着枪往下走 s 米 */
const alongLance = (s: number): V3 => [behindEye[0] + lanceDir[0] * s, behindEye[1] + lanceDir[1] * s, behindEye[2] + lanceDir[2] * s];
/** 枪尖从山腰左边的棱上穿出来：衬着天，看得见整个尖。绕山的方位、离山脚多高 */
export const exitTurn = -170, exitHigh = 138;
export const exitAt = onMountain('battle', exitTurn, exitHigh);
/** 穿出来那一截比枪身再往外撇一点，画面上和头顶那截连成一条线 */
export const spearDir: V3 = [-0.62, 0.05, -0.78];

/** 枪又往下捅了多少 0～1，冲过头再收一点 */
export const driven = (film: number) => {
  const t = film - driveAt;
  return easeOutCubic(clamp01((t + 0.05) / 0.13)) + (t > 0.08 ? 0.08 * Math.exp(-(t - 0.08) / 0.12) * Math.sin((t - 0.08) * 26) : 0);
};
/** 上半截：尖藏在山里，尾巴戳在头顶外面；下半截：捅穿以后露出来的枪尖 */
export const shaftTip = (film: number) => alongLance(26 + 9 * driven(film) - 14 * (1 - easeOutCubic(clamp01((film - hitAt + 0.02) / 0.09))));
export const spearTip = (film: number): V3 => {
  const out = -8 + 36 * driven(film);
  return [exitAt[0] + spearDir[0] * out, exitAt[1] + spearDir[1] * out, exitAt[2] + spearDir[2] * out];
};

/** 裂口往外喷光：切入、反拍、第 4 拍、第 4 拍反拍各一股，喷完缩回去 */
const gushes = [[hitAt + 0.08, 1], [gushAt, 0.8], [driveAt + 0.02, 1.25], [lastAt, 1.05]] as const;
export const gush = (film: number) => {
  let most = 0;
  for (const [at, size] of gushes) if (film > at - 0.03) most = Math.max(most, size * clamp01((film - at + 0.03) / 0.05) * Math.exp(-Math.max(0, film - at - 0.05) / 0.17));
  return most;
};
/** 两半分开多少：砸中劈开，再捅一截劈得更开 */
export const cleft = (film: number) => 1.15 * easeOutCubic(clamp01((film - hitAt + 0.02) / 0.1)) + 0.45 * driven(film) + 0.1 * gush(film);
