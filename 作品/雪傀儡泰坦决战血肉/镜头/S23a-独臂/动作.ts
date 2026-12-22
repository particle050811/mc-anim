// S23a 的动作：第 1 拍垂着头站稳，对面的眼睛睁开，它慢慢把头抬起来；第 2 拍往后一坐，整个扑出去，独臂伸在最前，砸到冠上。
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, easeInOutSine, easeOutCubic } from '@engine/core/数学.ts';
import { fromTitan, mixTitan, slamTo, titanIdle, turnToScene, type Stand, type TitanPose } from '../../角色/姿势.ts';
import { battleMountain } from '../../地点/巨山.ts';
import { beatAt } from '../../手书/节拍.ts';
import { pressAt } from '../S20b-光束/镜头.ts';

const [cx, , cz] = battleMountain.crown;
const yaw = 76;
const way = (x: number, y: number, z: number): V3 => turnToScene(yaw, [x, y, z]);
/** 蹬出去、砸到冠上 */
export const leapAt = beatAt(23, 2), crashAt = leapAt + 0.5;

/** 扑出去的进度：正拍上猛地窜出小一半，半空里缓一口气，再越来越快砸上去，砸上以后弹一下 */
export const flightAt = (film: number) => {
  const t = film - leapAt;
  if (t < 0) return -0.13 * easeInOutSine(clamp01(1 + t / 0.17));
  if (film >= crashAt) return slamTo(film, crashAt, 0.1, -0.1);
  const u = t / (crashAt - leapAt);
  return -0.13 + 1.13 * (0.44 * easeOutCubic(clamp01(t / 0.17)) + 0.56 * u ** 2.8);
};
export const standAt = (film: number): Stand => {
  const k = flightAt(film), air = clamp01((film - leapAt) / (crashAt - leapAt)), ahead = way(0, -1, 0);
  return { at: [pressAt[0] - 1 + ahead[0] * 7 * k, pressAt[1] + 3 + ahead[1] * 7 * k, pressAt[2] + 4 * Math.sin(Math.PI * Math.min(1, air * 1.1))], yaw };
};
export const titanAt = (film: number): TitanPose => {
  const stand = standAt(film), base = titanIdle(film, stand, { amount: 0.3 }), at = (x: number, y: number, z: number) => fromTitan(stand, [x, y, z]);
  const lift = easeInOutSine(clamp01((film - beatAt(23, 1) - 0.16) / 0.34));
  const slumped: TitanPose = { ...base, tilt: [5, 3], roll: [1, 2, 9], pitch: [2, 5, 26], left: { hand: at(16, -8, 11), palm: way(-0.6, -0.8, 0), spread: 0.4, curl: 0.45 } };
  const risen: TitanPose = { ...base, tilt: [-2, 0], roll: [0, 0, -2], pitch: [0, -1, -12], left: { hand: at(21, -3, 17), elbow: way(1, 0.6, 0), point: way(0.4, -0.3, -0.9), palm: way(-0.5, -1, 0), spread: 1, curl: 0.2 } };
  const landed: TitanPose = { ...base, tilt: [40, 0], roll: [0, 0, 2], pitch: [2, 5, -20], twist: -16, left: { hand: [cx - 15, 1, cz + 9], elbow: way(1, 0.2, 0.4), point: [0.7, -0.2, 0.7], palm: [0.6, 0, -0.8], spread: 1, curl: 0.2 } };
  return mixTitan(mixTitan(slumped, risen, lift, stand), landed, flightAt(film), stand);
};
