// 李樱手里那把拔刀剑的刀根、刀尖这一刻在场景里的位置（握持点 → 出鞘的刀身，同 篇/古城寻卷/借刀/画面.tsx 的 bladeAtFor、6-4-3 的算法）。
// 剑技拿它定斩击弧（刀尖扫过的三点定一道弧，斩击弧状态.ts 的 arcFromPoints）、刀气出手点、迅冲斩的斩痕起点。
// 纯函数，不引 three、.tsx：戏在 场/<场>/时间线.ts 的闭包里，pipeline 在 Node 里直接执行它。和 骨架.tsx 那串矩阵算的一样，刀位.test.ts 逐点比。
import type { V3 } from '../../../engine/core/坐标.ts';
import { heldPointAt } from '../../角色/着地.ts';
import type { FigurePose } from '../../角色/骨架姿势.ts';
import { bladeCenterY } from '../../物品/拔刀剑刀身.ts';
import { liYingTrailPts } from '../夜幕刀光/刀位点.ts';

/** 刀身方向（骨架.tsx 的 bladeInHand：angle 0 上、90 后、180 下、270 前；side 正 = 刀尖往右偏） */
export type BladeAimLike = { angle: number; side: number };

/** 握着刀的这一刻：刀根、刀尖（场景坐标）；height 是人的身高（李樱 1.875） */
export const bladePoints = (pose: FigurePose, aim: BladeAimLike, height = 1.875): { root: V3; tip: V3 } => {
  const at = (z: number): V3 => heldPointAt(pose, aim, [0, bladeCenterY(z), z], height);
  return { root: at(liYingTrailPts.root), tip: at(liYingTrailPts.tip) };
};
