// 边城布局各部分共用的：城墙和街道的尺寸坐标（哪些不能改见 布局.ts 文件头）、固定种子的随机数、方块简写，
// 以及第五轮机械动力重做 6 路并行工班（B1–B6）共用的高程基准、保护红线、分区契约与自动红线校验工具。
import type { V3 } from '@engine/core/坐标.ts';
import { idOf, type BlockName, type Shape } from '../方块.ts';
import type { MechScenePart } from '../机械动力/类型.ts';

export const BORDER_TOWN = { w: 480, d: 400, h: 28, thick: 6, tower: 36 };
export const W2 = BORDER_TOWN.w / 2; // 240
export const D2 = BORDER_TOWN.d / 2; // 200
export const T2 = BORDER_TOWN.thick / 2; // 3
export const wallHeight = BORDER_TOWN.h; // 28
// 城里（墙内侧以内）：x ±237、y ±197；房子离墙至少 8 格（环城路）
export const innerBounds = { x: W2 - T2, y: D2 - T2 };
export const buildBounds = { x: innerBounds.x - 8, y: innerBounds.y - 8 };
// 街道：[起, 止)。南北大街（城门进来）x ±12 贯穿全城；东西大街 y ±6；其余的街 6 格宽。广场 [-40, 40)²，四周一圈街
export const mainStreetX: [number, number] = [-12, 12];
export const mainStreetY: [number, number] = [-6, 6];
export const streetsX: [number, number][] = [[-200, -194], [-152, -146], [-98, -92], [-46, -40], [40, 46], [92, 98], [142, 148], [192, 198]];
// y 97～103 这条横街和南北大街在竖井口那里交叉（见文件头）
export const streetsY: [number, number][] = [[-142, -136], [-94, -88], [-46, -40], [40, 46], [97, 103], [150, 156]];
export const plazaHalf = 40;
// 北墙东门楼旁、贴着墙里面的落水池（旧版方案；B1/B5 启用方案 A 后由 HIDE_LEGACY_FALL_POOL 关闭）
export const fallPool = { x0: 21, x1: 58, y0: 193, y1: 197, waterTop: 2 };

// ---------- 随机数（固定种子，每次搭出来一样） ----------
export const mulberry = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
export type Rng = () => number;
export const blockOf = (n: BlockName, s: Shape = '全') => idOf(n, s);
export type Facing = '北' | '南' | '东' | '西';

// ---------- 第五轮机械动力边城：统一高程表、保护红线与 6 路工班分区契约 ----------

/** 全城统一高程基准（边城局部 Z，地面石半砖顶面 z = 0.5） */
export const TOWN_ELEVATIONS = {
  /** 城内街道石半砖顶面 */
  groundTop: 0.5,
  /** 底层工业管道与工坊外挂传动轴标准高程 */
  lowPipeZ: 10,
  /** 竖井路口四角街区建筑最高封顶（保 6-举锤砸穿 斜拍机位不遮挡） */
  crossingCapZ: 15,
  /** 高空机械桁架天桥与传送带第一层高程 */
  skyBridgeZ: 16,
  /** 高空 Create 6.0 链式滑索与主跨廊桥高程 */
  highBridgeZ: 20,
  /** 城墙顶走道站人面（6-城墙瞭望 / 6-二人登场 红线） */
  wallWalkZ: 28.5,
  /** 墙中方形箭塔顶面高度 */
  wallTowerTopZ: 36,
  /** 中央广场应力钟楼顶尖高度（B2 地标） */
  clocktowerTopZ: 52,
  /** 四角巨型氧化铜风车角塔顶尖高度（B1 地标） */
  cornerWindmillTopZ: 63,
} as const;

export type Box2D = { readonly x0: number; readonly x1: number; readonly y0: number; readonly y1: number };
export type Box3D = Box2D & { readonly z0: number; readonly z1: number };

