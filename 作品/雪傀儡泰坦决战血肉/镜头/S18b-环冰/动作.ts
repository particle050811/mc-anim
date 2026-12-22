// S18b 泰坦的戏：双臂往上一托，冰锥一根根凝出来 → 第 4 拍拉弓，左臂指着巨山、右手收到肩后，冰锥跟着手一齐后缩、绷着抖 → 切走前几帧松手甩出去，冰锥离弦，接 S19a 扎满。
// 手的位置写泰坦自己的坐标（+x 左手边、−y 正前方）。它侧着身，镜头在它右前方：右手要么往后、要么往前伸出身子，停在正中就和白身子糊成一团。头比身子多朝镜头转一点，看得见眼窝里的光。
import { titanIdle, slamTo, strain, type Stand, type TitanPose } from '../../角色/姿势.ts';
import { beatAt } from '../../手书/节拍.ts';
import { armAt, playKeys } from '../S17-泰坦/四拍.ts';

const lift = beatAt(18, 3) + 0.06, draw = beatAt(18, 4);
/** 松手：离切走还有七帧 */
export const looseAt = beatAt(19) - 0.115;
/** 后缩了多少 0～1，拉满以后一直绷着抖 */
export const pullAt = (film: number) => {
  const k = slamTo(film, draw, 0.26, 0.2, 0.12);
  return k + 0.02 * strain(film, 3) * Math.max(0, k);
};
export const titanAct = (film: number, stand: Stand): TitanPose => {
  const idle = titanIdle(film, stand, { amount: 0.4 }), base = { roll: idle.roll!, squash: idle.squash! }, tight = strain(film) * Math.max(0, slamTo(film, draw, 0.2, 0));
  // 托着往上，冰锥长多久手就慢慢抬多久
  const rise = 3 * Math.min(1, Math.max(0, film - lift) / 0.45);
  const low: TitanPose = { ...base, pitch: [4, 6, 8], headYaw: -14, squash: base.squash - 0.05, left: armAt({ stand, hand: [18, -14, 20], elbow: [0.8, 0.4, -0.4], point: [0.3, -0.8, 0.2], palm: [0, -0.2, 1], curl: 0.4 }), right: armAt({ stand, hand: [-19, 4, 18], elbow: [-0.8, 0.5, -0.3], point: [-0.6, -0.4, 0.2], palm: [0, -0.2, 1], curl: 0.4 }) };
  const summon: TitanPose = {
    ...base, pitch: [-2, -3, -5], twist: -4, headYaw: -20, squash: base.squash + 0.03,
    left: armAt({ stand, hand: [19, -15, 35 + rise], elbow: [0.5, 0.4, -0.8], point: [0.45, -0.5, 0.75], palm: [-0.1, -0.3, 1], spread: 1, curl: 0.22 }),
    right: armAt({ stand, hand: [-21, 7, 32 + rise], elbow: [-0.5, 0.5, -0.8], point: [-0.65, 0.05, 0.75], palm: [0.1, -0.3, 1], spread: 1, curl: 0.22 }),
  };
  const drawn: TitanPose = {
    ...base, pitch: [-2, -4, 2], roll: [base.roll[0] - 3, base.roll[1] - 4, base.roll[2] + 0.3 * tight], twist: -22 + 0.4 * tight, headYaw: 0, squash: base.squash - 0.04,
    left: armAt({ stand, hand: [24.5, -17, 33], elbow: [0.2, 0.3, -1], point: [0.7, -0.6, 0.45], palm: [0.55, -0.75, -0.1], spread: 1, curl: 0.1 }),
    right: armAt({ stand, hand: [-15, 11 + 0.25 * tight, 33], elbow: [-0.7, 0.7, 0.25], point: [0.5, -0.6, 0.35], palm: [0.6, -0.4, -0.5], spread: 0.45, curl: 0.75 }),
  };
  const loosed: TitanPose = {
    ...base, pitch: [7, 9, 4], roll: [base.roll[0] + 4, base.roll[1] + 5, base.roll[2]], twist: 16, headYaw: -36,
    left: armAt({ stand, hand: [22, -18, 27], elbow: [0.4, 0.3, -0.9], point: [0.75, -0.6, 0.1], palm: [0.2, -0.6, -0.8], spread: 1, curl: 0.1 }),
    right: armAt({ stand, hand: [-3, -25, 31], elbow: [-0.7, -0.2, -0.6], point: [0.6, -0.75, 0.25], palm: [0.4, -0.5, -0.7], spread: 1, curl: 0.08 }),
  };
  return playKeys(film, stand, low, [
    { at: lift, pose: summon, windup: 0.18, over: 0.14 },
    { at: draw, pose: drawn, windup: 0.28, over: 0.14, back: 0.1 },
    { at: looseAt + 0.07, pose: loosed, windup: 0.1, over: 0 },
  ]);
};
