// S16 的动作：黑里站着不动，头垂着；右眼亮的时候头一抬，嘴亮的时候正过来；退远以后第 4 拍肩膀往下一沉，两只手的手指张开。
import { fromTitan, titanChain, titanIdle, turnToScene, type Stand, type TitanPose } from '../../角色/姿势.ts';
import { beatAt } from '../../手书/节拍.ts';

export const stand: Stand = { at: [0, 0, 0], yaw: 0 };
export const titanAt = (film: number): TitanPose => {
  const base = titanIdle(film, stand, { amount: 0.25 }), at = (x: number, y: number, z: number) => fromTitan(stand, [x, y, z]);
  const hand = (s: 1 | -1, x: number, y: number, z: number, spread: number, curl: number) => ({ hand: at(s * x, y, z), palm: turnToScene(stand.yaw, [-s * 0.6, -0.8, 0]), spread, curl });
  const asleep: TitanPose = { ...base, pitch: [1, 2, 9], roll: [0, 0, 5], left: hand(1, 14, -5, 13, 0.1, 0.75), right: hand(-1, 14, -5, 13, 0.1, 0.75) };
  const stirred: TitanPose = { ...asleep, pitch: [1, 2, 4], roll: [0, 0, -4] };
  const awake: TitanPose = { ...asleep, pitch: [1, 1, -1], roll: [0, 0, 0] };
  const loomed: TitanPose = { ...base, pitch: [2, 4, 8], roll: [0, 0, 0], squash: -0.05, left: { ...hand(1, 20, -7, 14, 1, 0.12), elbow: turnToScene(0, [1, 0.4, 0.2]) }, right: { ...hand(-1, 20, -7, 14, 1, 0.12), elbow: turnToScene(0, [-1, 0.4, 0.2]) } };
  return titanChain(film, stand, asleep, [
    { at: beatAt(16, 2) + 0.03, pose: stirred, windup: 0.18, back: 0.1, over: 0.2 },
    { at: beatAt(16, 3) + 0.03, pose: awake, windup: 0.2, back: 0.1, over: 0.2 },
    { at: beatAt(16, 4) + 0.03, pose: loomed, windup: 0.3, back: 0.16, over: 0.14 },
  ]);
};