/** 7 个既有段落锁死的硬红线，B1–B6 严禁越界 */
export const TOWN_REDLINES = {
  /** 6-城墙瞭望：北墙东段 x ∈ [16, 64] 墙外沿 y = 203 以外严禁任何外凸扶壁、支架或风车（HOVER0 机位贴 y = 207.8 飞过） */
  northGuardWallNoProtrude: { x0: 16, x1: 64, yOuter: D2 + T2 },
  /** 6-举锤砸穿 / 6-追进竖井 / 7-回城报告：竖井口中心与 10 米净空半径 */
  shaftCenter: [-0.5, 100.5] as readonly [number, number],
  shaftClearRadius: 10,
  /** 6-举锤砸穿：竖井路口四角街区限高（15 米） */
  crossingCornerMaxZ: 15,
  crossingCornerBoxes: [
    { x0: -40, x1: -12, y0: 46, y1: 97 },
    { x0: 12, x1: 40, y0: 46, y1: 97 },
    { x0: -40, x1: -12, y0: 103, y1: 150 },
    { x0: 12, x1: 40, y0: 103, y1: 150 },
  ] as readonly Box2D[],
  /** 7-起疑：中央广场南侧城主府书房保护盒（本轮不动城主府室内，B2 钟楼放中央偏北 y ∈ [-6, 26] 且不能穿进书房） */
  lordStudyClearance: { x0: -6, x1: 7, y0: -20, y1: -9, z0: 0, z1: 14 } as Box3D,
  /** B6 独占：北门西侧 11×8×6 机械城防指挥室预留地块（东窗直对南北大街、机械门楼与东侧水车运河） */
  commandRoomPlot: { x0: -25, x1: -12, y0: 183, y1: 196, z0: 0, z1: 12 } as Box3D,
  /** B2 独占：南北大街东侧 5m 大水车引水运河与高空链式滑索走廊 */
  eastCanalPlot: { x0: 12, x1: 26, y0: 46, y1: 196 } as Box2D,
  /** B2 独占：中央广场 [-40, 40]² 范围 */
  plazaPlot: { x0: -plazaHalf, x1: plazaHalf, y0: -plazaHalf, y1: plazaHalf } as Box2D,
} as const;

/** 6 路并行施工工班文件归属与空间契约（每路独占文件，合并零冲突） */
export const TOWN_ZONE_CONTRACT = {
  B1_wallsAndGatehouse: {
    ownerFile: '作品/应力转动/地点/边城/布局/城墙.ts',
    scope: '四面 28m 机械城墙、北门双闸门楼与翻牌屏、6 座墙中塔、4 座 63m 四角氧化铜风车塔、城墙内侧主传动轴',
  },
  B2_landmarksAndKinetics: {
    ownerFile: '作品/应力转动/地点/边城/布局/地标动力.ts',
    scope: '中央广场 52m 应力钟楼、南北大街东侧水车引水运河与 4×5m 大水车阵、Create 6.0 高空 chain_conveyor 滑索、跨街桁架天桥与全城主干传动网',
  },
  B3_districtsAndWorkshops: {
    ownerFile: '作品/应力转动/地点/边城/布局/街区.ts',
    scope: '480×400 全城工坊区（锯齿蒸汽厂房/铸造厂）、兵营军械库、红砖联排商铺（严格避让 commandRoomPlot、eastCanalPlot、plazaPlot、竖井 10m 净空与四角 15m 限高）',
  },
  B4_roughShaftAndSmash: {
    ownerFile: '作品/应力转动/地点/边城/布局/竖井几何.ts',
    scope: '(-0.5, 100.5) 粗糙不平整阶梯塌陷竖井、64 块压斜方块环（对接 @库/特效/受压方块计划.ts）、断裂铜管与 6-举锤砸穿 逐格砸穿填块同步',
  },
  B5_parkourAndCamera: {
    ownerFile: '作品/应力转动/篇/古城寻卷/边城追兵/',
    scope: '6-二人登场 末 2 秒方案 A 跃墙起冲 + 6-追进竖井 0–184 帧屋顶/滑索/大水车高空立体跑酷与 C2 丝滑弧轨跟拍',
  },
  B6_commandRoomInterior: {
    ownerFile: '作品/应力转动/地点/边城/边城室内.tsx',
    scope: '7-回城报告 11×8×6 机械动力城防指挥室（无缝连通装饰铁窗/镶框玻璃、室内运转齿轮/工厂仪表/翻牌屏、东窗露日光门楼与水车风车）',
  },
} as const;

export type TownRedlineViolation = {
  rule: 'northGuardNoProtrude' | 'shaftClearance' | 'crossingHeightCap' | 'lordStudyClearance';
  message: string;
  at: V3;
};

const boxOverlaps2D = (ax0: number, ax1: number, ay0: number, ay1: number, b: Box2D): boolean =>
  ax1 > b.x0 && ax0 < b.x1 && ay1 > b.y0 && ay0 < b.y1;

