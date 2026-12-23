// 酒狐姿势换成躯干几根骨骼的转角，和她站在哪：酒狐.tsx 画模型、酒狐飘动.ts 算头发尾巴挂在哪，两边用同一份。纯计算，不画。
import { rad } from '@engine/core/数学.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { JIUHU } from '@库/角色/九胡.tsx';
import type { FoxStance } from '../物品/双刀/握刀.tsx';
import type { FoxPose, Leg } from './酒狐姿势.ts';

/** 髋离脚底多高（格）：两腿骨骼的 pivot */
const hipHeight = 18.9 * JIUHU.scale;
/** 大腿、小腿各占一半：腿这么弯着，髋离脚底多高 */
const reach = (leg: Leg, pitch: number) => (hipHeight / 2) * (Math.cos(rad(leg[0] + pitch)) + Math.cos(rad(leg[0] + pitch - leg[1])));

/** 从胯到头的几根骨骼 */
export const foxTrunk = (p: FoxPose) => ({
  Head: { rot: [-p.head[0], -p.head[1], p.head[2]] },
  AllBody: { rot: [0, p.drill, p.roll] },
  UpBody: { rot: [p.bend, -p.twist, p.lean] },
});
/** 耳朵往后塌：加在模型自带转角上的度数 */
export const earFold = (p: FoxPose, side: 'R' | 'L'): V3 => { const a = p.ears * 46; return [-a * 0.7, 0, side === 'L' ? a : -a]; };

/** 她在哪、朝哪、什么姿势 → 握刀.tsx 要的站位（把绕髋的倾斜折成绕脚底的） */
export const foxStance = (loc: V3, yaw: number, p: FoxPose): FoxStance => {
  const a = rad(p.pitch), y = rad(yaw), forward = Math.sin(a) * hipHeight;
  return { loc: [loc[0] - Math.sin(y) * forward, loc[1] + Math.cos(y) * forward, loc[2] + p.lift + p.ground * (Math.max(reach(p.legR, p.pitch), reach(p.legL, p.pitch)) - hipHeight) + hipHeight * (1 - Math.cos(a))], yaw, pitch: p.pitch };
};
