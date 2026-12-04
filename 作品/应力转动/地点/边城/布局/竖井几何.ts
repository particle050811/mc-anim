// B4 工班专属纯模块（零 react / three / asset:）：
// 边城 (-0.5, 100.5) 粗糙不平整阶梯塌陷竖井、11364 同款连块压斜地壳环配置、地下断面断裂铜管/金属桁架，
// 以及与 6-举锤砸穿 逐格砸穿同步的完整体素填块与坑面高度表。
// 坐标系（竖井局部，挂于 [shaftCellCenter.x, shaftCellCenter.y, 0]）：
// - dx, dy ∈ [-11, 11] 整数格，格 (dx, dy) 中心在 (dx, dy)，横跨 [-11.5, +11.5]² 对齐 crater().holeRect；
// - dz ∈ [-144, 0] 相对城面石半砖（y = 135, ORIGIN_Y = 125）：dz = 0 占 z ∈ [10.0, 10.5]，dz < 0 占 z ∈ [10 + dz, 11 + dz]。
import type { V3 } from '@engine/core/坐标.ts';
import { clamp } from '@engine/core/数学.ts';
import type { PressedImpact, Quat } from '@库/特效/受压方块计划.ts';
import type { MechPartName } from '../机械动力/类型.ts';
import { TOWN_REDLINES } from './共用.ts';

/**
 * B4 粗糙塌陷竖井总开关：
 * 供 边城下坠/竖井.tsx、填块.tsx、碎块.tsx 切换启用程序化粗糙竖井 + 11364 连块压斜地壳环。
 */
export const USE_ROUGH_SHAFT = true;

/** 粗糙竖井与边城、古城的统一坐标与尺度约束 */
export const ROUGH_SHAFT_SPEC = {
  /** 竖井中心（边城局部 XY） */
  centerTownXY: TOWN_REDLINES.shaftCenter,
  /** 地面方洞半宽（米，与边城地面 holeRect 及 shaftCutouts ±11 格一致） */
  holeHalfWidth: 11.5,
  /** 格索引半宽（dx, dy ∈ [-11, 11]） */
  gridHalfWidth: 11,
  /** 街面石半砖在片场 4x 世界中的基准游戏 y 与原点 y（z = y - originY） */
  slabGameY: 135,
  originGameY: 125,
  /** 街面顶面场景高度（10 + 0.5） */
  groundTopZ: 10.5,
  /** 井口上部锯齿塌口半径范围（格）：随方位角与深度多频扰动，非圆非方 */
  innerRadiusMin: 3.6,
  innerRadiusMax: 5.5,
  /** 井口周围 11364 连块压斜地壳环的外半径（格，严格控制在 5.0～7.2m 内，外圈平坦承托卫兵） */
  rimTiltRadiusMin: 4.5,
  rimTiltRadiusMax: 7.2,
  /** 井口压斜翘起整格方块目标数量 */
  tiltedRimCount: 64,
  /** 地表以下标准地质分层深度（相对 dz = 0 的向下格数） */
  strataDepth: {
    streetSlabEnd: 1,
    dirtEnd: 4,
    stoneEnd: 108,
    deepslateTransitionEnd: 122,
    caveCeilingDepth: 141,
    bottomDepth: 144,
  },
} as const;

export type ShaftMaterialKind =
  | 'smooth_stone'
  | 'smooth_stone_slab'
  | 'cut_andesite_bricks'
  | 'stone_bricks'
  | 'cracked_stone_bricks'
  | 'dirt'
  | 'coarse_dirt'
  | 'gravel'
  | 'stone'
  | 'cobblestone'
  | 'andesite'
  | 'tuff'
  | 'deepslate'
  | 'deepslate_bricks'
  | 'cracked_deepslate_bricks'
  | 'coal_ore'
  | 'copper_ore'
  | 'zinc_ore'
  | 'deepslate_coal_ore'
  | 'deepslate_copper_ore'
  | 'deepslate_zinc_ore'
  | 'sculk';

/** 各竖井材质对应的 1.20.1 / Create 真实方块状态串（均已核验存在于 engine/voxel 方块表） */
export const SHAFT_MATERIAL_STATE: Record<ShaftMaterialKind, string> = {
  smooth_stone: 'minecraft:smooth_stone',
  smooth_stone_slab: 'minecraft:smooth_stone_slab[type=bottom]',
  cut_andesite_bricks: 'create:cut_andesite_bricks',
  stone_bricks: 'minecraft:stone_bricks',
  cracked_stone_bricks: 'minecraft:cracked_stone_bricks',
  dirt: 'minecraft:dirt',
  coarse_dirt: 'minecraft:coarse_dirt',
  gravel: 'minecraft:gravel',
  stone: 'minecraft:stone',
  cobblestone: 'minecraft:cobblestone',
  andesite: 'minecraft:andesite',
  tuff: 'minecraft:tuff',
  deepslate: 'minecraft:deepslate[axis=y]',
  deepslate_bricks: 'minecraft:deepslate_bricks',
  cracked_deepslate_bricks: 'minecraft:cracked_deepslate_bricks',
  coal_ore: 'minecraft:coal_ore',
  copper_ore: 'minecraft:copper_ore',
  zinc_ore: 'create:zinc_ore',
  deepslate_coal_ore: 'minecraft:deepslate_coal_ore',
  deepslate_copper_ore: 'minecraft:deepslate_copper_ore',
  deepslate_zinc_ore: 'create:deepslate_zinc_ore',
  sculk: 'minecraft:sculk',
};

