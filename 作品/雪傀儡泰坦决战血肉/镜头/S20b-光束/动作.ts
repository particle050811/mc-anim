// S20b 的动作，一拍一个姿势：第 3 拍胸口挨上光束，整个被顶得往后滑半步、仰过去；反拍把头埋下来，右臂横在胸前挡着，左手举过头顶；第 4 拍往前跨一大步，左手拍在獠牙冠的眉骨上，右手抵住下沿。
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, easeOutCubic } from '@engine/core/数学.ts';
import { fromTitan, joltAt, slamTo, strain, titanChain, titanIdle, turnToScene, type Stand, type TitanPose } from '../../角色/姿势.ts';
import { battleMountain } from '../../地点/巨山.ts';
import { beatAt } from '../../手书/节拍.ts';
import { pressAt } from './镜头.ts';

const [cx, , cz] = battleMountain.crown;
const yaw = 50;
const way = (x: number, y: number, z: number): V3 => turnToScene(yaw, [x, y, z]);
/** 光束打实的那一刻、跨步落地的那一刻 */
export const struckAt = beatAt(20, 3) + 0.12, stepHit = beatAt(20, 4) + 0.03;

/** 跨步 0～1：拍前往后坐一点，落在拍上 */
const stride = (film: number) => slamTo(film, stepHit, 0.26, 0.05, 0.08);
export const standAt = (film: number): Stand => {
  const slid = easeOutCubic(clamp01((film - struckAt) / 0.32)), k = stride(film), u = clamp01((film - stepHit + 0.14) / 0.14);
  // 它没有腿：跨一步是整个身子离地一扑
  return { at: [pressAt[0] - 2 - 8 * slid + 13 * k, pressAt[1] + 1.5 * k, pressAt[2] + 3.2 * Math.sin(Math.PI * u)], yaw };
};
export const titanAt = (film: number): TitanPose => {
  const stand = standAt(film), base = titanIdle(film, stand, { amount: 0.3 }), shake = strain(film), at = (x: number, y: number, z: number) => fromTitan(stand, [x, y, z]);
  const landed = joltAt(film, stepHit, 0.12, 0.05);
  const charging: TitanPose = { ...base, tilt: [9, 0], pitch: [2, 3, 2], left: { hand: at(16, -17, 33), point: way(0.1, -1, 0.5), palm: way(-0.1, -0.7, -0.7), spread: 0.9, curl: 0.2 }, right: { hand: at(-15, -12, 24), point: way(-0.1, -1, 0.3), spread: 0.7, curl: 0.3 } };
  const struck: TitanPose = { ...base, tilt: [-13, -3], pitch: [-1, -5, -13], roll: [0, -2, -6], twist: -10, left: { hand: at(22, -4, 37), elbow: way(1, 0.4, 0), point: way(0.6, -0.1, 0.8), palm: way(-0.2, -1, 0), spread: 1, curl: 0.1 }, right: { hand: at(-23, 1, 33), elbow: way(-1, 0.5, 0), point: way(-0.7, 0.1, 0.6), palm: way(0.2, -1, 0), spread: 1, curl: 0.1 } };
  const braced: TitanPose = { ...base, tilt: [8 + 0.5 * shake, 0], pitch: [2, 5, 20], squash: -0.05, twist: 12, left: { hand: at(15, 5, 52), elbow: way(1, 0.7, 0), point: way(-0.1, 0.5, 0.9), palm: way(0, -1, 0.3), spread: 0.9, curl: 0.3 }, right: { hand: at(5, -17.5, 26 + 0.2 * shake), elbow: way(-1, -0.3, 0), point: way(1, -0.1, 0.4), palm: way(0, 1, 0), spread: 0.8, curl: 0.3 } };
  const slammed: TitanPose = { ...base, tilt: [17 + 0.3 * shake, 0], pitch: [2, 3, 9], squash: -0.06 * landed, twist: 8, headYaw: -22, left: { hand: [cx - 16, -7.5, cz + 9], elbow: way(1, 0.3, 0.4), point: [0.35, -0.15, 0.9], palm: [0.8, 0.6, 0], spread: 1, curl: 0.35 }, right: { hand: [cx - 15.5, -14.5, cz - 13], elbow: way(-1, 0.1, 0.1), point: [0.5, -0.2, 0.85], palm: [0.75, 0.6, 0], spread: 1, curl: 0.4 } };
  return titanChain(film, stand, charging, [
    { at: struckAt + 0.04, pose: struck, windup: 0.1, back: 0, over: 0.18 },
    { at: beatAt(20, 3.62), pose: braced, windup: 0.2, back: 0, over: 0.06 },
    { at: stepHit + 0.02, pose: slammed, windup: 0.2, back: 0.14, over: 0.1 },
  ]);
};
