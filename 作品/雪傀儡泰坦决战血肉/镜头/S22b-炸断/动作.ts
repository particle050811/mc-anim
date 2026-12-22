// S22b 的动作：第 3 拍断臂那侧被炸得往后甩，整个上身拧过去，脚下犁着雪退半步；第 4 拍膝盖一软，身子砸下去，剩下那只手按进雪里撑住，再把头抬起来。
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, easeOutCubic } from '@engine/core/数学.ts';
import { fromTitan, joltAt, slamTo, strain, titanChain, titanIdle, turnToScene, type Stand, type TitanPose } from '../../角色/姿势.ts';
import { beatAt } from '../../手书/节拍.ts';
import { pressAt } from '../S20b-光束/镜头.ts';
import { rampHeight } from '../雪坡形.ts';

const yaw = 38;
const way = (x: number, y: number, z: number): V3 => turnToScene(yaw, [x, y, z]);
/** 膝盖一软的那一刻、手按进雪里的那一刻：听得见的是手撑住那一下，落在拍上，膝盖提前软 */
export const plantAt = beatAt(22, 4) + 0.02, buckleAt = plantAt - 0.1;

export const standAt = (film: number): Stand => {
  const blown = easeOutCubic(clamp01((film - beatAt(22, 3) + 0.04) / 0.5)), down = slamTo(film, buckleAt + 0.04, 0.12, 0.25);
  return { at: [pressAt[0] + 1 - 7 * blown, pressAt[1], pressAt[2] - 3.6 * down], yaw };
};
/** 手按在雪坡哪里 */
export const plantSpot = (() => {
  const [x, y] = fromTitan({ at: [pressAt[0] - 6, pressAt[1], 0], yaw }, [13, -18, 0]);
  return [x, y, rampHeight(x, y) + 0.4] as V3;
})();
export const titanAt = (film: number): TitanPose => {
  const stand = standAt(film), base = titanIdle(film, stand, { amount: 0.3 }), shake = strain(film), at = (x: number, y: number, z: number) => fromTitan(stand, [x, y, z]);
  const hit: TitanPose = { ...base, tilt: [2, 0], pitch: [0, 0, 6], twist: -8, headYaw: 6, left: { hand: at(18, -14, 31), point: way(0.4, -0.8, 0.5), palm: way(-0.2, -1, 0), spread: 1, curl: 0.2 } };
  const wrung: TitanPose = { ...base, tilt: [-8, -9], roll: [-1, -3, -10], pitch: [-1, -4, -8], twist: -48, headYaw: 4, left: { hand: at(17, -17, 38), elbow: way(1, 0.2, 0.3), point: way(0.3, -0.5, 0.9), palm: way(-0.4, -1, 0), spread: 1, curl: 0.05 } };
  const buckled: TitanPose = { ...base, tilt: [15, 7], roll: [1, 2, 8], pitch: [2, 5, 20], twist: 10, headYaw: 0, squash: -0.09, left: { hand: plantSpot, elbow: way(1, 0.3, 0.6), point: way(0.4, -1, -0.15), palm: [0, 0, -1], spread: 1, curl: 0.3 } };
  const held: TitanPose = { ...buckled, tilt: [10 + 0.4 * shake, 5], roll: [1, 1, 2], pitch: [2, 4, -6], twist: 2, headYaw: -16, squash: -0.03 + 0.004 * shake };
  return titanChain(film, stand, hit, [
    { at: beatAt(22, 3) + 0.14, pose: wrung, windup: 0.16, back: 0, over: 0.2 },
    { at: buckleAt + 0.05, pose: buckled, windup: 0.18, back: 0.05, over: 0.12 },
    { at: beatAt(22, 4.7), pose: held, windup: 0.24, back: 0.08, over: 0.08 },
  ]);
};
/** 手按下去溅雪 */
export const plantJolt = (film: number) => joltAt(film, plantAt, 0.15);