/** 供 6-举锤砸穿 逐格填块/碎块使用的无属性方块 ID */
export const SHAFT_MATERIAL_BLOCK_ID: Record<ShaftMaterialKind, string> = {
  smooth_stone: 'minecraft:smooth_stone',
  smooth_stone_slab: 'minecraft:smooth_stone_slab',
  cut_andesite_bricks: 'create:cut_andesite_bricks',
  stone_bricks: 'minecraft:stone_bricks',
  cracked_stone_bricks: 'minecraft:cracked_stone_bricks',
  dirt: 'minecraft:dirt',
  coarse_dirt: 'minecraft:coarse_dirt',
  gravel: 'minecraft:gravel',
  stone: 'minecraft:stone',
  cobblestone: 'minecraft:cobblestone',
  andesite: 'minecraft:andesite',
  tuff: 'minecraft:tuff',
  deepslate: 'minecraft:deepslate',
  deepslate_bricks: 'minecraft:deepslate_bricks',
  cracked_deepslate_bricks: 'minecraft:cracked_deepslate_bricks',
  coal_ore: 'minecraft:coal_ore',
  copper_ore: 'minecraft:copper_ore',
  zinc_ore: 'create:zinc_ore',
  deepslate_coal_ore: 'minecraft:deepslate_coal_ore',
  deepslate_copper_ore: 'minecraft:deepslate_copper_ore',
  deepslate_zinc_ore: 'create:deepslate_zinc_ore',
  sculk: 'minecraft:sculk',
};

export const SHAFT_MATERIALS: readonly ShaftMaterialKind[] = Object.keys(SHAFT_MATERIAL_STATE) as ShaftMaterialKind[];
const MATERIAL_TO_CODE = new Map<ShaftMaterialKind, number>(SHAFT_MATERIALS.map((m, i) => [m, i + 1]));

/** 粗糙竖井井壁的一个暴露方块（相对竖井中心的局部整数坐标，dz ≤ 0 往下） */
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
  blockId: string;
  material: ShaftMaterialKind;
  /** 顶面相对竖井原点 z = 0 的场景高度（半砖 dz = 0 为 10.5，整块 dz < 0 为 11 + dz） */
  topOffsetZ: number;
};

/** 井口周围连块压斜石砖的概要规格（与 B0 契约兼容，同时由 PressedBlocks 以 clusterMode='slab' 驱动渲染） */
export type TiltedRimSpec = {
  dx: number;
  dy: number;
  dz: number;
  part: MechPartName;
  finalOffset: V3;
  finalQuat: Quat;
  crackStage: number;
  delaySec: number;
};

/** 井壁地下断面露头的 Create 断裂铜管 / 金属桁架 */
export type BrokenConduitSpec = {
  dx: number;
  dy: number;
  dz: number;
  part: MechPartName;
  rx?: number;
  ry?: number;
  rz?: number;
  scale?: number;
  /** 随锤击深度显现的触发顶面 z（与 breakSecAt 联动） */
  revealTopZ: number;
};

/** 井口震起半格高承托石台（对齐既有编排里脚底高度 +0.5 的 3 名卫兵与黄叛起跳点，零悬空零穿腿） */
export type HeavedPedestalSpec = {
  dx: number;
  dy: number;
  state: string;
  /** 顶面最终高度（相对 groundTopZ 抬高 +0.5，即 11.0） */
  topZ: number;
  /** 轻微自然偏倾角（度），保持顶面中心稳妥承托脚底 */
  tiltDeg: number;
  crackStage: number;
  crackRot: number;
  delaySec: number;
};

/** 喂给 @库/特效/受压方块计划.ts 的虚拟地表块格（严格对齐街面石板/切制石砖，绝不含安山机壳） */
export type RimGridCellEntry = {
  dx: number;
  dy: number;
  /** 0 = 表层街面整格（z ∈ [9.5, 10.5]），-1 = 下层承托路基（z ∈ [8.5, 9.5]） */
  layer: 0 | -1;
  state: string;
};

/** 沿真实锯齿塌口实心边缘半埋斜插的真实石砖碎块（避开井心空洞与角色立足点） */
export type RimWedgeSpec = {
  pos: V3;
  size: V3;
  quat: Quat;
  state: string;
  crackStage: number;
  crackRot: number;
  delaySec: number;
};

/** 塌口剥落台阶（dz = -1 / -2 暴露顶面）的原版挖掘裂纹贴片 */
export type BenchCrackSpec = {
  dx: number;
  dy: number;
  topZ: number;
  stage: number;
  rot: number;
  delaySec: number;
};

/** 粗糙竖井完整计划 */
export type RoughShaftPlan = {
  seed: number;
  halfWidth: number;
  minDz: number;
  /** 紧凑体素编码表（0 = 空气，1..N = SHAFT_MATERIALS[code - 1]），维度 (2*halfWidth+1)² × (1 - minDz) */
  voxelGrid: Uint8Array;
  wallVoxels: RoughWallVoxel[];
  fillVoxels: RoughFillVoxel[];
  tiltedRim: TiltedRimSpec[];
  brokenConduits: BrokenConduitSpec[];
  heavedPedestals: HeavedPedestalSpec[];
  rimWedges: RimWedgeSpec[];
  benchCracks: BenchCrackSpec[];
  /** 供 planPressedBlocks 构造虚拟 BlockGrid 的地表与垫层条目 */
  rimGridEntries: RimGridCellEntry[];
  /** 供 planPressedBlocks 跳过的局部格（已挖空或卫兵平地立足格，避免穿腿） */
  rimExcludedCells: readonly [number, number][];
  /** 供 planPressedBlocks 叠加外圈原版挖掘裂纹的指定格（如卫兵平地立足格） */
  rimExtraCracks: readonly { dx: number; dy: number; stage: number }[];
  /** 坑面高度表：与 竖井4x.坑面.json 同格式（depthGrid[ix][iy] = 相对 groundTopZ 偏移，null 表示直通井底） */
  pitSurface: { halfWidth: number; depthGrid: (number | null)[][] };
};

