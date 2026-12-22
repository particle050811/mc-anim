// S19b 的动作，一拍一个姿势：切入时被触手往右拽歪；第 3 拍后半往后一仰、硬拽；第 4 拍手臂猛地挣开甩过头顶；末了低头瞪过去，手张着。
// 右手一直抠着腰上那根触手。触手照 boundAt 缠，挣开以后冰壳留在原地碎。
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01 } from '@engine/core/数学.ts';
import { joltAt, strain, titanChain, titanIdle, turnToScene, type Stand, type TitanPose } from '../../角色/姿势.ts';
import { beatAt } from '../../手书/节拍.ts';

export const stand: Stand = { at: [0, 0, 0], yaw: 24 };
export const breakAt = beatAt(19, 4);
const way = (x: number, y: number, z: number): V3 => turnToScene(stand.yaw, [x, y, z]);

/** 右手抠在腰间那圈触手上 */
const claw = (x: number, z: number) => ({ hand: way(x, -13.4, z), elbow: way(-1, 0.1, -0.1), point: way(0.75, -0.25, -0.6), palm: way(0.15, 1, 0), spread: 0.85, curl: 0.6 });
const bound = { elbow: way(0.3, 0.3, 1), palm: way(0.1, -0.7, -0.7), spread: 1 };
const poses = (film: number) => {
  const base = titanIdle(film, stand, { amount: 0.35 }), shake = strain(film);
  const dragged: TitanPose = { ...base, tilt: [4, 8], roll: [2, 4, 7], pitch: [2, 4, 12], twist: 8, headYaw: 6, left: { ...bound, hand: [27, -7, 21], point: [0.85, -0.2, -0.35], curl: 0.2 }, right: claw(-3, 21) };
  const hauling: TitanPose = { ...base, tilt: [-11 + 0.4 * shake, -9], roll: [-2, -3, -5], pitch: [-1, -4, -12], twist: -14, headYaw: 20, left: { ...bound, hand: [21 + 0.3 * shake, -9, 28.5], point: [0.7, -0.45, 0.45], curl: 0.75 }, right: claw(-1, 21.5) };
  const freed: TitanPose = { ...base, tilt: [-4, -13], roll: [-3, -5, -8], pitch: [-2, -4, -14], twist: -26, headYaw: 14, left: { hand: way(16, -7, 45), elbow: way(1, 0.3, -0.1), point: way(-0.1, -0.1, 1), palm: way(0, -1, 0), spread: 0.35, curl: 0.05 }, right: claw(1, 22) };
  const glare: TitanPose = { ...base, tilt: [5, 2], roll: [1, 1, 3], pitch: [2, 4, 5], twist: 4, headYaw: -4, left: { hand: way(23, -9, 40), elbow: way(0.7, 0.4, -0.7), point: way(0.5, -0.5, 0.75), palm: way(-0.3, -1, -0.1), spread: 1, curl: 0.25 }, right: claw(-1, 22) };
  return { dragged, hauling, freed, glare };
};
/** 没挣开时的姿势 */
export const boundAt = (film: number): TitanPose => {
  const { dragged, hauling } = poses(film);
  return titanChain(film, stand, dragged, [{ at: beatAt(19, 3.45), pose: hauling, windup: 0.24, back: 0.2, over: 0.1 }]);
};
export const titanAt = (film: number): TitanPose => {
  const { freed, glare } = poses(film);
  return titanChain(film, stand, boundAt(film), [
    { at: breakAt + 0.05, pose: freed, windup: 0.2, back: 0.16, over: 0.18 },
    { at: beatAt(19, 4.6), pose: glare, windup: 0.22, back: 0.05, over: 0.1 },
  ]);
};
/** 触手勒紧：切入一把，反拍再一把 */
export const squeezeAt = (film: number) => joltAt(film, beatAt(19, 3) + 0.1, 0.2) + 0.8 * joltAt(film, beatAt(19, 3.5), 0.2) * (1 - clamp01((film - breakAt) / 0.1));
