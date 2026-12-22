// S21b 的动作：第 3 拍冰枪从冠顶扎进来，整颗头往后一仰、从眼睛正中劈成两半，光从裂口涌出来；枪接着往下捅，第 4 拍枪尖从山腰戳出来，头慢慢往前垂，獠牙一颗颗松掉。
// 冰枪走在冠的裂缝那个面里，从眼珠后面穿过去：位置从冠的姿势算，冠转了枪跟着转。
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, easeOutCubic, rad, smoothstep } from '@engine/core/数学.ts';
import { battleMountain, onMountain } from '../../地点/巨山.ts';
import { beatAt, hitPulse } from '../../手书/节拍.ts';
import { addV, scaleV } from '../../角色/手臂反解.ts';
import { slamTo, strain, turnToScene } from '../../角色/姿势.ts';

export const hitAt = beatAt(21, 3), driveAt = beatAt(21, 4);

export type Head = { yaw: number; bow: number; roll: number };
/** 朝向和 S22a 一样，切过去不跳 */
const yaw = -50;
/** 两下之间绷着的姿势：仰着、往一边歪 */
const rest = { bow: -12, roll: 13 };
/** 冠这一刻的姿势：挨那一下猛地往后仰、弹回来绷着；枪再捅一截，又一仰，随后垂下来 */
export const headAt = (film: number): Head => {
  const hit = hitPulse(film, hitAt + 0.05, 0.42, 0.16), drive = hitPulse(film, driveAt + 0.06, 0.4, 0.24), sag = smoothstep(driveAt, driveAt + 0.66, film), pain = strain(film);
  return { yaw: yaw + 5 * hit - 4 * drive, bow: rest.bow - 14 * hit - 7 * drive + 10 * sag + 0.7 * pain, roll: rest.roll + 6 * hit - 5 * drive - 3 * sag + 0.5 * pain };
};
/** 冠自己的方向（−y 是脸朝的那边、+z 朝头顶）→ 舞台，照 獠牙冠.tsx 的转法 */
export const wayOn = ({ yaw: turn, bow, roll }: Head, [x, y, z]: V3): V3 => {
  const [cb, sb, cr, sr] = [Math.cos(rad(bow)), Math.sin(rad(bow)), Math.cos(rad(roll)), Math.sin(rad(roll))], up = z * cr - x * sr;
  return turnToScene(turn, [x * cr + z * sr, y * cb - up * sb, y * sb + up * cb]);
};
/** 冠身上的点 → 舞台 */
export const pointOn = (head: Head, p: V3): V3 => addV(battleMountain.seat, wayOn(head, p));

const settled: Head = { yaw, ...rest };
const slant = rad(17);
/** 枪身多粗：1 = 四十米 */
export const shaftScale = 0.38;
/** 枪往哪扎；枪身上贴着眼珠后面的那一点 */
export const lanceDir = wayOn(settled, [0, -Math.sin(slant), -Math.cos(slant)]);
const behindEye = pointOn(settled, [0, 4.5, 15.5]);
/** 从眼珠后面顺着枪往下走 s 米 */
const alongLance = (s: number): V3 => addV(behindEye, scaleV(lanceDir, s));
/** 枪尖从山腰左边的棱上穿出来：衬着天，看得见整个尖。绕山的方位、离山脚多高 */
export const exitTurn = -170, exitHigh = 138;
export const exitAt = onMountain('battle', exitTurn, exitHigh);
/** 穿出来那一截比枪身再往外撇一点，画面上和头顶那截连成一条线 */
export const spearDir: V3 = [-0.62, 0.05, -0.78];

/** 枪又往下捅了多少 0～1：砸中以后一直在往下走，第 4 拍捅穿 */
export const driven = (film: number) => slamTo(film, driveAt + 0.08, 0.5, 0.05, 0);
/** 上半截：尖藏在山里，尾巴戳在头顶外面；下半截：捅穿以后露出来的枪尖 */
export const shaftTip = (film: number) => alongLance(26 + 9 * driven(film) - 14 * (1 - easeOutCubic(clamp01((film - hitAt + 0.02) / 0.2))));
export const spearTip = (film: number): V3 => addV(exitAt, scaleV(spearDir, -8 + 36 * driven(film)));

/** 裂口往外涌光：砸中一股、捅穿一股，两股连着，中间不断 */
export const gush = (film: number) => 0.9 * hitPulse(film, hitAt + 0.1, 0.5, 0.12) + 1.1 * hitPulse(film, driveAt + 0.08, 0.6, 0.26);
/** 两半分开多少：砸中劈开，再捅一截劈得更开 */
export const cleft = (film: number) => 1.15 * easeOutCubic(clamp01((film - hitAt + 0.02) / 0.24)) + 0.45 * driven(film) + 0.1 * gush(film);