// ---------- 确定性整数散列（返回 [-1, 1]，不依赖遍历顺序） ----------
const hash3 = (x: number, y: number, z: number, seed: number): number => {
  let h =
    Math.imul(x | 0, 0x27d4eb2d) ^
    Math.imul(y | 0, 0x165667b1) ^
    Math.imul(z | 0, 0x9e3779b1) ^
    Math.imul(seed | 0, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return (((h ^ (h >>> 15)) >>> 0) / 4294967296) * 2 - 1;
};

const hash2 = (x: number, y: number, seed: number): number => hash3(x, y, 0, seed);

// ---------- 既有角色立足点硬约束（不改 边城追兵/ 和 7-4-3/ 编排也能 100% 实踩承托、零悬空零穿腿） ----------
// 来源：边城追兵/编排/卫兵.ts（9 名卫兵停位）、二人.ts（刘/黄起跳）、7-4-3/坑口.ts（刘/黄落点）。
export const SHAFT_ACTOR_FOOTHOLDS = {
  /** 编排脚底在 +0.5（z = 11.0）的位置：建震起厚石板台精确承托 */
  heavedHalf: [
    [-3, 6], // Guard 0 (-3.36, 5.82)
    [6, -1], // Guard 7 (5.98, -1.05)
    [-6, -3], // Guard 8 (-5.72, -3.30)
    [1, 6], // 6-3-10 黄叛起跳踏脚石 (0.90, 6.20, lift=+0.5)
  ] as readonly [number, number][],
  /** 编排脚底在 0.0（z = 10.5）的平街面位置及卫兵清障缓冲：保持平整叠轻裂纹、绝不翻翘夹腿 */
  flatClear: [
    [3, 6], [3, 5], [2, 6], [4, 6], [4, 5], [3, 7], // Guard 1 (3.19, 5.53) 周围清障
    [-6, 4], [-5, 4], [-6, 3], [-7, 4], [-6, 5], [-5, 5], // Guard 2 (-5.57, 3.90) 周围清障
    [6, 4], [5, 4], [6, 3], [7, 4], [6, 5], [5, 5], // Guard 3 (6.13, 4.29) 周围清障
    [-4, 6], [-3, 7], [-2, 6], [-4, 5], // Guard 0 (-3.36, 5.82) 周围清障
    [7, -1], [7, 0], [7, 1], [6, 0], [6, -2], [5, -1], // Guard 5/7 周围清障
    [-7, 1], [-7, 0], [-7, -1], [-6, 0], [-7, 2], [-6, 2], // Guard 4/6 周围清障
    [-7, -3], [-6, -4], [-5, -3], [-7, -2], // Guard 8 (-5.72, -3.30) 周围清障
    [0, 6], [-1, 6], [2, 6], // 6-3-10 两人冲刺起跳通道北沿
  ] as readonly [number, number][],
  /** 编排脚底在 -0.5（z = 10.0）的石半砖剥落平台：精确只剥 dz = 0，保留 dz = -1 坚实顶面 */
  strippedBench: [
    [-6, 1], // Guard 4 (-6.22, 1.10)
    [6, 1], // Guard 5 (6.32, 1.12)
    [-1, 5], [-2, 5], [0, 5], [-1, 4], // 7-4-3 刘心忠落点 (-1.30, 4.70) 与 6-3-10 刘起跳 (-0.70, 5.00)
    [1, 4], [2, 4], [1, 5], // 7-4-3 黄叛落点 (1.40, 4.40)
  ] as readonly [number, number][],
  /** 编排脚底在 -1.5（z = 9.0）的西侧一级塌方台阶：精确只挖 dz = 0, -1，保留 dz = -2 顶面 */
  westStepBench: [
    [-6, -1], // Guard 6 (-6.29, -1.11)
    [-6, -2],
  ] as readonly [number, number][],
} as const;

const cellKey2 = (dx: number, dy: number) => `${dx},${dy}`;

const HEAVED_SET = new Set(SHAFT_ACTOR_FOOTHOLDS.heavedHalf.map(([x, y]) => cellKey2(x, y)));
const FLAT_CLEAR_SET = new Set(SHAFT_ACTOR_FOOTHOLDS.flatClear.map(([x, y]) => cellKey2(x, y)));
const STRIPPED_SET = new Set(SHAFT_ACTOR_FOOTHOLDS.strippedBench.map(([x, y]) => cellKey2(x, y)));
const WEST_STEP_SET = new Set(SHAFT_ACTOR_FOOTHOLDS.westStepBench.map(([x, y]) => cellKey2(x, y)));

// ---------- 多频锯齿不规则塌口与凹凸井筒轮廓 ----------
const angularPerturb = (theta: number): number => {
  // 多频谐波（非圆、非规则正方形）
  let p =
    0.56 * Math.sin(3 * theta + 0.65) +
    0.42 * Math.cos(5 * theta - 1.15) +
    0.28 * Math.sin(7 * theta + 2.05) +
    0.24 * Math.cos(2 * theta - 0.35);
  // 东南向不对称冲击撕裂槽（无卫兵遮挡，强化锯齿不规则轮廓）
  const dSE = Math.atan2(Math.sin(theta + 0.72), Math.cos(theta + 0.72));
  p += 0.95 * Math.exp(-(dSE * dSE) / (2 * 0.24 * 0.24));
  // 西南-西侧塌方裂口（自然衔接到 Guard 6 西侧崩塌台阶）
  const dW = Math.atan2(Math.sin(theta - 2.96), Math.cos(theta - 2.96));
  p += 0.72 * Math.exp(-(dW * dW) / (2 * 0.26 * 0.26));
  // 东北小崩缺口
  const dNE = Math.atan2(Math.sin(theta - 0.42), Math.cos(theta - 0.42));
  p += 0.55 * Math.exp(-(dNE * dNE) / (2 * 0.22 * 0.22));
  // 正北向（theta ≈ π/2）略收窄 0.55 格，为 7-4-3 两人坑北落点留足坚实宽沿
  const dN = Math.atan2(Math.sin(theta - Math.PI / 2), Math.cos(theta - Math.PI / 2));
  p -= 0.62 * Math.exp(-(dN * dN) / (2 * 0.35 * 0.35));
  return p;
};

/** 计算某格 (dx, dy, dz) 是否被重锤砸穿挖空（纯确定性，无任何平滑圆柱/规则方井） */
export const isRoughShaftCut = (dx: number, dy: number, dz: number, seed = 20261204): boolean => {
  const hw = ROUGH_SHAFT_SPEC.gridHalfWidth;
  if (Math.abs(dx) >= hw || Math.abs(dy) >= hw) return false;
  const depth = -dz; // 0 = 街面石半砖, 1 = 路基下第 1 层, 141 = 古城洞顶底面
  const key = cellKey2(dx, dy);

  // 角色硬承托约束（优先级最高，保 13 个立足点零悬空零穿腿）
  if (HEAVED_SET.has(key) || FLAT_CLEAR_SET.has(key)) return false;
  if (STRIPPED_SET.has(key)) return depth === 0;
  if (WEST_STEP_SET.has(key)) return depth <= 1;

  const r = Math.hypot(dx, dy);
  // 核心通行净空保底：李樱 + 压路机滚筒（半径 ~0.95m）、偏心跟拍相机、7-4-3 跃井通道绝对畅通
  if (r <= 2.05) return true;

  const theta = Math.atan2(dy, dx);
  const ang = angularPerturb(theta);

  // 1) 上部喇叭状锯齿塌口 + 台阶崩塌斜坡（depth = 0 .. 11）
  if (depth <= 11) {
    // 阶梯状收敛半径：地表锯齿最宽，经 3 级土石台阶收缩进深井
    const baseByDepth = [4.75, 4.25, 3.85, 3.55, 3.35, 3.22, 3.12, 3.04, 2.98, 2.92, 2.88, 2.84];
    const baseR = baseByDepth[depth]!;
    const angScale = depth === 0 ? 0.85 : depth <= 3 ? 0.72 : 0.56;
    const coarseChip = hash3(Math.floor(dx / 2), Math.floor(dy / 2), Math.floor(depth / 2), seed + 13) * 0.48;
    const fineChip = hash3(dx, dy, depth, seed + 29) * 0.34;
    const radius = clamp(baseR + ang * angScale + coarseChip + fineChip, 2.15, depth === 0 ? 5.75 : 5.1);
    return r <= radius;
  }

  // 2) 底部古城洞顶倒喇叭崩裂破口（depth = 135 .. 144）
  if (depth >= 135) {
    const k = clamp((depth - 135) / 8, 0, 1);
    const baseR = 2.85 + k * 1.55;
    const coarse = hash3(Math.floor(dx / 2), Math.floor(dy / 2), Math.floor(depth / 2), seed + 41) * 0.55;
    const fine = hash3(dx, dy, depth, seed + 53) * 0.32;
    const radius = clamp(baseR + ang * (0.45 + 0.3 * k) + coarse + fine, 2.2, 5.4);
    return r <= radius;
  }

  // 3) 主地质井筒（depth = 12 .. 134）：波浪扩缩 + 螺旋岩脊 + 局部 2×2 剥落岩腔，犬牙交错
  const wave = 0.38 * Math.sin(depth * 0.145 + 0.4) + 0.28 * Math.cos(depth * 0.062 - 1.1);
  const spiral = 0.48 * Math.sin(3 * theta + depth * 0.085) + 0.34 * Math.cos(5 * theta - depth * 0.068);
  const ledge = hash3(Math.floor(dx / 2), Math.floor(dy / 2), Math.floor(depth / 3), seed + 71) * 0.58;
  const chip = hash3(dx, dy, depth, seed + 83) * 0.38;
  const radius = clamp(2.82 + wave + spiral * 0.65 + ledge + chip, 2.12, 4.45);
  return r <= radius;
};

/** 真实地质分层配材（街面石半砖/切制石砖 → 泥土砂砾 → 石头安山岩圆石+铜/煤/锌矿 → 深板岩与深板岩砖 → 幽匿洞顶） */
export const roughShaftMaterialAt = (dx: number, dy: number, dz: number, seed = 20261204): ShaftMaterialKind => {
  const depth = -dz;
  const r = Math.hypot(dx, dy);
  const n1 = hash3(dx, dy, dz, seed + 101);
  const n2 = hash3(dx, dy, dz, seed + 137);
  const cluster = hash3(Math.floor(dx / 2), Math.floor(dy / 2), Math.floor(dz / 2), seed + 173);

  // 第 1 层：城内街面（平滑石台阶为主，紧靠塌口沿 1~2 格混少量切制安山岩/裂纹石砖，零机壳）
  if (depth === 0) {
    if (r < 6.4 && n1 > 0.72) return 'cracked_stone_bricks';
    if (r < 6.8 && n1 > 0.54) return 'cut_andesite_bricks';
    return 'smooth_stone_slab';
  }

  // 第 2 层：路基与泥土/砂砾层（depth = 1 .. 4）
  if (depth === 1) {
    if (n1 > 0.45) return 'cobblestone';
    if (n1 > 0.24) return 'cut_andesite_bricks';
    if (cluster > 0.42) return 'gravel';
    return n2 > 0.15 ? 'coarse_dirt' : 'dirt';
  }
  if (depth <= ROUGH_SHAFT_SPEC.strataDepth.dirtEnd) {
    // 泥土底界略带起伏，更像真实地质断面
    if (depth === 4 && cluster < -0.25) return n1 > 0 ? 'cobblestone' : 'stone';
    if (cluster > 0.48 && n2 > -0.1) return 'gravel';
    if (n1 > 0.32) return 'coarse_dirt';
    return 'dirt';
  }

  // 第 3 层：主岩层（石头、安山岩、圆石、凝灰岩 + 零星铜矿/煤矿/Create 锌矿）
  if (depth <= ROUGH_SHAFT_SPEC.strataDepth.stoneEnd) {
    // 浅层石顶（depth 5..14）圆石碎裂感更强，体现重锤震裂
    if (depth <= 14 && n1 > 0.46) return 'cobblestone';
    // 矿脉成簇出现（铜矿、煤矿、Create 锌矿）
    const oreCluster = hash3(Math.floor(dx / 2), Math.floor(dy / 2), Math.floor(dz / 2), seed + 211);
    if (oreCluster > 0.74) {
      if (n2 > 0.32) return 'copper_ore';
      if (n2 > -0.25) return 'coal_ore';
      return 'zinc_ore';
    }
    if (cluster > 0.42) return 'andesite';
    if (cluster < -0.58 && depth > 35) return 'tuff';
    if (n1 > 0.62) return 'cobblestone';
    if (depth <= 22 && cluster > 0.15 && n2 > 0.62) return 'gravel';
    return 'stone';
  }

  // 第 4 层：深板岩过渡与深层深板岩/深板岩砖/深层矿脉（depth = 109 .. 138）
  if (depth <= 138) {
    const transK = clamp((depth - ROUGH_SHAFT_SPEC.strataDepth.stoneEnd) / 14, 0, 1);
    if (transK < 1 && n1 * 0.5 + 0.5 > transK) {
      if (cluster > 0.35) return 'tuff';
      return n2 > 0.45 ? 'cobblestone' : 'stone';
    }
    const deepOre = hash3(Math.floor(dx / 2), Math.floor(dy / 2), Math.floor(dz / 2), seed + 257);
    if (deepOre > 0.76) {
      if (n2 > 0.25) return 'deepslate_copper_ore';
      if (n2 > -0.3) return 'deepslate_zinc_ore';
      return 'deepslate_coal_ore';
    }
    // 贴近古城洞顶遗迹带混入深板岩砖与裂纹深板岩砖
    if (depth >= 126 && cluster > 0.46) {
      return n1 > 0 ? 'cracked_deepslate_bricks' : 'deepslate_bricks';
    }
    if (cluster < -0.55) return 'tuff';
    return 'deepslate';
  }

  // 第 5 层：古城幽匿浸染洞顶（depth = 139 .. 144）
  const sculkPatch = hash3(Math.floor(dx / 2), Math.floor(dy / 2), Math.floor(dz / 2), seed + 307);
  if (sculkPatch > -0.15 || n1 > 0.1) return 'sculk';
  if (n2 > 0.55) return 'cracked_deepslate_bricks';
  if (n2 < -0.72) return 'deepslate_copper_ore';
  return 'deepslate';
};

/** 街面压斜连块地壳的纯石街面配材（100% 真实石街面与路砖，绝不出现安山机壳/木箱） */
const rimStreetBlockState = (dx: number, dy: number, r: number, seed: number): string => {
  const n1 = hash2(dx, dy, seed + 401);
  const n2 = hash2(dx, dy, seed + 409);
  // 内沿紧靠塌口的一圈略增切制安山岩砖、裂纹石砖与碎圆石
  if (r < 5.6) {
    if (n1 > 0.58) return 'minecraft:cracked_stone_bricks';
    if (n1 > 0.22) return 'create:cut_andesite_bricks';
    if (n2 < -0.55) return 'minecraft:cobblestone';
    return 'minecraft:smooth_stone_slab[type=double]';
  }
  if (n1 > 0.72) return 'create:cut_andesite_bricks';
  if (n1 > 0.52) return 'minecraft:cracked_stone_bricks';
  if (n1 > 0.36) return 'minecraft:stone_bricks';
  if (n2 < -0.72) return 'minecraft:stone';
  return 'minecraft:smooth_stone_slab[type=double]';
};

/** 构造对接 @库/特效/受压方块计划.ts 的 11364 连块刚体地壳 PressedImpact 参数 */
export const roughShaftPressedImpact = (
  impactSec: number,
  shaftSceneAt: V3,
  seed = 63601,
  opts?: {
    excludeCells?: readonly V3[];
    extraSurfaceCracks?: readonly { game: V3; stage: number }[];
  },
): PressedImpact => ({
  sec: impactSec,
  at: shaftSceneAt,
  radius: ROUGH_SHAFT_SPEC.rimTiltRadiusMax,
  crackRadius: ROUGH_SHAFT_SPEC.rimTiltRadiusMax + 0.9,
  strength: 2.1,
  clusterMode: 'slab',
  clusterSizeRange: [2, 5],
  keepCenterStandable: false,
  popSec: 0.16,
  waveSpeed: 56,
  tiltRangeDeg: [20, 42],
  reliefScale: 1.05,
  // 主世界明亮浅灰石砖上裂纹克制分档 [1, 5]，清晰见原版 16×16 像素凿裂纹又绝不把浅灰石砖糊成黑麻点
  crackStageRange: [1, 5],
  // 竖井中心 r <= 2.25 是 141m 深空洞，不用受压方块自带的近心 wedge，改由 plan.rimWedges 沿真实实心塌口沿铺设
  wedgeCount: 0,
  excludeCells: opts?.excludeCells,
  extraSurfaceCracks: opts?.extraSurfaceCracks,
  seed,
});

// 竖井内部 6 邻域方向
const DIR6: readonly [number, number, number][] = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
];

