// 亚波伦头顶那只眼形光环（骨骼 ysmGlowbone24）自己转、自己眨：平时跟着身子，要它比人先看过去、眯一下的时候盖上这个。纯函数。
import { rad } from '@engine/core/数学.ts';
import type { BonePose } from '@engine/model/基岩模型.tsx';

/** 骨骼的轴心在背后，从轴心到这只眼正中差多少（模型像素，X 往她右边、Y 上、正面 −Z；照抄正片模型） */
const [x, y, z] = [-2.17, 24.68, -6.18];
/** 绕自己正中往她左边转 turn 度（身子的朝向以外另加的），眼睛睁开几成（1 平常，0.1 眯成一条线，大于 1 瞪圆） */
export const crownEye = (turn: number, open = 1): Record<string, BonePose> => {
  const c = Math.cos(rad(turn)), s = Math.sin(rad(turn));
  return { ysmGlowbone24: { rot: [0, -turn, 0], scale: [1, open, 1], pos: [x * c + z * s - x, y - open * y, z + x * s - z * c] } };
};
