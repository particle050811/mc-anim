// 李樱手里那把拔刀剑的刀根、刀尖这一刻在场景里的位置（握持点 → 出鞘的刀身，同 篇/古城寻卷/借刀/画面.tsx 的 bladeAtFor、6-4-3 的算法）。
// 剑技拿它定斩击弧（刀尖扫过的三点定一道弧，斩击弧状态.ts 的 arcFromPoints）、刀气出手点、迅冲斩的斩痕起点。引 three（矩阵运算），不引资产，戏里能直接用。
import * as THREE from 'three';
import type { V3 } from '../../../engine/core/坐标.ts';
import { bladeInHand, handMatrix } from '../../角色/骨架.tsx';
import type { FigurePose } from '../../角色/骨架姿势.ts';
import { bladeCenterY } from '../../物品/拔刀剑.tsx';
import { liYingTrailPts } from '../夜幕刀光/刀位点.ts';

/** 刀身方向（骨架.tsx 的 bladeInHand：angle 0 上、90 后、180 下、270 前；side 正 = 刀尖往右偏） */
export type BladeAimLike = { angle: number; side: number };

/** 握着刀的这一刻：刀根、刀尖（场景坐标）；height 是人的身高（李樱 1.875） */
export const bladePoints = (pose: FigurePose, aim: BladeAimLike, height = 1.875): { root: V3; tip: V3 } => {
  const m = handMatrix(pose, height, 'R').multiply(new THREE.Matrix4().makeRotationFromQuaternion(bladeInHand(pose, aim.angle, aim.side)));
  const at = (z: number): V3 => {
    const q = new THREE.Vector3(0, bladeCenterY(z), z).applyMatrix4(m);
    return [q.x, q.y, q.z];
  };
  return { root: at(liYingTrailPts.root), tip: at(liYingTrailPts.tip) };
};