/** 在塌口下方 dz = -2 .. -3 的真实土石断面上，自动探测实心壁→空洞法向安插实体串联断裂铜管与扭曲金属桁架 */
const buildBrokenConduits = (
  isSolid: (dx: number, dy: number, dz: number) => boolean,
  seed: number,
): BrokenConduitSpec[] => {
  const out: BrokenConduitSpec[] = [];
  // 仅使用 Create 完整 6/16 面实体模型（铜管节、铜机壳、金属桁架X/Z、传动杆），避免 2 面开口薄片 铜管X/Y/Z
  const candidates: {
    dirX: number;
    dirY: number;
    dz: number;
    kind: 'pipe' | 'girder' | 'shaft';
    axis: 'x' | 'y';
  }[] = [
    { dirX: 1, dirY: 0, dz: -2, kind: 'pipe', axis: 'x' }, // 东断面主蒸汽铜管
    { dirX: -1, dirY: 0, dz: -2, kind: 'pipe', axis: 'x' }, // 西断面主蒸汽铜管
    { dirX: 0, dirY: -1, dz: -2, kind: 'pipe', axis: 'y' }, // 南断面南北大街地下主铜管
    { dirX: 0, dirY: 1, dz: -3, kind: 'pipe', axis: 'y' }, // 北断面地下主铜管（深 3m）
    { dirX: 1, dirY: -1, dz: -3, kind: 'girder', axis: 'x' }, // 东南断面扭曲工业铁桁架
    { dirX: -1, dirY: 1, dz: -3, kind: 'girder', axis: 'y' }, // 西北断面扭曲工业铁桁架
    { dirX: -1, dirY: -1, dz: -2, kind: 'shaft', axis: 'x' }, // 西南断面断裂地下传动杆
  ];

  const used = new Set<string>();
  for (let idx = 0; idx < candidates.length; idx++) {
    const c = candidates[idx]!;
    // 从井心沿 (dirX, dirY) 往外找第一个空洞→实心壁的地下土石断面格
    let wallDx = 0;
    let wallDy = 0;
    let found = false;
    for (let step = 2; step <= 6; step++) {
      const tx = Math.round(c.dirX * step);
      const ty = Math.round(c.dirY * step);
      const prevX = Math.round(c.dirX * (step - 1));
      const prevY = Math.round(c.dirY * (step - 1));
      if (!isSolid(prevX, prevY, c.dz) && isSolid(tx, ty, c.dz)) {
        wallDx = tx;
        wallDy = ty;
        found = true;
        break;
      }
    }
    if (!found || c.dz > -2) continue;
    // 沿水平向井心方向单位向量（保证多节管件紧密咬合从实心壁内连续探出，绝不悬空断节）
    const invLen = 1 / Math.hypot(c.dirX, c.dirY);
    const inX = -c.dirX * invLen;
    const inY = -c.dirY * invLen;
    const k = `${wallDx},${wallDy},${c.dz}`;
    if (used.has(k)) continue;
    used.add(k);

    const n = hash3(wallDx, wallDy, c.dz, seed + 503 + idx * 17);
    const droop = 0.2 + Math.abs(n) * 0.22; // 末端下弯 11°～24°
    const bendRx = c.axis === 'y' ? (c.dirY > 0 ? -droop : droop) : n * 0.1;
    const bendRy = c.axis === 'x' ? (c.dirX > 0 ? droop : -droop) : n * 0.1;
    const revealTopZ = 11 + c.dz;

    if (c.kind === 'pipe') {
      // 第 0 节：半埋进土石壁面内的铜管穿墙法兰基座（紧贴壁面无空隙）
      out.push({
        dx: wallDx + inX * 0.18,
        dy: wallDy + inY * 0.18,
        dz: c.dz,
        part: '铜机壳',
        rx: bendRx * 0.2,
        ry: bendRy * 0.2,
        rz: 0,
        scale: 0.78,
        revealTopZ,
      });
      // 第 1 节：紧咬法兰伸出断面的完整 6 面铜管节
      out.push({
        dx: wallDx + inX * 0.66,
        dy: wallDy + inY * 0.66,
        dz: c.dz - 0.06,
        part: '铜管节',
        rx: bendRx * 0.7,
        ry: bendRy * 0.7,
        rz: 0,
        scale: 0.94,
        revealTopZ,
      });
      // 第 2 节：紧接第 1 节向下砸弯折断的铜管末端
      out.push({
        dx: wallDx + inX * 1.12,
        dy: wallDy + inY * 1.12,
        dz: c.dz - 0.22,
        part: '铜管节',
        rx: bendRx * 1.35,
        ry: bendRy * 1.35,
        rz: n * 0.14,
        scale: 0.86,
        revealTopZ,
      });
    } else if (c.kind === 'girder') {
      // 完整 16 面水平工业工字钢桁架：从实心壁内连续挑出并下压弯曲
      const part: MechPartName = c.axis === 'x' ? '金属桁架X' : '金属桁架Z';
      out.push({
        dx: wallDx + inX * 0.22,
        dy: wallDy + inY * 0.22,
        dz: c.dz,
        part,
        rx: bendRx * 0.35,
        ry: bendRy * 0.35,
        rz: 0,
        scale: 0.96,
        revealTopZ,
      });
      out.push({
        dx: wallDx + inX * 0.96,
        dy: wallDy + inY * 0.96,
        dz: c.dz - 0.18,
        part,
        rx: bendRx * 1.15,
        ry: bendRy * 1.15,
        rz: n * 0.15,
        scale: 0.92,
        revealTopZ,
      });
    } else {
      // 断裂露头的地下应力传动轴
      out.push({
        dx: wallDx + inX * 0.45,
        dy: wallDy + inY * 0.45,
        dz: c.dz - 0.05,
        part: '传动杆',
        rx: bendRx * 0.8,
        ry: bendRy * 0.8,
        rz: c.axis === 'y' ? Math.PI / 2 : 0,
        scale: 1,
        revealTopZ,
      });
    }
  }
  return out;
};

