// S22a 的动作：第 1 拍两边对着顶，泰坦两手扒着獠牙冠，被顶得往后退一点又压回去；第 2 拍头往后一仰，南瓜脸照着眼睛撞上去，贴住不放。
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01 } from '@engine/core/数学.ts';
import { joltAt, slamTo, strain, titanChain, titanIdle, turnToScene, type Stand, type TitanPose } from '../../角色/姿势.ts';
import { battleMountain } from '../../地点/巨山.ts';
import { beatAt } from '../../手书/节拍.ts';

const [cx, , cz] = battleMountain.crown;
export const crownYaw = -50;
const yaw = 58;
const way = (x: number, y: number, z: number): V3 => turnToScene(yaw, [x, y, z]);
/** 撞上的那一刻 */
export const ramAt = beatAt(22, 2) + 0.02;
/** 这一镜崩飞几颗牙：核心一路涨，崩掉九颗，撞上那一下再震掉三颗。S22b 接着往下数 */
export const flown = 12;
export const fangsAt = (film: number) => (order: number) => (order >= flown ? -1 : film - (order < 9 ? beatAt(22) + 0.1 + 0.13 * order : ramAt + 0.05 * (order - 9)));

/** 对顶：谁占上风，正 = 冠把泰坦往后推。切入先被推开，反拍前压回去 */
export const pushBack = (film: number) => joltAt(film, beatAt(22, 1) + 0.16, 0.22, 0.12) - 0.5 * joltAt(film, beatAt(22, 1.6), 0.2, 0.14);
export const standAt = (film: number): Stand => {
  const k = slamTo(film, ramAt, 0.24, 0.06, 0.22), back = 4 * pushBack(film) * (1 - clamp01(k));
  const ahead = turnToScene(yaw, [0, -1, 0]), far = -11.5 - back + 8.5 * k;
  return { at: [cx - 32.1 + ahead[0] * far, -1.3 + ahead[1] * far, cz - 40], yaw };
};
export const titanAt = (film: number): TitanPose => {
  const stand = standAt(film), base = titanIdle(film, stand, { amount: 0.25 }), shake = strain(film);
  const left = { hand: [cx - 18, 3, cz + 8] as V3, elbow: way(1, 0.2, 0.3), point: [0.3, -0.3, 0.9] as V3, palm: [0.8, 0.6, 0] as V3, spread: 1, curl: 0.5 };
  const right = { hand: [cx - 13, -16, cz - 11 + 0.2 * shake] as V3, elbow: way(-1, 0, -0.2), point: [0.6, -0.2, 0.8] as V3, palm: [0.75, 0.6, 0] as V3, spread: 1, curl: 0.45 };
  const locked: TitanPose = { ...base, tilt: [13 - 5 * pushBack(film) + 0.5 * shake, 0], pitch: [1, 2, 4 - 4 * pushBack(film)], twist: 4, headYaw: -10, left, right };
  const rammed: TitanPose = { ...base, tilt: [15, 0], roll: [0, 0, 4 + 0.6 * shake], pitch: [1, 3, -8], twist: 0, headYaw: -8, left, right };
  return titanChain(film, stand, locked, [{ at: ramAt, pose: rammed, windup: 0.24, back: 0.6, over: 0.1 }]);
};
