// 酒狐姿势换成全身骨骼的转角，和她站在哪：酒狐.tsx 画模型、酒狐飘动.ts 算头发尾巴挂在哪，两边用同一份。纯计算，不画。
import { rad } from '@engine/core/数学.ts';
import type { V3 } from '@engine/core/坐标.ts';
import type { BonePose } from '@engine/model/基岩模型.tsx';
import { jiuhuStandBones } from '@库/角色/九胡.tsx';
import { standPose } from '@库/角色/骨架姿势.ts';
import type { FoxStance } from '../物品/双刀/握刀.tsx';
import type { Arm, FoxPose } from './酒狐关节.ts';
import { foxLegs, hipJoint, pixel, type FoxLeg } from './酒狐腿.ts';

/** 前后倾绕着髋转：髋关节离脚底多高（格） */
const hipHeight = hipJoint.height * pixel;

/** 耳朵往后塌：加在模型自带转角上的度数 */
export const earFold = (p: FoxPose, side: 'R' | 'L'): V3 => { const a = p.ears * 46; return [-a * 0.7, 0, side === 'L' ? a : -a]; };

/** 右袖子垂下来的那片绕着小臂的哪儿转（模型文件坐标），左边 x 反过来 */
export const sleevePivot: V3 = [-3.523, 23.087, 0.03];

/** 姿势 → 模型骨骼。tail 是尾巴轻摆的相位。裙子不在里面，另算成一圈布（酒狐裙子.ts） */
export const foxBones = (p: FoxPose, tail = 0): Record<string, BonePose> => {
  const { R, L } = foxLegs(p), arm = (a: Arm): BonePose[] => [{ rot: [a[0], -a[1], a[2]] }, { rot: [-a[3], 0, 0] }], [upperR, foreR] = arm(p.armR), [upperL, foreL] = arm(p.armL);
  const leg = (l: FoxLeg, side: 1 | -1): BonePose[] => [{ rot: [-l.thigh, 0, side * l.out] }, { rot: [l.knee, 0, 0] }, { rot: [...l.foot] }], [thighR, shinR, footR] = leg(R, 1), [thighL, shinL, footL] = leg(L, -1);
  return {
    ...jiuhuStandBones(standPose([0, 0, 0]), tail, 0, 0, 0),
    Head: { rot: [-p.head[0], -p.head[1], p.head[2]] },
    AllBody: { rot: [0, p.drill, p.roll] },
    UpBody: { rot: [p.bend, -p.twist, p.lean] },
    RightArm: upperR!, RightForeArm: foreR!, LeftArm: upperL!, LeftForeArm: foreL!,
    RightLeg: thighR!, RightLowerLeg: shinR!, RightFoot: footR!, LeftLeg: thighL!, LeftLowerLeg: shinL!, LeftFoot: footL!,
    Left_ear: { rot: earFold(p, 'L') },
    Right_ear: { rot: earFold(p, 'R') },
  };
};

/** 她在哪、朝哪、什么姿势 → 握刀.tsx 要的站位（把绕髋的倾斜折成绕脚底的） */
export const foxStance = (loc: V3, yaw: number, p: FoxPose): FoxStance => {
  const a = rad(p.pitch), y = rad(yaw), forward = Math.sin(a) * hipHeight;
  return { loc: [loc[0] - Math.sin(y) * forward, loc[1] + Math.cos(y) * forward, loc[2] + foxLegs(p).hip - hipHeight * Math.cos(a)], yaw, pitch: p.pitch };
};