const planCache = new Map<number, RoughShaftPlan>();

/**
 * 构建完整粗糙不平整塌陷竖井计划（同一份确定性结果同步驱动：静态井壁 + 11364 连块压斜地壳 + 断裂铜管 + 逐格砸穿填块 + 坑面表）。
 */
export const buildRoughShaftPlan = (seed = 20261204): RoughShaftPlan => {
  const cached = planCache.get(seed);
  if (cached) return cached;

  const hw = ROUGH_SHAFT_SPEC.gridHalfWidth; // 11
  const span = hw * 2 + 1; // 23
  const minDz = -ROUGH_SHAFT_SPEC.strataDepth.bottomDepth; // -144
  const nz = 1 - minDz; // 145 (dz ∈ [-144, 0])
  const strideZ = span * span;
  const voxelGrid = new Uint8Array(strideZ * nz);

  const vIdx = (dx: number, dy: number, dz: number) => (dz - minDz) * strideZ + (dy + hw) * span + (dx + hw);
  const inBounds = (dx: number, dy: number, dz: number) =>
    dx >= -hw && dx <= hw && dy >= -hw && dy <= hw && dz >= minDz && dz <= 0;

  const fillVoxels: RoughFillVoxel[] = [];

  // 1. 生成完整体素体并同步记录被挖空集合 fillVoxels（从上到下，确保每层逐格砸穿完整连贯）
  for (let dz = 0; dz >= minDz; dz--) {
    const topOffsetZ = dz === 0 ? ROUGH_SHAFT_SPEC.groundTopZ : 11 + dz;
    for (let dy = -hw; dy <= hw; dy++) {
      for (let dx = -hw; dx <= hw; dx++) {
        const mat = roughShaftMaterialAt(dx, dy, dz, seed);
        if (isRoughShaftCut(dx, dy, dz, seed)) {
          // 最底 1 层（dz = -144, y = -9）对应古城洞顶下沿已属空洞区，旧填块止于 y = -8（dz = -143）
          if (dz >= -143) {
            fillVoxels.push({
              dx,
              dy,
              dz,
              blockId: SHAFT_MATERIAL_BLOCK_ID[mat],
              material: mat,
              topOffsetZ,
            });
          }
        } else {
          voxelGrid[vIdx(dx, dy, dz)] = MATERIAL_TO_CODE.get(mat)!;
        }
      }
    }
  }

  const isSolid = (dx: number, dy: number, dz: number): boolean => {
    if (!inBounds(dx, dy, dz)) return true; // 井柱外部视作实心岩体，不额外生成外向侧面
    return voxelGrid[vIdx(dx, dy, dz)]! > 0;
  };

  // 2. 收集有暴露面的静态井壁体素（剔除完全埋死的内部格）
  const wallVoxels: RoughWallVoxel[] = [];
  for (let dz = 0; dz >= minDz; dz--) {
    for (let dy = -hw; dy <= hw; dy++) {
      for (let dx = -hw; dx <= hw; dx++) {
        const code = voxelGrid[vIdx(dx, dy, dz)]!;
        if (code === 0) continue;
        let exposed = dz === 0; // 地表顶面始终暴露
        if (!exposed) {
          for (const [ox, oy, oz] of DIR6) {
            const nx = dx + ox;
            const ny = dy + oy;
            const nzCoord = dz + oz;
            // 最底面（dz = -144 下方）临古城空洞暴露，但周边外墙侧面（|nx| > hw || |ny| > hw）贴周围岩体不暴露
            if (nzCoord < minDz) {
              exposed = true;
              break;
            }
            if (nzCoord > 0) {
              exposed = true;
              break;
            }
            if (inBounds(nx, ny, nzCoord) && voxelGrid[vIdx(nx, ny, nzCoord)] === 0) {
              exposed = true;
              break;
            }
          }
        }
        if (exposed) {
          wallVoxels.push({ dx, dy, dz, material: SHAFT_MATERIALS[code - 1]! });
        }
      }
    }
  }

  // 3. 计算与 竖井4x.坑面.json 同格式的坑面高度表（depthGrid[ix][iy] = 相对 groundTopZ 偏移，null = 直通井底）
  const depthGrid: (number | null)[][] = Array.from({ length: span }, () => new Array<number | null>(span).fill(0));
  for (let ix = 0; ix < span; ix++) {
    const dx = ix - hw;
    for (let iy = 0; iy < span; iy++) {
      const dy = iy - hw;
      const k = cellKey2(dx, dy);
      if (HEAVED_SET.has(k)) {
        depthGrid[ix]![iy] = 0.5;
        continue;
      }
      let topDz: number | null = null;
      for (let dz = 0; dz >= minDz; dz--) {
        if (voxelGrid[vIdx(dx, dy, dz)]! > 0) {
          topDz = dz;
          break;
        }
      }
      if (topDz === null) {
        depthGrid[ix]![iy] = null;
      } else if (topDz === 0) {
        depthGrid[ix]![iy] = 0;
      } else {
        // dz < 0 整块顶面在 11 + dz，相对 groundTopZ = 10.5 的偏移 = dz + 0.5
        depthGrid[ix]![iy] = topDz + 0.5;
      }
    }
  }

  // 4. 构建喂给 11364 连块压斜引擎（planPressedBlocks）的虚拟地表网格与排除格
  const rimGridEntries: RimGridCellEntry[] = [];
  const rimExcludedCells: [number, number][] = [];
  const rimExtraCracks: { dx: number; dy: number; stage: number }[] = [];
  const benchCracks: BenchCrackSpec[] = [];
  const rimWedges: RimWedgeSpec[] = [];
  const tiltedRim: TiltedRimSpec[] = [];

  for (let dy = -hw; dy <= hw; dy++) {
    for (let dx = -hw; dx <= hw; dx++) {
      const r = Math.hypot(dx, dy);
      const k = cellKey2(dx, dy);
      const hasSurface = voxelGrid[vIdx(dx, dy, 0)]! > 0;
      const hasSub = voxelGrid[vIdx(dx, dy, -1)]! > 0;

      // 下层垫层（layer = -1，对应 gy = 8）：只给有表层的格做 9.5 深暗断缝底面，
      // 防止 planPressedBlocks 在 dz = -1 剥落台阶上把裂纹埋在 9.5（实际静态顶面在 10.0）
      if (hasSurface && hasSub) {
        const subMat = roughShaftMaterialAt(dx, dy, -1, seed);
        rimGridEntries.push({ dx, dy, layer: -1, state: SHAFT_MATERIAL_STATE[subMat] });
      }

      // 剥落台阶（dz = -1 或 -2 暴露顶面）：只给石质路基格叠加轻中度挖掘裂纹，泥土/砂砾本来松散不画黑网
      if (!hasSurface && r <= ROUGH_SHAFT_SPEC.rimTiltRadiusMax) {
        const relH = depthGrid[dx + hw]![dy + hw]!;
        if (typeof relH === 'number' && relH >= -2.6 && relH <= -0.4) {
          const exposedDz = Math.round(relH - 0.5);
          const exposedMat = roughShaftMaterialAt(dx, dy, exposedDz, seed);
          const isStoneBench =
            exposedMat === 'cobblestone' ||
            exposedMat === 'cut_andesite_bricks' ||
            exposedMat === 'stone' ||
            exposedMat === 'andesite';
          const n = hash2(dx, dy, seed + 587);
          if (isStoneBench && n > -0.1) {
            benchCracks.push({
              dx,
              dy,
              topZ: ROUGH_SHAFT_SPEC.groundTopZ + relH,
              stage: clamp(Math.round(3.5 + n * 2), 2, 5),
              rot: Math.abs(Math.floor((n + 1) * 8)) & 3,
              delaySec: r / 56,
            });
          }
        }
      }

      // 表层街面（layer = 0，对应 gy = 9）：严格只用街面石板/切制石砖/裂砖，绝不放安山机壳
      if (hasSurface) {
        rimGridEntries.push({ dx, dy, layer: 0, state: rimStreetBlockState(dx, dy, r, seed) });
      }

      // 角色平地立足格与震起石台格：排除翻翘（不绊腿），仅在贴近坑沿的平地格叠加克制的原版挖掘裂纹
      if (FLAT_CLEAR_SET.has(k) || HEAVED_SET.has(k)) {
        rimExcludedCells.push([dx, dy]);
        if (FLAT_CLEAR_SET.has(k) && r <= ROUGH_SHAFT_SPEC.rimTiltRadiusMax + 0.6) {
          const n = hash2(dx, dy, seed + 613);
          if (n > -0.15) {
            const stage = clamp(Math.round(2.5 - (r - 5.5) * 0.6 + n), 1, 3);
            rimExtraCracks.push({ dx, dy, stage });
          }
        }
      } else if (hasSurface && r <= ROUGH_SHAFT_SPEC.rimTiltRadiusMax + 0.35) {
        // 同步输出一份 tiltedRim 摘要清单满足 B0 契约检验（实际 11364 刚体姿态由 planPressedBlocks slab 模式计算）
        const n = hash2(dx, dy, seed + 641);
        const invR = r > 1e-4 ? 1 / r : 1;
        const ux = dx * invR;
        const uy = dy * invR;
        const ang = (0.32 + Math.abs(n) * 0.32) * 0.5;
        const s = Math.sin(ang);
        tiltedRim.push({
          dx,
          dy,
          dz: 0,
          part: n > 0.45 ? '切制安山岩砖' : n > 0.1 ? '裂纹石砖' : '平滑石头',
          finalOffset: [ux * 0.12, uy * 0.12, 0.18 + n * 0.12],
          finalQuat: [uy * s, -ux * s, 0, Math.cos(ang)],
          crackStage: clamp(Math.round(4 + n * 2), 2, 6),
          delaySec: r / 56,
        });
      }

      // 沿真实塌口实心沿（避开全部角色立足格）生成半埋斜插的崩裂石块碎屑，增强锯齿层次
      if (
        !FLAT_CLEAR_SET.has(k) &&
        !HEAVED_SET.has(k) &&
        !STRIPPED_SET.has(k) &&
        !WEST_STEP_SET.has(k) &&
        r >= 4.2 &&
        r <= ROUGH_SHAFT_SPEC.rimTiltRadiusMax + 0.4
      ) {
        const relH = depthGrid[dx + hw]![dy + hw]!;
        if (typeof relH === 'number' && relH >= -1.6) {
          const wn = hash2(dx, dy, seed + 757);
          if (wn > 0.72) {
            const wn2 = hash2(dx, dy, seed + 769);
            const wn3 = hash2(dx, dy, seed + 787);
            const sz = 0.28 + (wn2 * 0.5 + 0.5) * 0.24;
            const invR = r > 1e-4 ? 1 / r : 1;
            const ux = dx * invR;
            const uy = dy * invR;
            const tilt = (0.45 + Math.abs(wn2) * 0.45) * 0.5;
            const sT = Math.sin(tilt);
            rimWedges.push({
              pos: [
                dx + wn2 * 0.26,
                dy + wn3 * 0.26,
                ROUGH_SHAFT_SPEC.groundTopZ + relH + sz * 0.14,
              ],
              size: [sz, sz * (0.82 + Math.abs(wn3) * 0.35), sz * (0.68 + Math.abs(wn2) * 0.3)],
              quat: [uy * sT, -ux * sT, wn3 * 0.22, Math.cos(tilt)],
              state: rimStreetBlockState(dx, dy, r, seed + 19),
              crackStage: clamp(Math.round(3.5 + wn2 * 1.5), 2, 5),
              crackRot: Math.abs(Math.floor((wn3 + 1) * 8)) & 3,
              delaySec: r / 56,
            });
          }
        }
      }
    }
  }

  // 5. 生成 4 块震起厚石板承托台（Guard 0 / Guard 7 / Guard 8 / Huang 起跳踏脚石，顶面精确 = 11.0）
  const heavedPedestals: HeavedPedestalSpec[] = SHAFT_ACTOR_FOOTHOLDS.heavedHalf.map(([dx, dy], i) => {
    const r = Math.hypot(dx, dy);
    const n = hash2(dx, dy, seed + 701 + i * 19);
    return {
      dx,
      dy,
      state: i % 2 === 0 ? 'minecraft:smooth_stone_slab[type=double]' : 'create:cut_andesite_bricks',
      topZ: ROUGH_SHAFT_SPEC.groundTopZ + 0.5,
      tiltDeg: 3.5 + Math.abs(n) * 2.5,
      crackStage: clamp(Math.round(4 + n * 1.5), 2, 5),
      crackRot: Math.abs(Math.floor((n + 1) * 8)) & 3,
      delaySec: r / 56,
    };
  });

  // 6. 自动沿塌口地下断面（dz = -1 .. -3）安插断裂铜管与扭曲工业桁架
  const brokenConduits = buildBrokenConduits(isSolid, seed);

  const plan: RoughShaftPlan = {
    seed,
    halfWidth: hw,
    minDz,
    voxelGrid,
    wallVoxels,
    fillVoxels,
    tiltedRim,
    brokenConduits,
    heavedPedestals,
    rimWedges,
    benchCracks,
    rimGridEntries,
    rimExcludedCells,
    rimExtraCracks,
    pitSurface: { halfWidth: hw, depthGrid },
  };
  planCache.set(seed, plan);
  return plan;
};
