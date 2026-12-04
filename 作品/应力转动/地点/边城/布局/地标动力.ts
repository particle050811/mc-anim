// B2 工班专属文件：边城机械动力地标、东侧 5m 大水车引水运河、52m 中央应力钟楼、Create 6.0 高空链式滑索与主干传动网。
// 纯模块，不引 react、three、asset:；B2 施工时仅需编辑本文件并将 USE_MECH_PLAZA 设为 true，不与其他工班冲突。
import type { V3 } from '@engine/core/坐标.ts';
import { createEmptyMechPart, type MechScenePart } from '../机械动力/类型.ts';

/**
 * B2 完工中央广场 52m 应力钟楼与放射状传动地沟后改为 true：
 * 布局.ts 会自动关闭旧版石砖传送石碑与集市摊位（buildPlaza），避免穿模。
 */
export const USE_MECH_PLAZA = false;

/**
 * B2（地标/滑索/水车）与 B5（6-追进竖井 立体跑酷路线）共同锁死的精确空间锚点（边城局部坐标，Z 朝上，北 = +Y）：
 * B2 铺设铜瓦屋顶、chain_conveyor 链轮座、5m 巨型大水车与井北龙门桁架时必须精确对齐下述坐标；
 * B5 编排刘心忠与黄叛从 28.5m 城墙顶一路疾驰入井时直接 import 本表，绝不各自写死两份坐标！
 */
export const PARKOUR_LANDMARK_ANCHORS = {
  /** 1. 北墙东门楼旁墙顶起跃点（衔接 6-二人登场 方案 A 末 2 秒起冲） */
  wallTakeoff: [16.5, 196.8, 28.5] as V3,
  /** 2. 东侧首栋铜瓦工坊坡顶着陆踏步点 */
  firstCopperRoof: [18.5, 178.0, 15.2] as V3,
  /** 3. Create 6.0 高空 chain_conveyor 链式滑索北端链轮座（距墙 25m） */
  zipNorthPulley: [19.0, 172.0, 18.0] as V3,
  /** 4. Create 6.0 高空 chain_conveyor 链式滑索南端链轮座（跨长 40m，高空高速俯滑） */
  zipSouthPulley: [19.0, 132.0, 14.5] as V3,
  /** 5. 南北大街东侧 5m 大水车顶部轮缘二次借力腾跃踏板 */
  waterwheelRimPad: [14.8, 130.0, 7.2] as V3,
  /** 6. 竖井北侧横跨大街龙门桁架最终跃起冲刺点（距井心 12m，守住 10m 净空红线） */
  gantryLaunch: [4.5, 112.5, 11.2] as V3,
  /** 7. 粗糙塌陷竖井北沿纵身扎入点 */
  shaftDiveLip: [1.8, 104.2, 1.5] as V3,
  /** 8. 竖井中心街面坐标（与 TOWN_REDLINES.shaftCenter 严格一致） */
  shaftCenter: [-0.5, 100.5, 0.5] as V3,
  /** 东侧 4 座 5m 巨型大水车轴心坐标（沿运河均匀布置，轴向 X，切线向上/向南助推跑酷） */
  canalLargeWaterwheels: [
    [15, 162, 4] as V3,
    [15, 146, 4] as V3,
    [15, 130, 4] as V3,
    [15, 114, 4] as V3,
  ] as readonly V3[],
  /** 中央广场 52m 应力钟楼中心（偏北避让城主府书房保护盒 y ∈ [-20, -9]） */
  clocktowerCenter: [0, 12, 0] as V3,
} as const;

/**
 * B2 工班总装入口：返回全城地标、52m 钟楼、东侧水车运河、Create 6.0 高空滑索与跨街桁架天桥。
 * B0 底座阶段返回空片以保持旧段零破坏；B2 工班接手后直接在此填装。
 */
export const buildMechLandmarks = (): MechScenePart => createEmptyMechPart();
