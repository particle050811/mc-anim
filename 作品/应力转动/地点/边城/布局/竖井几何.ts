// B4 工班专属文件：边城粗糙不平整阶梯塌陷竖井、64 块压斜翘起方块环、断裂地下铜管，以及与 6-举锤砸穿 逐格砸穿同步的数据契约。
// 纯模块，不引 react、three、asset:；直接对接 @库/特效/受压方块计划.ts（第 2 条压斜与原版 destroy_stage_0..9 裂纹底座）。
import type { V3 } from '@engine/core/坐标.ts';
import type { PressedImpact, Quat } from '@库/特效/受压方块计划.ts';
import type { MechPartName } from '../机械动力/类型.ts';
import { TOWN_REDLINES } from './共用.ts';

/**
 * B4 完工粗糙塌陷竖井并完成 6-举锤砸穿 逐格砸穿验收后改为 true：
 * 供 边城下坠/竖井.tsx 与 填块.tsx 切换启用程序化粗糙竖井 + 压斜方块环。
 */
export const USE_ROUGH_SHAFT = false;

/** 粗糙竖井与边城、古城的统一坐标与尺度约束 */
export const ROUGH_SHAFT_SPEC = {
  /** 竖井中心（边城局部 XY） */
  centerTownXY: TOWN_REDLINES.shaftCenter,
  /** 地面方洞半宽（米，与边城地面 holeRect 及 shaftCutouts ±11 格一致） */
  holeHalfWidth: 11.5,
  /** 井口净空不规则半径范围（格）：随方位角与深度起伏，绝不做平滑圆柱或方井 */
  innerRadiusMin: 4.2,
  innerRadiusMax: 6.8,
  /** 井口周围压斜翘起整格方块环的内外半径范围（格） */
  rimTiltRadiusMin: 5.2,
  rimTiltRadiusMax: 10.4,
  /** 井口压斜翘起整格方块目标数量（与定稿原型一致） */
  tiltedRimCount: 64,
  /** 地表以下标准地质分层深度（相对城地面 z = 0 的向下深度，米） */
  strataDepth: {
    streetSlabEnd: 1,
    dirtEnd: 4,
    stoneEnd: 38,
    deepslateTransitionEnd: 52,
    caveCeilingDepth: 68,
  },
} as const;

export type ShaftMaterialKind =
  | 'smooth_stone'
  | 'smooth_stone_slab'
  | 'dirt'
  | 'coarse_dirt'
  | 'gravel'
  | 'stone'
  | 'andesite'
  | 'tuff'
  | 'deepslate'
  | 'copper_ore'
  | 'zinc_ore'
  | 'deepslate_copper_ore'
  | 'deepslate_zinc_ore'
  | 'sculk';

/** 粗糙竖井井壁的一个不平整方块（相对竖井中心的局部整数坐标，dz ≤ 0 往下） */
export type RoughWallVoxel = {
  dx: number;
  dy: number;
  dz: number;
  material: ShaftMaterialKind;
};

/** 供 6-举锤砸穿 逐格砸穿同步的被挖掉原方块记录（替代旧版 竖井4x.填块.json） */
export type RoughFillVoxel = {
  dx: number;
  dy: number;
  dz: number;
  /** 对应原版/Create 注册名（如 minecraft:stone、minecraft:deepslate、create:zinc_ore） */
  blockId: string;
  /** 顶面相对竖井地面的高度（米，半砖为 dz + 0.5，整块为 dz + 1） */
  topOffsetZ: number;
};

/** 井口一圈被重锤巨力震碎压斜、外翘卡死的整格方块规格 */
export type TiltedRimSpec = {
  /** 相对竖井中心的原始格位置 */
  dx: number;
  dy: number;
  dz: number;
  part: MechPartName;
  /** 最终静止偏移与旋转四元数（撞击 imp 后经 0.16s 爆发掀翻回落卡死） */
  finalOffset: V3;
  finalQuat: Quat;
  /** 原版挖掘裂纹等级（0..9，对接 受压方块.tsx 同遍着色器） */
  crackStage: number;
  /** 相对撞击时刻 imp 的传播延迟（秒） */
  delaySec: number;
};

/** 井壁断裂露出的机械动力地下铜管 / 金属桁架断面 */
export type BrokenConduitSpec = {
  dx: number;
  dy: number;
  dz: number;
  part: MechPartName;
  rx?: number;
  ry?: number;
  rz?: number;
};

/** B4 工班输出的完整粗糙塌陷竖井计划（井壁 + 逐格砸穿填块 + 64 块压斜环 + 断裂管线 + 坑面高度表） */
export type RoughShaftPlan = {
  seed: number;
  wallVoxels: RoughWallVoxel[];
  fillVoxels: RoughFillVoxel[];
  tiltedRim: TiltedRimSpec[];
  brokenConduits: BrokenConduitSpec[];
  /** 坑面高度表：与 竖井4x.坑面.json 同格式（halfWidth、grid[iy][ix] = 坑面比城地面低多少米，null 表示穿通） */
  pitSurface: { halfWidth: number; depthGrid: (number | null)[][] };
};

/**
 * 构造对接 @库/特效/受压方块计划.ts 的标准 PressedImpact 参数：
 * 保证边城竖井砸穿（6-举锤砸穿 / 6-追进竖井 / 7-回城报告）与古城地底落城（第 2 条）共享同一套 MC 压斜+裂纹视觉语言。
 */
export const roughShaftPressedImpact = (impactSec: number, shaftSceneAt: V3, seed = 63601): PressedImpact => ({
  sec: impactSec,
  at: shaftSceneAt,
  radius: ROUGH_SHAFT_SPEC.rimTiltRadiusMax,
  crackRadius: ROUGH_SHAFT_SPEC.rimTiltRadiusMax + 2.2,
  strength: 2.2,
  keepCenterStandable: false,
  popSec: 0.16,
  waveSpeed: 56,
  tiltRangeDeg: [14, 38],
  reliefScale: 1.25,
  crackStageRange: [6, 9],
  wedgeCount: 18,
  seed,
});

/**
 * B4 工班竖井生成入口：B0 底座阶段返回空骨架，B4 施工时替换为真实噪声多层塌方 + 64 块压斜环 + 断裂地下管道 + 逐格砸穿填块生成。
 */
export const buildRoughShaftPlan = (seed = 20261204): RoughShaftPlan => ({
  seed,
  wallVoxels: [],
  fillVoxels: [],
  tiltedRim: [],
  brokenConduits: [],
  pitSurface: { halfWidth: 11, depthGrid: [] },
});