const boxHitsShaftCircle = (x0: number, x1: number, y0: number, y1: number): boolean => {
  const [cx, cy] = TOWN_REDLINES.shaftCenter;
  const nearX = Math.max(x0, Math.min(cx, x1));
  const nearY = Math.max(y0, Math.min(cy, y1));
  const dist2 = (nearX - cx) ** 2 + (nearY - cy) ** 2;
  return dist2 < (TOWN_REDLINES.shaftClearRadius - 0.05) ** 2;
};

/** 检查任一工班产出的 MechScenePart 是否违反边城 4 条硬红线（可在单测或构建时直接调用） */
export const checkTownRedlines = (part: MechScenePart, maxViolations = 20): TownRedlineViolation[] => {
  const violations: TownRedlineViolation[] = [];
  const push = (v: TownRedlineViolation) => {
    if (violations.length < maxViolations) violations.push(v);
  };

  const inspectBox = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, tag: string) => {
    // 1. 北墙 x ∈ [16, 64] 墙外零凸出红线（6-城墙瞭望）
    const ng = TOWN_REDLINES.northGuardWallNoProtrude;
    if (x1 > ng.x0 && x0 < ng.x1 && y1 > ng.yOuter + 0.01) {
      push({
        rule: 'northGuardNoProtrude',
        message: `${tag} 在北墙瞭望段 x∈[${ng.x0},${ng.x1}] 外凸至 y=${y1.toFixed(1)}（红线 y≤${ng.yOuter}）`,
        at: [(x0 + x1) / 2, y1, z1],
      });
    }
    // 2. 竖井 10m 净空（仅查街面以上且低于高空滑索层 z < 16 的结构）
    if (z1 > 0.5 && z0 < 16 && boxHitsShaftCircle(x0, x1, y0, y1)) {
      push({
        rule: 'shaftClearance',
        message: `${tag} 闯入竖井 (-0.5, 100.5) 半径 ${TOWN_REDLINES.shaftClearRadius}m 净空区`,
        at: [(x0 + x1) / 2, (y0 + y1) / 2, z1],
      });
    }
    // 3. 竖井路口四角街区限高 15m（6-举锤砸穿）
    if (z1 > TOWN_REDLINES.crossingCornerMaxZ + 0.01) {
      for (const cb of TOWN_REDLINES.crossingCornerBoxes) {
        if (boxOverlaps2D(x0, x1, y0, y1, cb)) {
          push({
            rule: 'crossingHeightCap',
            message: `${tag} 在竖井路口四角街区超高达 z=${z1.toFixed(1)}（红线 z≤${TOWN_REDLINES.crossingCornerMaxZ}）`,
            at: [(x0 + x1) / 2, (y0 + y1) / 2, z1],
          });
          break;
        }
      }
    }
    // 4. 城主府书房保护盒（7-起疑）
    const ls = TOWN_REDLINES.lordStudyClearance;
    if (boxOverlaps2D(x0, x1, y0, y1, ls) && z1 > ls.z0 && z0 < ls.z1) {
      push({
        rule: 'lordStudyClearance',
        message: `${tag} 侵入城主府书房保护盒`,
        at: [(x0 + x1) / 2, (y0 + y1) / 2, z1],
      });
    }
  };

  for (const [x, y, z, sx, sy, sz] of part.cuboids) {
    inspectBox(x, x + sx, y, y + sy, z, z + sz, 'Layer1长方体');
    if (violations.length >= maxViolations) return violations;
  }
  for (const m of part.models) {
    inspectBox(m.x, m.x + 1, m.y, m.y + 1, m.z, m.z + 1, `Layer2模型(${m.part})`);
    if (violations.length >= maxViolations) return violations;
  }
  for (const wm of part.windmills) {
    const r = wm.radius;
    inspectBox(wm.x - r, wm.x + r + 1, wm.y - 1, wm.y + 2, wm.z - r, wm.z + r + 1, 'Layer3风车');
    if (violations.length >= maxViolations) return violations;
  }
  return violations;
};

export const assertTownRedlines = (part: MechScenePart): void => {
  const violations = checkTownRedlines(part);
  if (violations.length > 0) {
    const lines = violations.map((v) => `  - [${v.rule}] ${v.message} @ (${v.at.map((n) => n.toFixed(1)).join(', ')})`);
    throw new Error(`边城红线校验失败（共 ${violations.length} 处）：\n${lines.join('\n')}`);
  }
};
