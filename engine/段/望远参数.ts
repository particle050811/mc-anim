// 望远（engine/段/望远.ts）里改挑区段的两样：裁剪矩阵（真几何按它挑）、细一级（细分门槛减半）。纯模块：页面上的望远和 Node 里算望远的加载计划（加载计划预设望远.ts）共用
import * as THREE from 'three';
import { LevelParams } from '../core/渲染级别.ts';

/** pipeline/渲/望远.ts 里同一个名字。左、上、占：矩形左上角和宽占原帧的比例（高按原帧宽高比）；细一级、真值见 望远.ts 的 applyConfig 末尾 */
export const teleEnvName = 'REMOTION_ANIM_TELE';
export type TeleConfig = { left: number; 上: number; widthRatio: number; fineLevel?: boolean; 真值?: boolean };

/** 原帧 NDC 里的矩形 → 整个 NDC：x' = x / 占 − 心x / 占（y 同）；左乘在投影上，透视、正交、反向深度都一样用 */
export const cropMatrix = (c: Pick<TeleConfig, 'left' | '上' | 'widthRatio'>) => {
  const zoom = 1 / c.widthRatio;
  const centerX = 2 * c.left + c.widthRatio - 1;
  const centerY = 1 - 2 * c.上 - c.widthRatio;
  return new THREE.Matrix4().set(zoom, 0, 0, -centerX * zoom, 0, zoom, 0, -centerY * zoom, 0, 0, 1, 0, 0, 0, 0, 1);
};

/** 试看 分级色调 的 真几何 读它（调试选区段.ts）：挑区段时按望远后的视锥和像素算 */
export const markTeleView = (c: TeleConfig) => {
  (globalThis as { __animTele?: { crop: THREE.Matrix4; zoom: number } }).__animTele = { crop: cropMatrix(c), zoom: 1 / c.widthRatio };
};

/** 远处强制用更细的一级：细分门槛减半，同一处的区段比原帧细一级（已经是最细的不变）。看「几何更细会怎样」用，出来的不是原帧那块的放大 */
export const applyFinerLevel = () => {
  for (const levelParams of new Set(Object.values(LevelParams))) levelParams.pixel *= 0.5;
};
