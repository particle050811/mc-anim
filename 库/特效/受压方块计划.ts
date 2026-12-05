// 受压倾斜方块与原版挖掘裂纹的计划（纯模块，不引 react、three、asset:）：
// 重落地、重击或竖井砸穿时，冲击圈内真实的地面整格方块不是画 2D 黑色条纹，而是照《设身处地10》（含第 11364 帧）的 MC 风格：
// - 支持单格压斜（single）与连块刚体地壳翻翘（slab）：相邻 2～5 格连通方块组成 2×2 / 3×2 / L 形刚体板块，共享偏内缘旋转枢轴与倾斜四元数，
//   成片翻涌翘起 20°～45°、外沿高抬形成锯齿状方块巨浪剪影与深黑断缝阴影；
// - 压斜方块 6 面自带原版 destroy_stage_0..9 像素裂纹（由 受压方块.tsx 融进同遍片元着色器，零 z-fighting）；
// - 支持按冲击时刻分阶段隐藏原地形格（hideGroups / pressedHideBoxesAt），冲击前保持原网格原版烘焙 AO 零色差，冲击瞬间无缝接管并补齐邻格洞壁与坑底面；
// - 外圈未翻起地面、碎坑底面与 surfaceOnly 轻冲击（如强者疾跑重脚印）叠加原版 destroy_stage 表面像素裂纹。
// 坐标：场景坐标（Z 朝上、北 = +Y，1 = 一格）；时间：秒；随机全用 mulberry32 与确定性坐标散列。
import type { V3 } from '../../engine/core/坐标.ts';
import { clamp, clamp01, easeOutCubic, lerp, mulberry32, rad, smoothstep01 } from '../../engine/core/数学.ts';
import type { BlockGrid } from '../../engine/voxel/方块格.ts';
import { faceStride } from '../../engine/voxel/真实方块表.ts';

export type Quat = [number, number, number, number];
export type ClusterMode = 'single' | 'slab';

export type PressedBlockWorld = {
  grid: BlockGrid;
  origin: readonly [number, number, number];
  biome?: string;
  /** 返回 true 的游戏格在 sec 时刻已不可作为压斜源（如受硬保护的尖啸体/感测体/箱子、已被灾变震地挪走或已被崩碎/rimTilt 接管的格） */
  exclude?: (gx: number, gy: number, gz: number, sec: number) => boolean;
  /** 可选：返回 true 的格视为硬保护或外部占位格，连下方坑底也不补表面裂纹（默认回落到 exclude） */
  protect?: (gx: number, gy: number, gz: number) => boolean;
  /** 可选：返回该格在未来何时被其他系统（如后续段的崩碎）炸碎；届时受压方块自动隐藏交棒，未碎前正常压斜，默认 Infinity */
  vanishAt?: (gx: number, gy: number, gz: number) => number;
};

export type PressedImpact = {
  /** 冲击时刻（与渲染传入的 sec 同一个钟） */
  sec: number;
  /** 冲击中心（场景坐标，z 通常取地面顶面） */
  at: V3;
  /** 压斜整格方块的影响半径（格） */
  radius: number;
  /** 外圈仅叠原版表面裂纹的扩展半径（格，默认 radius + 1.6） */
  crackRadius?: number;
  /** 冲击强度（1 普通重落、2 高空猛砸），放大倾角与翘起幅度，默认 1.5 */
  strength?: number;
  /** 压斜聚类模式：single 单格独立压斜；slab 对标《设身处地10》11364 帧的 2～5 格连块地壳刚体整片翘起（默认 single） */
  clusterMode?: ClusterMode;
  /** slab 模式下每块连体地壳的格数范围 [min, max]，默认 [2, 5] */
  clusterSizeRange?: readonly [number, number];
  /** 仅在表面叠原版 destroy_stage 像素裂纹、不藏原地形也不翻起方块（用于强者疾跑重脚印等密集轻冲击），默认 false */
  surfaceOnly?: boolean;
  /** 是否保持中心正脚底一格可站立（微沉微倾 + 重裂纹，避免人物悬空或穿脚），默认 true */
  keepCenterStandable?: boolean;
  /** 爆发掀翘并回落卡死的时长（秒），默认 0.14 */
  popSec?: number;
  /** 冲击波向外传递速度（格/秒），默认 42 */
  waveSpeed?: number;
  /** 压斜主倾角范围（度，[外沿, 内圈]），默认 single=[12, 34]、slab=[20, 42] */
  tiltRangeDeg?: readonly [number, number];
  /** 内圈下陷与外沿拱起幅度系数，默认 1 */
  reliefScale?: number;
  /** 压斜方块表面 destroy_stage 裂纹等级范围 [最轻, 最重]（0..9），默认 [5, 9] */
  crackStageRange?: readonly [number, number];
  /** 围绕坑沿缝隙补充的半埋斜插真实材质碎块数，默认 0 */
  wedgeCount?: number;
  /** 可选：该次冲击额外避让的游戏坐标格（如上面压着其他特效落块或紧贴低机位底沿的格，留在原位不翻起） */
  excludeCells?: readonly V3[];
  /** 可选：额外在指定游戏格顶面叠原版挖掘裂纹（例如紧邻落点但由其他静态系统绘制的落块顶面） */
  extraSurfaceCracks?: readonly { game: V3; stage: number }[];
  seed?: number;
};

/** 一块受压变形方块（原地真实方块或坑沿斜插碎块） */
export type PressedBlockPiece = {
  /** 来源游戏格（斜插碎块记录取样格） */
  game: V3;
  /** 是否为半埋斜插碎块（false = 原地整格；true = 冲击瞬间从缝里挤出） */
  isWedge: boolean;
  /** 所属刚体簇编号（单格各自独立编号，连块刚体簇内各格共享同一编号） */
  clusterId: number;
  /** 所属冲击事件开始藏原地形并由本组件接管的时刻（sec < eventSec 时本块隐藏，让原网格画） */
  eventSec: number;
  /** 本块开始爆发掀翘的时刻（含从中心传出的波延迟，>= eventSec） */
  startSec: number;
  /** 若该格在后续更晚的剧情里被崩碎炸飞，在此刻隐藏交棒给崩碎系统（否则 Infinity） */
  vanishSec: number;
  /** 爆发卡死动画时长（秒） */
  popSec: number;
  /** 原位中心（场景坐标） */
  restPos: V3;
  /** 刚体旋转枢轴（单格模式 = restPos；连块模式 = 簇内共享偏内缘铰链，确保翻翘全过程严丝合缝） */
  pivot: V3;
  /** 刚体平移偏移（整簇共享） */
  clusterShift: V3;
  /** 卡死后的目标中心（场景坐标 = pivot + clusterShift + rotate(finalQuat, restPos - pivot)） */
  finalPos: V3;
  /** 爆发瞬间向上的额外过冲高度（格） */
  popLift: number;
  /** 目标旋转四元数（最终歪斜姿态） */
  finalQuat: Quat;
  /** 爆发峰值旋转四元数（略大于最终倾角，回落卡死更有重量感） */
  peakQuat: Quat;
  /** 尺寸（整格为 [1,1,1]，斜插碎块较小） */
  size: V3;
  /** +x −x +y −y +z −z 六面的真实方块图集贴图号 */
  tex: [number, number, number, number, number, number];
  /** 第 d 位 = 1 表示第 d 面乘群系染色 */
  tintMask: number;
  /** 群系染色（sRGB 0..1） */
  tint: [number, number, number];
  /** 最终原版挖掘裂纹等级（0..9，−1 表示无裂纹） */
  crackStage: number;
  /** 裂纹 90° 旋转序号（0..3），避免相邻格纹路机械重复 */
  crackRot: number;
};

/** 未翻起地面或坑底顶面上的原版 destroy_stage 像素裂纹贴片 */
export type SurfaceCrackPatch = {
  game: V3;
  /** 顶面中心（场景坐标，已抬高避开 z-fighting） */
  center: V3;
  startSec: number;
  /** 裂纹展开时长（秒） */
  growSec: number;
  stage: number;
  rot: number;
};

/** 补画的洞壁与坑底静态面（与方块崩碎同格式，[from, farTime) 之间画） */
export type CavityFaces = {
  pos: Float32Array;
  nor: Float32Array;
  uv: Float32Array;
  tex: Float32Array;
  tint: Float32Array;
  ao: Float32Array;
  win: Float32Array;
  index: Uint32Array;
  faceCount: number;
};

export type PressedBlockPlan = {
  world: PressedBlockWorld;
  impacts: readonly PressedImpact[];
  pieces: PressedBlockPiece[];
  surfaceCracks: SurfaceCrackPatch[];
  cavityFaces: CavityFaces;
  /** 全量藏格盒子（向后兼容 pressedHideBoxes） */
  hideBoxes: number[][];
  /** 按冲击时刻递增累积的藏格阶段表（同阶段返回稳定引用，冲击前不提前藏原地形） */
  hideGroups: { sec: number; boxes: number[][] }[];
  /** 最早冲击时刻（无冲击时为 Infinity） */
  firstSec: number;
};

const FAR_TIME = 1e9;
const HIDE_EPS = 0.002;
const SURFACE_CRACK_LIFT = 0.008;

// 场景方向 0..5（+x −x +y −y +z −z）→ 游戏格偏移与场景法线
const SCENE_DIR_GAME: readonly V3[] = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 0, -1],
  [0, 0, 1],
  [0, 1, 0],
  [0, -1, 0],
];
const SCENE_DIR_VEC: readonly V3[] = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
];
const HORIZ_NEIGHBORS: readonly [number, number][] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

const qIdentity: Quat = [0, 0, 0, 1];

const qAxisAngle = (ax: number, ay: number, az: number, angle: number): Quat => {
  const len = Math.hypot(ax, ay, az);
  if (len < 1e-9 || Math.abs(angle) < 1e-9) return qIdentity;
  const half = angle * 0.5;
  const s = Math.sin(half) / len;
  return [ax * s, ay * s, az * s, Math.cos(half)];
};

const qMul = (a: Quat, b: Quat): Quat => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];

const qSlerp = (a: Quat, b0: Quat, t: number): Quat => {
  let b = b0;
  let dot = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
  if (dot < 0) {
    b = [-b[0], -b[1], -b[2], -b[3]];
    dot = -dot;
  }
  if (dot > 0.9995) {
    const x = lerp(a[0], b[0], t);
    const y = lerp(a[1], b[1], t);
    const z = lerp(a[2], b[2], t);
    const w = lerp(a[3], b[3], t);
    const n = Math.hypot(x, y, z, w) || 1;
    return [x / n, y / n, z / n, w / n];
  }
  const theta = Math.acos(clamp(dot, -1, 1));
  const sinT = Math.sin(theta);
  const wA = Math.sin((1 - t) * theta) / sinT;
  const wB = Math.sin(t * theta) / sinT;
  return [a[0] * wA + b[0] * wB, a[1] * wA + b[1] * wB, a[2] * wA + b[2] * wB, a[3] * wA + b[3] * wB];
};

/** 四元数旋转三维向量：q * (v, 0) * q^-1 */
const rotateVec = ([qx, qy, qz, qw]: Quat, [vx, vy, vz]: readonly [number, number, number]): V3 => {
  const tx = 2 * (qy * vz - qz * vy);
  const ty = 2 * (qz * vx - qx * vz);
  const tz = 2 * (qx * vy - qy * vx);
  return [
    vx + qw * tx + (qy * tz - qz * ty),
    vy + qw * ty + (qz * tx - qx * tz),
    vz + qw * tz + (qx * ty - qy * tx),
  ];
};

type BoxObb = {
  cx: number;
  cy: number;
  cz: number;
  ax: V3;
  ay: V3;
  az: V3;
  hx: number;
  hy: number;
  hz: number;
  boundR: number;
};

type SatHit = {
  depth: number;
  nx: number;
  ny: number;
  nz: number;
};

const UNIT_CUBE_BOUND_R = Math.sqrt(3) * 0.5;
const AABB_AX: V3 = [1, 0, 0];
const AABB_AY: V3 = [0, 1, 0];
const AABB_AZ: V3 = [0, 0, 1];

const makeBoxObb = (center: readonly [number, number, number], q: Quat, size: readonly [number, number, number]): BoxObb => {
  const hx = size[0] * 0.5;
  const hy = size[1] * 0.5;
  const hz = size[2] * 0.5;
  return {
    cx: center[0],
    cy: center[1],
    cz: center[2],
    ax: rotateVec(q, AABB_AX),
    ay: rotateVec(q, AABB_AY),
    az: rotateVec(q, AABB_AZ),
    hx,
    hy,
    hz,
    boundR: Math.hypot(hx, hy, hz),
  };
};

const makeAabbObb = (center: readonly [number, number, number]): BoxObb => ({
  cx: center[0],
  cy: center[1],
  cz: center[2],
  ax: AABB_AX,
  ay: AABB_AY,
  az: AABB_AZ,
  hx: 0.5,
  hy: 0.5,
  hz: 0.5,
  boundR: UNIT_CUBE_BOUND_R,
});

const obbMinCornerZ = (obb: BoxObb): number =>
  obb.cz - (Math.abs(obb.ax[2]) * obb.hx + Math.abs(obb.ay[2]) * obb.hy + Math.abs(obb.az[2]) * obb.hz);

const obbHalfZ = (obb: BoxObb): number =>
  Math.abs(obb.ax[2]) * obb.hx + Math.abs(obb.ay[2]) * obb.hy + Math.abs(obb.az[2]) * obb.hz;

/** 3D OBB 15 轴分离轴定理（SAT）穿透检测：返回把 a 从 b 中推离的最小穿透深度与单位法线（b -> a） */
const obbOverlapSat = (a: BoxObb, b: BoxObb): SatHit | null => {
  const dx = a.cx - b.cx;
  const dy = a.cy - b.cy;
  const dz = a.cz - b.cz;
  const maxR = a.boundR + b.boundR;
  if (dx * dx + dy * dy + dz * dz >= maxR * maxR) return null;

  let minDepth = Infinity;
  let bestNx = 0;
  let bestNy = 0;
  let bestNz = 1;

  const testAxis = (lx0: number, ly0: number, lz0: number): boolean => {
    const lenSq = lx0 * lx0 + ly0 * ly0 + lz0 * lz0;
    if (lenSq < 1e-10) return true;
    const inv = 1 / Math.sqrt(lenSq);
    const lx = lx0 * inv;
    const ly = ly0 * inv;
    const lz = lz0 * inv;

    const rA =
      Math.abs(lx * a.ax[0] + ly * a.ax[1] + lz * a.ax[2]) * a.hx +
      Math.abs(lx * a.ay[0] + ly * a.ay[1] + lz * a.ay[2]) * a.hy +
      Math.abs(lx * a.az[0] + ly * a.az[1] + lz * a.az[2]) * a.hz;
    const rB =
      Math.abs(lx * b.ax[0] + ly * b.ax[1] + lz * b.ax[2]) * b.hx +
      Math.abs(lx * b.ay[0] + ly * b.ay[1] + lz * b.ay[2]) * b.hy +
      Math.abs(lx * b.az[0] + ly * b.az[1] + lz * b.az[2]) * b.hz;
    const dist = dx * lx + dy * ly + dz * lz;
    const ov = rA + rB - Math.abs(dist);
    if (ov <= 0) return false;
    if (ov < minDepth) {
      minDepth = ov;
      const sign = dist > 1e-9 ? 1 : dist < -1e-9 ? -1 : lz >= 0 ? 1 : -1;
      bestNx = lx * sign;
      bestNy = ly * sign;
      bestNz = lz * sign;
    }
    return true;
  };

  if (!testAxis(a.ax[0], a.ax[1], a.ax[2])) return null;
  if (!testAxis(a.ay[0], a.ay[1], a.ay[2])) return null;
  if (!testAxis(a.az[0], a.az[1], a.az[2])) return null;
  if (!testAxis(b.ax[0], b.ax[1], b.ax[2])) return null;
  if (!testAxis(b.ay[0], b.ay[1], b.ay[2])) return null;
  if (!testAxis(b.az[0], b.az[1], b.az[2])) return null;

  const aAxes = [a.ax, a.ay, a.az] as const;
  const bAxes = [b.ax, b.ay, b.az] as const;
  for (let i = 0; i < 3; i++) {
    const u = aAxes[i]!;
    for (let j = 0; j < 3; j++) {
      const v = bAxes[j]!;
      const cx = u[1] * v[2] - u[2] * v[1];
      const cy = u[2] * v[0] - u[0] * v[2];
      const cz = u[0] * v[1] - u[1] * v[0];
      if (!testAxis(cx, cy, cz)) return null;
    }
  }

  return Number.isFinite(minDepth) ? { depth: minDepth, nx: bestNx, ny: bestNy, nz: bestNz } : null;
};

const buildTiltQuat = (ux: number, uy: number, mainRad: number, rollRad: number, yawRad: number, scale = 1): Quat => {
  const qTilt = qAxisAngle(uy, -ux, 0, mainRad * scale);
  const qRoll = qAxisAngle(ux, uy, 0, rollRad * scale);
  const qYaw = qAxisAngle(0, 0, 1, yawRad * scale);
  return qMul(qYaw, qMul(qRoll, qTilt));
};

// 确定性整数格散列（返回 [-1, 1]），不依赖遍历顺序
const cellHash = (gx: number, gy: number, gz: number, seed: number) => {
  let h = Math.imul(gx | 0, 0x27d4eb2d) ^ Math.imul(gy | 0, 0x165667b1) ^ Math.imul(gz | 0, 0x9e3779b1) ^ Math.imul(seed | 0, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return (((h ^ (h >>> 15)) >>> 0) / 4294967296) * 2 - 1;
};

const srgbToLin = (v: number) => Math.pow(clamp01(v), 2.2);

/** 判定格子正上方是否是可随地面一并隐藏的薄片（如幽匿脉络、苔藓地毯等），避免方块压斜后薄片浮空 */
const isFlatCoverState = (state: string | null): boolean => {
  if (!state) return false;
  return state.includes('sculk_vein') || state.includes('carpet') || state.includes('snow[layers=1]');
};

type CubeTexInfo = {
  tex: [number, number, number, number, number, number];
  tintMask: number;
};

type CandidateCell = {
  key: string;
  gx: number;
  gy: number;
  gz: number;
  center: V3;
  rx: number;
  ry: number;
  dist: number;
  voxel: number;
  aboveFlat: boolean;
  n1: number;
  n2: number;
  n3: number;
  n4: number;
  rotQ: number;
};

const planCache = new WeakMap<PressedBlockWorld, WeakMap<readonly PressedImpact[], PressedBlockPlan>>();

/** 计算受压倾斜方块与原版挖掘裂纹计划（按 world、impacts 引用缓存） */
export const planPressedBlocks = (world: PressedBlockWorld, impacts: readonly PressedImpact[]): PressedBlockPlan => {
  let byImpacts = planCache.get(world);
  if (!byImpacts) planCache.set(world, (byImpacts = new WeakMap()));
  let cached = byImpacts.get(impacts);
  if (!cached) byImpacts.set(impacts, (cached = buildPressedPlan(world, impacts)));
  return cached;
};

const buildPressedPlan = (world: PressedBlockWorld, impacts: readonly PressedImpact[]): PressedBlockPlan => {
  const { grid, origin, exclude, protect, vanishAt } = world;
  const [ox, oy, oz] = origin;
  const biome = world.biome ?? 'minecraft:deep_dark';
  const { blockProps, faceTable, blockTint } = grid.table;
  const [gx0, gy0, gz0] = grid.min;
  const [gw, gh, gl] = grid.size;

  const isInner = (gx: number, gy: number, gz: number) =>
    gx > gx0 && gy > gy0 && gz > gz0 && gx < gx0 + gw - 1 && gy < gy0 + gh - 1 && gz < gz0 + gl - 1;
  const cellCenter = (gx: number, gy: number, gz: number): V3 => [gx - ox + 0.5, oz - gz - 0.5, gy - oy + 0.5];
  const isFullSolid = (gx: number, gy: number, gz: number) => {
    const v = grid.voxelAt(gx, gy, gz);
    return v > 0 && !!blockProps.full[v];
  };
  const makeHideBox = (gx: number, gy: number, gz: number): number[] => [
    gx - ox + HIDE_EPS,
    oz - gz - 1 + HIDE_EPS,
    gy - oy + HIDE_EPS,
    gx - ox + 1 - HIDE_EPS,
    oz - gz - HIDE_EPS,
    gy - oy + 1 - HIDE_EPS,
  ];

  const cubeTexCache = new Map<number, CubeTexInfo>();
  const cubeTexOf = (voxel: number): CubeTexInfo => {
    let info = cubeTexCache.get(voxel);
    if (info) return info;
    const faces = faceTable[voxel]!;
    const byDir = [-1, -1, -1, -1, -1, -1];
    let tintMask = 0;
    let any = 0;
    let side = -1;
    for (let f = 0; f < faces.length; f += faceStride) {
      const dir = faces[f]!;
      const texId = faces[f + 2]!;
      if (any === 0 && texId > 0) any = texId;
      if (dir < 4 && side < 0) side = texId;
      if (dir < 6 && byDir[dir]! < 0) {
        byDir[dir] = texId;
        if (faces[f + 4]) tintMask |= 1 << dir;
      }
    }
    const fallback = side >= 0 ? side : any;
    const tex = byDir.map((t, d) =>
      t >= 0 ? t : d >= 4 ? (byDir[d ^ 1]! >= 0 ? byDir[d ^ 1]! : fallback) : fallback,
    ) as [number, number, number, number, number, number];
    info = { tex, tintMask };
    cubeTexCache.set(voxel, info);
    return info;
  };

  const tintOf = (voxel: number, gx: number, gz: number): [number, number, number] => {
    const c = blockProps.tint[voxel] ? blockTint(voxel, biome, gx, gz) : 0xffffff;
    return [((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255];
  };

  const pieces: PressedBlockPiece[] = [];
  const surfaceCracks: SurfaceCrackPatch[] = [];
  const pressedCells = new Map<string, { gx: number; gy: number; gz: number; sec: number; vanishSec: number }>();
  const hideEvents: { sec: number; box: number[] }[] = [];
  const hiddenBoxKeys = new Set<string>();
  const crackedTopKeys = new Set<string>();

  const cellKey = (gx: number, gy: number, gz: number) => `${gx},${gy},${gz}`;
  const registerHideCell = (gx: number, gy: number, gz: number, sec: number) => {
    const k = cellKey(gx, gy, gz);
    if (hiddenBoxKeys.has(k)) return;
    hiddenBoxKeys.add(k);
    hideEvents.push({ sec, box: makeHideBox(gx, gy, gz) });
  };

  let nextClusterId = 1;
  let firstSec = Infinity;
  // 记录已求解并落定的前序板块（按 vanishSec 过滤活跃项），供后续递进扩震避让，防止跨波次穿模
  const priorClusters: {
    cid: number;
    members: { obb: BoxObb; vanishSec: number }[];
    boundCx: number;
    boundCy: number;
    boundCz: number;
    boundR: number;
  }[] = [];

  // 按时间排序处理冲击，确保早发事件的格先被占住、后续更大冲击自然向外扩圈
  const ordered = impacts.map((ev, origIdx) => ({ ev, origIdx })).sort((a, b) => a.ev.sec - b.ev.sec || a.origIdx - b.origIdx);

  for (const { ev, origIdx } of ordered) {
    if (ev.sec < firstSec) firstSec = ev.sec;
    const seed = ev.seed ?? 4109 + origIdx * 131;
    const [cx, cy, cz] = ev.at;
    const baseGy = Math.floor(cz + oy) - 1;
    const strength = ev.strength ?? 1.5;
    const radius = Math.max(0.5, ev.radius);
    const crackRadius = ev.crackRadius ?? radius + 1.6;
    const clusterMode: ClusterMode = ev.clusterMode ?? 'single';
    const [minSlabSz, maxSlabSz] = ev.clusterSizeRange ?? [2, 5];
    const popSec = ev.popSec ?? 0.14;
    const waveSpeed = ev.waveSpeed ?? 42;
    const [tiltMinDeg, tiltMaxDeg] = ev.tiltRangeDeg ?? (clusterMode === 'slab' ? [20, 42] : [12, 34]);
    const relief = (ev.reliefScale ?? 1) * clamp(0.7 + 0.2 * strength, 0.7, 1.5);
    const [crackLo, crackHi] = ev.crackStageRange ?? [5, 9];
    const keepCenter = ev.keepCenterStandable ?? true;
    const surfaceOnly = ev.surfaceOnly ?? false;
    const outerReach = Math.ceil(Math.max(radius, crackRadius) + 1);

    const centerGx = Math.floor(cx + ox);
    const centerGz = Math.floor(oz - cy);
    const evExcluded = ev.excludeCells?.length ? new Set(ev.excludeCells.map(([x, y, z]) => cellKey(x, y, z))) : null;
    const isProtected = (gx: number, gy: number, gz: number) => Boolean(protect?.(gx, gy, gz));
    const isExcluded = (gx: number, gy: number, gz: number) =>
      Boolean(isProtected(gx, gy, gz) || exclude?.(gx, gy, gz, ev.sec) || evExcluded?.has(cellKey(gx, gy, gz)));

    const sampledForWedges: { gx: number; gy: number; gz: number; voxel: number }[] = [];
    const ringCandidates: CandidateCell[] = [];
    let centerCandidate: CandidateCell | null = null;

    for (let gz = centerGz - outerReach; gz <= centerGz + outerReach; gz++) {
      for (let gx = centerGx - outerReach; gx <= centerGx + outerReach; gx++) {
        if (!isInner(gx, baseGy, gz)) continue;
        const center = cellCenter(gx, baseGy, gz);
        const rx = center[0] - cx;
        const ry = center[1] - cy;
        const dist = Math.hypot(rx, ry);
        if (dist > crackRadius + 0.5) continue;

        const aboveState = grid.stateAt(gx, baseGy + 1, gz);
        const aboveFlat = isFlatCoverState(aboveState);
        const aboveOpen = aboveState === null || aboveFlat;
        const isHardProtected = isProtected(gx, baseGy, gz) || isProtected(gx, baseGy + 1, gz);
        const isWorldRemoved = !isHardProtected && Boolean(exclude?.(gx, baseGy, gz, ev.sec));
        const isManualKeepFlat = Boolean(evExcluded?.has(cellKey(gx, baseGy, gz)));
        const baseFull = isFullSolid(gx, baseGy, gz);

        // 表面纯裂纹模式（如强者疾跑重脚印）：不藏原地形、不翻起方块，只在完好暴露地面印原版像素裂纹
        if (surfaceOnly) {
          const key = cellKey(gx, baseGy, gz);
          if (dist <= crackRadius && aboveOpen && baseFull && !isWorldRemoved && !isHardProtected && !pressedCells.has(key) && !crackedTopKeys.has(key)) {
            crackedTopKeys.add(key);
            const n2 = cellHash(gx, baseGy, gz, seed + 2);
            const n4 = cellHash(gx, baseGy, gz, seed + 4);
            const rotQ = Math.abs(Math.floor((n4 + 1) * 8)) & 3;
            const v = clamp01(dist / Math.max(0.5, crackRadius));
            const stage = clamp(Math.round(lerp(crackHi, crackLo, v) + n2 * 0.8), 0, 9);
            surfaceCracks.push({
              game: [gx, baseGy, gz],
              center: [center[0], center[1], baseGy - oy + 1 + SURFACE_CRACK_LIFT],
              startSec: ev.sec + dist / waveSpeed,
              growSec: 0.05,
              stage,
              rot: rotQ,
            });
          }
          continue;
        }

        // 情况 D：表层已被世界层崩碎/震地挖空，给暴露的坑底补重度原版像素裂纹
        if (dist <= radius + 0.3 && (isWorldRemoved || !baseFull) && !isHardProtected) {
          const pitGy = baseGy - 1;
          const pitKey = cellKey(gx, pitGy, gz);
          if (isInner(gx, pitGy, gz) && isFullSolid(gx, pitGy, gz) && !isExcluded(gx, pitGy, gz) && !crackedTopKeys.has(pitKey)) {
            crackedTopKeys.add(pitKey);
            const hRot = Math.abs(Math.floor(cellHash(gx, pitGy, gz, seed + 17) * 16)) & 3;
            const pitStage = clamp(Math.round(lerp(crackHi, Math.max(4, crackLo), clamp01(dist / Math.max(1, radius)))), 4, 9);
            surfaceCracks.push({
              game: [gx, pitGy, gz],
              center: [center[0], center[1], pitGy - oy + 1 + SURFACE_CRACK_LIFT],
              startSec: ev.sec + dist / waveSpeed,
              growSec: 0.06,
              stage: pitStage,
              rot: hRot,
            });
          }
          continue;
        }

        if (!aboveOpen || !baseFull || isManualKeepFlat || isHardProtected) continue;

        const key = cellKey(gx, baseGy, gz);
        const n1 = cellHash(gx, baseGy, gz, seed + 1);
        const n2 = cellHash(gx, baseGy, gz, seed + 2);
        const n3 = cellHash(gx, baseGy, gz, seed + 3);
        const n4 = cellHash(gx, baseGy, gz, seed + 4);
        const rotQ = Math.abs(Math.floor((n4 + 1) * 8)) & 3;
        const voxel = grid.voxelAt(gx, baseGy, gz);
        const edgeJitter = radius + 0.35 * n1;

        if (dist <= edgeJitter && !pressedCells.has(key)) {
          const cand: CandidateCell = { key, gx, gy: baseGy, gz, center, rx, ry, dist, voxel, aboveFlat, n1, n2, n3, n4, rotQ };
          sampledForWedges.push({ gx, gy: baseGy, gz, voxel });
          if (keepCenter && dist < 0.55 && !centerCandidate) centerCandidate = cand;
          else ringCandidates.push(cand);
        } else if (dist <= crackRadius && !pressedCells.has(key) && !crackedTopKeys.has(key)) {
          // 情况 C：外圈完好地面顶面叠加原版 destroy_stage 渐变裂纹
          crackedTopKeys.add(key);
          const v = clamp01((dist - radius) / Math.max(0.5, crackRadius - radius));
          const stage = clamp(Math.round(lerp(Math.max(3, crackLo - 1), 1, v) + n2 * 0.8), 0, 7);
          surfaceCracks.push({
            game: [gx, baseGy, gz],
            center: [center[0], center[1], baseGy - oy + 1 + SURFACE_CRACK_LIFT],
            startSec: ev.sec + dist / waveSpeed,
            growSec: 0.08,
            stage,
            rot: rotQ,
          });
        }
      }
    }

    // 先把本次冲击选中的所有受压格（中心可站立格 + 环带格）登记进 pressedCells 与藏格表，
    // 确保下方收集完好静态邻格时能准确区分「完好平地静态块」与「本次一并翻起的受压块」
    const registerCandidateCell = (c: CandidateCell): number => {
      const vSec = vanishAt ? vanishAt(c.gx, c.gy, c.gz) : FAR_TIME;
      const vanishSec = Number.isFinite(vSec) ? vSec : FAR_TIME;
      pressedCells.set(c.key, { gx: c.gx, gy: c.gy, gz: c.gz, sec: ev.sec, vanishSec });
      registerHideCell(c.gx, c.gy, c.gz, ev.sec);
      if (c.aboveFlat) registerHideCell(c.gx, c.gy + 1, c.gz, ev.sec);
      return vanishSec;
    };

    const vanishByKey = new Map<string, number>();
    if (centerCandidate) vanishByKey.set(centerCandidate.key, registerCandidateCell(centerCandidate));
    for (const c of ringCandidates) vanishByKey.set(c.key, registerCandidateCell(c));

    type StaticObstacle = {
      obb: BoxObb;
      isUpper: boolean;
    };

    // 为一个簇预采集周边所有完好实心静态格 AABB（同层 baseGy、上层墙体/感测体 baseGy+1 与下层垫层/台阶 baseGy-1）
    const collectStaticObstacles = (
      members: readonly CandidateCell[],
    ): {
      boxes: StaticObstacle[];
      hasFloorBelow: boolean;
      hasHorizStatic: boolean;
      hasUpperStatic: boolean;
      pinchedX: boolean;
      pinchedY: boolean;
      staticDirX: number;
      staticDirY: number;
    } => {
      const seen = new Set<string>();
      const boxes: StaticObstacle[] = [];
      let hasFloorBelow = false;
      let hasHorizStatic = false;
      let hasUpperStatic = false;
      let touchPosX = false;
      let touchNegX = false;
      let touchPosY = false;
      let touchNegY = false;
      let staticDirX = 0;
      let staticDirY = 0;

      for (const m of members) {
        if (
          isFullSolid(m.gx, m.gy - 1, m.gz) &&
          !exclude?.(m.gx, m.gy - 1, m.gz, ev.sec) &&
          !pressedCells.has(cellKey(m.gx, m.gy - 1, m.gz))
        ) {
          hasFloorBelow = true;
        }
        for (let dy = -1; dy <= 1; dy++) {
          const ny = m.gy + dy;
          for (let dz = -2; dz <= 2; dz++) {
            for (let dx = -2; dx <= 2; dx++) {
              if (Math.abs(dx) + Math.abs(dz) > 3) continue;
              const nx = m.gx + dx;
              const nz = m.gz + dz;
              if (dy > 0) {
                const vUp = grid.voxelAt(nx, ny, nz);
                if (!vUp || isFlatCoverState(grid.stateAt(nx, ny, nz))) continue;
              } else if (!isFullSolid(nx, ny, nz)) {
                continue;
              }
              if (exclude?.(nx, ny, nz, ev.sec)) continue;
              const nk = cellKey(nx, ny, nz);
              const pc = pressedCells.get(nk);
              if (pc && pc.vanishSec > ev.sec) continue;
              if (dy >= 0 && Math.abs(dx) <= 1 && Math.abs(dz) <= 1 && (dx !== 0 || dz !== 0)) {
                hasHorizStatic = true;
                if (dy > 0) hasUpperStatic = true;
                // 检测体素网格 X/Y 双向夹钳（两侧均为完好静砖时，沿自由轴掀翘可零穿模且无需拔高起飞）
                if (Math.abs(dx) + Math.abs(dz) === 1) {
                  if (dx === 1) touchPosX = true;
                  else if (dx === -1) touchNegX = true;
                  else if (dz === -1) touchPosY = true;
                  else if (dz === 1) touchNegY = true;
                }
                const sc = cellCenter(nx, ny, nz);
                const vx = sc[0] - m.center[0];
                const vy = sc[1] - m.center[1];
                const vl = Math.hypot(vx, vy);
                if (vl > 1e-4) {
                  const w = (Math.abs(dx) + Math.abs(dz) === 1 ? 1.0 : 0.45) * (dy > 0 ? 1.6 : 1.0);
                  staticDirX += (vx / vl) * w;
                  staticDirY += (vy / vl) * w;
                }
              }
              if (seen.has(nk)) continue;
              seen.add(nk);
              boxes.push({ obb: makeAabbObb(cellCenter(nx, ny, nz)), isUpper: dy > 0 });
            }
          }
        }
      }
      return {
        boxes,
        hasFloorBelow,
        hasHorizStatic,
        hasUpperStatic,
        pinchedX: touchPosX && touchNegX,
        pinchedY: touchPosY && touchNegY,
        staticDirX,
        staticDirY,
      };
    };

    type SolveCluster = {
      cid: number;
      pinned: boolean;
      members: CandidateCell[];
      pivot: V3;
      centX: number;
      centY: number;
      centZ: number;
      ux: number;
      uy: number;
      cDist: number;
      uCluster: number;
      mainRad: number;
      rollRad: number;
      yawRad: number;
      minMainRad: number;
      maxLift: number;
      hasUpperStatic: boolean;
      quat: Quat;
      shift: V3;
      startSec: number;
      popLift: number;
      staticBoxes: StaticObstacle[];
      memberObbs: BoxObb[];
      boundCx: number;
      boundCy: number;
      boundCz: number;
      boundR: number;
      centerFixed?: boolean;
    };

    const rebuildClusterObbs = (cl: SolveCluster) => {
      if (!cl.centerFixed) {
        cl.quat = buildTiltQuat(cl.ux, cl.uy, cl.mainRad, cl.rollRad, cl.yawRad, 1);
      }
      let sx = 0;
      let sy = 0;
      let sz = 0;
      const n = cl.members.length;
      for (let i = 0; i < n; i++) {
        const m = cl.members[i]!;
        const rotRel = rotateVec(cl.quat, [
          m.center[0] - cl.pivot[0],
          m.center[1] - cl.pivot[1],
          m.center[2] - cl.pivot[2],
        ]);
        const px = cl.pivot[0] + cl.shift[0] + rotRel[0];
        const py = cl.pivot[1] + cl.shift[1] + rotRel[1];
        const pz = cl.pivot[2] + cl.shift[2] + rotRel[2];
        cl.memberObbs[i] = makeBoxObb([px, py, pz], cl.quat, [1, 1, 1]);
        sx += px;
        sy += py;
        sz += pz;
      }
      const invN = 1 / Math.max(1, n);
      cl.boundCx = sx * invN;
      cl.boundCy = sy * invN;
      cl.boundCz = sz * invN;
      let maxD = 0;
      for (let i = 0; i < n; i++) {
        const o = cl.memberObbs[i]!;
        const d = Math.hypot(o.cx - cl.boundCx, o.cy - cl.boundCy, o.cz - cl.boundCz) + o.boundR;
        if (d > maxD) maxD = d;
      }
      cl.boundR = maxD;
    };

    const eventClusters: SolveCluster[] = [];

    // 1) 正脚底可站立中心格（固定微倾 3.5°、极小抬升保证与下方块/相邻静块 3D OBB 侵入 <= 0.03，人物脚底严实不悬空）
    if (centerCandidate) {
      const c = centerCandidate;
      const cid = nextClusterId++;
      const ang = rad(3.5);
      const centerQuat = qAxisAngle(0.72, -0.69, 0, ang);
      const centerShift: V3 = [0, 0, 0.015];
      const cl: SolveCluster = {
        cid,
        pinned: true,
        centerFixed: true,
        members: [c],
        pivot: c.center,
        centX: c.center[0],
        centY: c.center[1],
        centZ: c.center[2],
        ux: 1,
        uy: 0,
        cDist: c.dist,
        uCluster: 0,
        mainRad: ang,
        rollRad: 0,
        yawRad: 0,
        minMainRad: ang,
        maxLift: 0.02,
        hasUpperStatic: false,
        quat: centerQuat,
        shift: centerShift,
        startSec: ev.sec + c.dist / waveSpeed,
        popLift: 0.015,
        staticBoxes: [],
        memberObbs: [],
        boundCx: c.center[0],
        boundCy: c.center[1],
        boundCz: c.center[2],
        boundR: UNIT_CUBE_BOUND_R,
      };
      rebuildClusterObbs(cl);
      eventClusters.push(cl);
    }

    // 2) 环带候选格聚类（slab 模式聚成 2～5 格刚体大板块；single 模式每格成独立单块簇，均走同一套 3D OBB 防穿模求解）
    const groupedRing: CandidateCell[][] = [];
    if (clusterMode === 'slab' && ringCandidates.length > 0) {
      const byCoord = new Map<string, CandidateCell>();
      for (const c of ringCandidates) byCoord.set(`${c.gx},${c.gz}`, c);
      const assigned = new Set<string>();
      const rawClusters: CandidateCell[][] = [];
      const orderedSeeds = [...ringCandidates].sort((a, b) => a.dist - b.dist || a.n1 - b.n1);

      const fitsSlabBounds = (cells: readonly CandidateCell[], extra: CandidateCell): boolean => {
        let minGx = extra.gx;
        let maxGx = extra.gx;
        let minGz = extra.gz;
        let maxGz = extra.gz;
        for (const m of cells) {
          if (m.gx < minGx) minGx = m.gx;
          if (m.gx > maxGx) maxGx = m.gx;
          if (m.gz < minGz) minGz = m.gz;
          if (m.gz > maxGz) maxGz = m.gz;
        }
        const spanX = maxGx - minGx + 1;
        const spanZ = maxGz - minGz + 1;
        return spanX <= 3 && spanZ <= 3 && !(spanX === 3 && spanZ === 3);
      };

      for (const seedCell of orderedSeeds) {
        if (assigned.has(seedCell.key)) continue;
        const seedInvD = seedCell.dist > 1e-4 ? 1 / seedCell.dist : 1;
        const seedUx = seedCell.rx * seedInvD;
        const seedUy = seedCell.ry * seedInvD;
        const uSeed = clamp01((seedCell.dist - 0.65) / Math.max(0.5, radius - 0.65));

        // 约 90% 聚成 2～5 格刚体大板块（2×2 / L 形 / 3×2），约 10% 留单格过渡破片
        const wantSlab = seedCell.n3 > -0.82;
        const rawTarget = wantSlab ? Math.round(lerp(maxSlabSz, minSlabSz, uSeed * 0.65) + seedCell.n2 * 0.8) : 1;
        const targetSize = wantSlab ? clamp(rawTarget, Math.max(2, minSlabSz), Math.max(2, maxSlabSz)) : 1;

        const cluster: CandidateCell[] = [seedCell];
        assigned.add(seedCell.key);

        while (cluster.length < targetSize) {
          let sumX = 0;
          let sumZ = 0;
          for (const m of cluster) {
            sumX += m.gx;
            sumZ += m.gz;
          }
          const avgX = sumX / cluster.length;
          const avgZ = sumZ / cluster.length;

          let bestNbr: CandidateCell | null = null;
          let bestScore = -Infinity;
          for (const m of cluster) {
            for (const [dx, dz] of HORIZ_NEIGHBORS) {
              const cand = byCoord.get(`${m.gx + dx},${m.gz + dz}`);
              if (!cand || assigned.has(cand.key)) continue;
              const invD = cand.dist > 1e-4 ? 1 / cand.dist : 1;
              const dotDir = (cand.rx * invD) * seedUx + (cand.ry * invD) * seedUy;
              if (dotDir < 0.2) continue;
              if (!fitsSlabBounds(cluster, cand)) continue;
              const distToCentroid = Math.hypot(cand.gx - avgX, cand.gz - avgZ);
              const score = dotDir * 1.4 - distToCentroid * 0.8 + cand.n4 * 0.35;
              if (score > bestScore) {
                bestScore = score;
                bestNbr = cand;
              }
            }
          }
          if (!bestNbr) break;
          cluster.push(bestNbr);
          assigned.add(bestNbr.key);
        }
        rawClusters.push(cluster);
      }

      // 孤格吸收：相邻孤格或紧邻未满板块的同扇区孤格并成连块，减少碎散单格
      const cellToCluster = new Map<string, CandidateCell[]>();
      for (const cl of rawClusters) for (const m of cl) cellToCluster.set(`${m.gx},${m.gz}`, cl);
      for (const cl of rawClusters) {
        if (cl.length === 1 && cl[0]!.n3 > -0.82) {
          const lone = cl[0]!;
          const lInv = lone.dist > 1e-4 ? 1 / lone.dist : 1;
          const lUx = lone.rx * lInv;
          const lUy = lone.ry * lInv;
          let host: CandidateCell[] | null = null;
          for (const [dx, dz] of HORIZ_NEIGHBORS) {
            const target = cellToCluster.get(`${lone.gx + dx},${lone.gz + dz}`);
            if (!target || target === cl || target.length >= maxSlabSz) continue;
            const s0 = target[0]!;
            const sInv = s0.dist > 1e-4 ? 1 / s0.dist : 1;
            const dot = lUx * (s0.rx * sInv) + lUy * (s0.ry * sInv);
            if (dot >= 0.2 && fitsSlabBounds(target, lone)) {
              host = target;
              break;
            }
          }
          if (host) {
            host.push(lone);
            cellToCluster.set(`${lone.gx},${lone.gz}`, host);
            continue;
          }
        }
        groupedRing.push(cl);
      }
    } else {
      for (const c of ringCandidates) groupedRing.push([c]);
    }

    // 3) 物理初始化每个板块的偏内缘枢轴、收敛侧滚/偏航角、抬升高度（贴静墙时绝不盲目外推或负下沉）
    const floorTopZ = baseGy - oy;
    for (const cluster of groupedRing) {
      const seedCell = cluster[0]!;
      const cid = nextClusterId++;
      let meanX = 0;
      let meanY = 0;
      let meanZ = 0;
      for (const m of cluster) {
        meanX += m.center[0];
        meanY += m.center[1];
        meanZ += m.center[2];
      }
      const invM = 1 / cluster.length;
      const centX = meanX * invM;
      const centY = meanY * invM;
      const centZ = meanZ * invM;
      const cRx = centX - cx;
      const cRy = centY - cy;
      const cDist = Math.hypot(cRx, cRy);
      const invCd = cDist > 1e-4 ? 1 / cDist : 1;
      let ux = cRx * invCd;
      let uy = cRy * invCd;
      const uCluster = clamp01((cDist - 0.65) / Math.max(0.5, radius - 0.65));

      const obs = collectStaticObstacles(cluster);
      // 体素单向夹钳优化：若板块在 X（或 Y）两侧均被完好静态块紧夹，则把掀翘主轴对齐到自由轴、清零侧滚与偏航，
      // 让板块像活板门一样干净大角度翻起而绝不向夹钳两侧膨胀穿模，也无需被迫大幅上抬挡镜头
      const viceSnapped = obs.pinchedX !== obs.pinchedY;
      if (obs.pinchedX && !obs.pinchedY) {
        ux = 0;
        uy = uy >= 0 ? 1 : -1;
      } else if (obs.pinchedY && !obs.pinchedX) {
        uy = 0;
        ux = ux >= 0 ? 1 : -1;
      }

      let minProj = Infinity;
      let maxProj = -Infinity;
      for (const m of cluster) {
        const proj = (m.center[0] - centX) * ux + (m.center[1] - centY) * uy;
        if (proj < minProj) minProj = proj;
        if (proj > maxProj) maxProj = proj;
      }
      const radialSpan = Math.max(0, maxProj - minProj);
      // 枢轴放在偏内缘（0.65 * minProj）：让 2～3 格深板块旋转时外底角自然向内收拢、极大减少对外圈静砖的探出
      const pivot: V3 =
        cluster.length > 1
          ? [centX + ux * minProj * 0.65, centY + uy * minProj * 0.65, centZ]
          : [centX, centY, centZ];

      const isSlab = clusterMode === 'slab';
      const cn1 = isSlab ? cellHash(seedCell.gx, seedCell.gy, seedCell.gz, seed + 51) : seedCell.n1;
      const cn2 = isSlab ? cellHash(seedCell.gx, seedCell.gy, seedCell.gz, seed + 52) : seedCell.n2;
      const cn3 = isSlab ? cellHash(seedCell.gx, seedCell.gy, seedCell.gz, seed + 53) : seedCell.n3;
      const cn4 = isSlab ? cellHash(seedCell.gx, seedCell.gy, seedCell.gz, seed + 54) : seedCell.n4;

      const tiltScale = clamp((isSlab ? 0.78 : 0.75) + 0.16 * strength, 0.75, 1.25);
      // 径向越深的大板块倾角越沉稳（2 格 <= 31°、3 格 <= 23°），紧贴上层墙体/感测体或单向夹钳连块时同步克制，保持沉重块体质感不挡镜头
      const spanCapDeg = radialSpan > 1.35 ? 23 : radialSpan > 0.55 ? 31 : 36;
      const viceCapDeg = viceSnapped && cluster.length > 1 ? Math.min(spanCapDeg, 23) : spanCapDeg;
      const upperCapDeg = obs.hasUpperStatic ? Math.min(viceCapDeg, 23) : viceCapDeg;
      const mainDeg = clamp(
        lerp(tiltMaxDeg, tiltMinDeg, uCluster) * tiltScale + cn2 * (isSlab ? 6.0 : 5.0),
        isSlab ? 12 : 9,
        upperCapDeg,
      );
      const mainRad = rad(mainDeg);
      // 紧贴完好静态邻格时收敛 roll/yaw 扭角，单向夹钳板块清零侧滚/偏航保零侧向膨胀
      const rollMax = viceSnapped ? 0 : obs.hasHorizStatic ? lerp(3.0, 1.4, uCluster) : lerp(6.5, 3.2, uCluster);
      const yawMax = viceSnapped ? 0 : obs.hasHorizStatic ? lerp(2.0, 0.9, uCluster) : lerp(4.0, 1.8, uCluster);
      const rollRad = rad(cn3 * rollMax);
      const yawRad = rad(cn4 * yawMax);

      const initQuat = buildTiltQuat(ux, uy, mainRad, rollRad, yawRad, 1);
      // 计算初始旋转下所有块最低角点高度与最高格心旋转抬升量，兼顾坑底净空与总高控顶
      let minCornerZ = Infinity;
      let maxRotRise = 0;
      for (const m of cluster) {
        const rotRel = rotateVec(initQuat, [m.center[0] - pivot[0], m.center[1] - pivot[1], m.center[2] - pivot[2]]);
        const rz = pivot[2] + rotRel[2];
        if (rz - m.center[2] > maxRotRise) maxRotRise = rz - m.center[2];
        const testObb = makeBoxObb([pivot[0] + rotRel[0], pivot[1] + rotRel[1], rz], initQuat, [1, 1, 1]);
        const zLo = obbMinCornerZ(testObb);
        if (zLo < minCornerZ) minCornerZ = zLo;
      }
      const floorClearLift = obs.hasFloorBelow ? Math.max(0, floorTopZ - 0.015 - minCornerZ) : 0;
      // 控制「旋转抬升 + 整体平移抬升」总高：
      // 1 格块受夹可干净跃上平地沿（<=1.12），2～3 格大板块按旋转抬升量自动压缩平移上限，总格心高度始终受控不堆成 2m 高塔
      const clusterMaxLift = obs.hasUpperStatic
        ? Math.max(0.24, 0.62 - maxRotRise)
        : Math.max(0.52, 1.15 - maxRotRise * 0.52);

      // 对照 11364 帧：整体抬离平地形成高低错落阶梯巨浪；仅在下方与四周均无静块时才允许轻度下沉
      const allowPitSink = !obs.hasFloorBelow && !obs.hasHorizStatic && uCluster < 0.65 && cn1 < -0.42;
      const steppedHeave = allowPitSink
        ? (-0.06 - 0.08 * (1 - uCluster) * (0.5 + 0.5 * Math.abs(cn2))) * relief
        : (0.04 + (isSlab ? 0.16 : 0.12) * (1 - uCluster) * (0.35 + 0.65 * (cn1 * 0.5 + 0.5))) * relief;
      const initDz = Math.min(clusterMaxLift, Math.max(floorClearLift, steppedHeave));

      // 水平位移：贴近完好静态邻格时朝空洞/冲击中心侧微回拉，绝不往静墙盲目外推
      const sLen = Math.hypot(obs.staticDirX, obs.staticDirY);
      let initDx = 0;
      let initDy = 0;
      if (sLen > 1e-4) {
        const pull = (obs.hasUpperStatic ? 0.14 : 0.08) + 0.04 * (1 - uCluster);
        initDx = -(obs.staticDirX / sLen) * pull;
        initDy = -(obs.staticDirY / sLen) * pull;
      } else {
        const drift = (0.02 + 0.03 * (1 - uCluster)) * (0.7 + 0.3 * cn2);
        initDx = ux * drift;
        initDy = uy * drift;
      }

      const cl: SolveCluster = {
        cid,
        pinned: false,
        members: cluster,
        pivot,
        centX,
        centY,
        centZ,
        ux,
        uy,
        cDist,
        uCluster,
        mainRad,
        rollRad,
        yawRad,
        minMainRad: obs.hasUpperStatic ? rad(4.0) : rad(6.5),
        maxLift: clusterMaxLift,
        hasUpperStatic: obs.hasUpperStatic,
        quat: initQuat,
        shift: [initDx, initDy, initDz],
        startSec: ev.sec + cDist / waveSpeed,
        popLift: (isSlab ? 0.045 + 0.055 * (1 - uCluster) : 0.035 + 0.045 * (1 - uCluster)) * relief,
        staticBoxes: obs.boxes,
        memberObbs: [],
        boundCx: centX,
        boundCy: centY,
        boundCz: centZ,
        boundR: 1,
      };
      rebuildClusterObbs(cl);
      eventClusters.push(cl);
    }

    // 4) 3D OBB SAT（15 轴分离轴定理）确定性防穿模迭代求解（静态完好邻格 <= 0.035、跨簇相邻板块 <= 0.045）
    const activePrior = priorClusters
      .map((pc) => {
        const live = pc.members.filter((m) => m.vanishSec > ev.sec);
        if (live.length === 0) return null;
        return { cid: pc.cid, obbs: live.map((m) => m.obb), boundCx: pc.boundCx, boundCy: pc.boundCy, boundCz: pc.boundCz, boundR: pc.boundR };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    const STATIC_LIMIT = 0.026;
    const INTER_LIMIT = 0.032;
    const MAX_HORIZ_SHIFT = 0.42;
    const MAX_OUTWARD_SHIFT = 0.16;

    const applyBoundedShift = (cl: SolveCluster, dx: number, dy: number, dz: number) => {
      let sx = cl.shift[0] + dx;
      let sy = cl.shift[1] + dy;
      let sz = cl.shift[2] + dz;
      // 严禁被挤向冲击圈外超过 MAX_OUTWARD_SHIFT（守住边城 10m 竖井红线与窄廊镜头前缘），多余分量转向上抬
      const outProj = sx * cl.ux + sy * cl.uy;
      if (outProj > MAX_OUTWARD_SHIFT) {
        const excess = outProj - MAX_OUTWARD_SHIFT;
        sx -= excess * cl.ux;
        sy -= excess * cl.uy;
        sz += excess * 0.55;
      }
      const hLen = Math.hypot(sx, sy);
      if (hLen > MAX_HORIZ_SHIFT) {
        const excess = hLen - MAX_HORIZ_SHIFT;
        const scale = MAX_HORIZ_SHIFT / hLen;
        sx *= scale;
        sy *= scale;
        sz += excess * 0.5;
      }
      cl.shift[0] = sx;
      cl.shift[1] = sy;
      cl.shift[2] = clamp(sz, -0.18, cl.maxLift);
    };

    const resolveStaticOne = (cl: SolveCluster, iter: number): number => {
      if (cl.pinned || cl.staticBoxes.length === 0) return 0;
      let worst = 0;
      let floorPush = 0;
      let bestHorizDepth = 0;
      let bestHx = 0;
      let bestHy = 0;
      let bestHz = 0;
      let bestIsUpper = false;
      let firstHx = 0;
      let firstHy = 0;
      let hasFirstH = false;
      let pinched = false;

      for (let i = 0; i < cl.memberObbs.length; i++) {
        const mObb = cl.memberObbs[i]!;
        for (let j = 0; j < cl.staticBoxes.length; j++) {
          const st = cl.staticBoxes[j]!;
          const hit = obbOverlapSat(mObb, st.obb);
          if (!hit || hit.depth <= 0.008) continue;
          if (hit.depth > worst) worst = hit.depth;
          if (hit.nz > 0.55 && !st.isUpper) {
            if (hit.depth > floorPush) floorPush = hit.depth;
          } else {
            const hNormLen = Math.hypot(hit.nx, hit.ny);
            if (hNormLen > 0.25) {
              const nhx = hit.nx / hNormLen;
              const nhy = hit.ny / hNormLen;
              if (!hasFirstH) {
                firstHx = nhx;
                firstHy = nhy;
                hasFirstH = true;
              } else if (nhx * firstHx + nhy * firstHy < -0.25) {
                pinched = true;
              }
            }
            if (hit.depth > bestHorizDepth) {
              bestHorizDepth = hit.depth;
              bestHx = hit.nx;
              bestHy = hit.ny;
              bestHz = hit.nz;
              bestIsUpper = st.isUpper;
            }
          }
        }
      }

      if (worst > 0.012) {
        let px = 0;
        let py = 0;
        let pz = 0;
        if (floorPush > 0.01) pz += (floorPush - 0.006) * 0.92;
        if (bestHorizDepth > 0.012) {
          const step = bestHorizDepth - 0.006;
          const outProj = cl.shift[0] * cl.ux + cl.shift[1] * cl.uy;
          const hBlocked =
            Math.hypot(cl.shift[0], cl.shift[1]) >= MAX_HORIZ_SHIFT - 0.03 ||
            (outProj >= MAX_OUTWARD_SHIFT - 0.03 && bestHx * cl.ux + bestHy * cl.uy > 0.2);
          const canLiftMore = !bestIsUpper && cl.shift[2] < cl.maxLift - 0.04;
          if (bestIsUpper || !canLiftMore) {
            // 碰到上层墙体/感测体（dy=+1）或已达抬升上限：全力水平推离
            px += bestHx * step * 0.92;
            py += bestHy * step * 0.92;
          } else if (pinched || (hBlocked && iter >= 8) || iter >= 12) {
            // 前 12 轮优先水平退向空洞/坑内保持低矮沉稳，仅在真正夹死或退不动时再干净抬离平地顶面
            pz += step * 0.85;
            px += bestHx * step * 0.32;
            py += bestHy * step * 0.32;
          } else {
            px += bestHx * step * 0.9;
            py += bestHy * step * 0.9;
            pz += Math.max(0, bestHz) * step * 0.35 + step * 0.08;
          }
        }
        applyBoundedShift(cl, px, py, pz);
        rebuildClusterObbs(cl);
      }
      return worst;
    };

    const resolveInterPairs = (iter: number): number => {
      let worst = 0;
      const count = eventClusters.length;
      for (let i = 0; i < count; i++) {
        const a = eventClusters[i]!;
        for (let j = i + 1; j < count; j++) {
          const b = eventClusters[j]!;
          if (a.pinned && b.pinned) continue;
          const bdx = a.boundCx - b.boundCx;
          const bdy = a.boundCy - b.boundCy;
          const bdz = a.boundCz - b.boundCz;
          const br = a.boundR + b.boundR;
          if (bdx * bdx + bdy * bdy + bdz * bdz >= br * br) continue;

          let best: SatHit | null = null;
          for (let mi = 0; mi < a.memberObbs.length; mi++) {
            const oa = a.memberObbs[mi]!;
            for (let mj = 0; mj < b.memberObbs.length; mj++) {
              const hit = obbOverlapSat(oa, b.memberObbs[mj]!);
              if (hit && (!best || hit.depth > best.depth)) best = hit;
            }
          }
          if (!best || best.depth <= 0.012) continue;
          if (best.depth > worst) worst = best.depth;

          const excess = best.depth - 0.004;
          const verticalTie = Math.abs(best.nz) < 0.45 && iter >= 6 ? excess * 0.42 : 0;
          if (a.pinned) {
            applyBoundedShift(b, -best.nx * excess * 0.92, -best.ny * excess * 0.92, -best.nz * excess * 0.92 + verticalTie);
            rebuildClusterObbs(b);
          } else if (b.pinned) {
            applyBoundedShift(a, best.nx * excess * 0.92, best.ny * excess * 0.92, best.nz * excess * 0.92 + verticalTie);
            rebuildClusterObbs(a);
          } else {
            const za = a.centZ + a.shift[2];
            const zb = b.centZ + b.shift[2];
            const aHigher = za > zb + 0.02 || (Math.abs(za - zb) <= 0.02 && a.cDist >= b.cDist);
            const wA = aHigher ? 0.68 : 0.32;
            const wB = 1 - wA;
            applyBoundedShift(
              a,
              best.nx * excess * wA * 0.92,
              best.ny * excess * wA * 0.92,
              best.nz * excess * wA * 0.92 + (aHigher ? verticalTie : 0),
            );
            applyBoundedShift(
              b,
              -best.nx * excess * wB * 0.92,
              -best.ny * excess * wB * 0.92,
              -best.nz * excess * wB * 0.92 + (aHigher ? 0 : verticalTie),
            );
            rebuildClusterObbs(a);
            rebuildClusterObbs(b);
          }
        }

        // 与前序波次（如 6-第四声 前一震）仍存活的压斜板块避让
        if (!a.pinned) {
          for (let pIdx = 0; pIdx < activePrior.length; pIdx++) {
            const pc = activePrior[pIdx]!;
            const bdx = a.boundCx - pc.boundCx;
            const bdy = a.boundCy - pc.boundCy;
            const bdz = a.boundCz - pc.boundCz;
            const br = a.boundR + pc.boundR;
            if (bdx * bdx + bdy * bdy + bdz * bdz >= br * br) continue;
            let best: SatHit | null = null;
            for (let mi = 0; mi < a.memberObbs.length; mi++) {
              const oa = a.memberObbs[mi]!;
              for (let mj = 0; mj < pc.obbs.length; mj++) {
                const hit = obbOverlapSat(oa, pc.obbs[mj]!);
                if (hit && (!best || hit.depth > best.depth)) best = hit;
              }
            }
            if (!best || best.depth <= 0.012) continue;
            if (best.depth > worst) worst = best.depth;
            const excess = best.depth - 0.006;
            const verticalTie = Math.abs(best.nz) < 0.35 && iter >= 5 ? excess * 0.36 : 0;
            applyBoundedShift(a, best.nx * excess * 0.9, best.ny * excess * 0.9, best.nz * excess * 0.9 + verticalTie);
            rebuildClusterObbs(a);
          }
        }
      }
      return worst;
    };

    const runTranslationRounds = (rounds: number, iterOffset: number) => {
      for (let it = 0; it < rounds; it++) {
        let maxStatic = 0;
        for (const cl of eventClusters) {
          const s = resolveStaticOne(cl, iterOffset + it);
          if (s > maxStatic) maxStatic = s;
        }
        const maxInter = resolveInterPairs(iterOffset + it);
        if (maxStatic <= STATIC_LIMIT && maxInter <= INTER_LIMIT) break;
      }
    };

    // 主阶段：优先用纯刚体平移/抬升解穿模，完整保留 11364 大倾角
    runTranslationRounds(24, 0);

    // 兜底收敛阶段：仅对仍超出容差的极少数夹缝块先归零 roll/yaw、再温和收敛倾角，数学兜底零穿模
    const clusterWorstOverlap = (idx: number): { sMax: number; iMax: number } => {
      const a = eventClusters[idx]!;
      let sMax = 0;
      for (const oa of a.memberObbs) {
        for (const sb of a.staticBoxes) {
          const h = obbOverlapSat(oa, sb.obb);
          if (h && h.depth > sMax) sMax = h.depth;
        }
      }
      let iMax = 0;
      for (let j = 0; j < eventClusters.length; j++) {
        if (j === idx) continue;
        const b = eventClusters[j]!;
        const br = a.boundR + b.boundR;
        const d2 = (a.boundCx - b.boundCx) ** 2 + (a.boundCy - b.boundCy) ** 2 + (a.boundCz - b.boundCz) ** 2;
        if (d2 >= br * br) continue;
        for (const oa of a.memberObbs) {
          for (const ob of b.memberObbs) {
            const h = obbOverlapSat(oa, ob);
            if (h && h.depth > iMax) iMax = h.depth;
          }
        }
      }
      for (const pc of activePrior) {
        const br = a.boundR + pc.boundR;
        const d2 = (a.boundCx - pc.boundCx) ** 2 + (a.boundCy - pc.boundCy) ** 2 + (a.boundCz - pc.boundCz) ** 2;
        if (d2 >= br * br) continue;
        for (const oa of a.memberObbs) {
          for (const ob of pc.obbs) {
            const h = obbOverlapSat(oa, ob);
            if (h && h.depth > iMax) iMax = h.depth;
          }
        }
      }
      return { sMax, iMax };
    };

    for (let relax = 0; relax < 16; relax++) {
      let anyViol = false;
      for (let i = 0; i < eventClusters.length; i++) {
        const cl = eventClusters[i]!;
        if (cl.pinned) continue;
        const { sMax, iMax } = clusterWorstOverlap(i);
        if (sMax <= STATIC_LIMIT && iMax <= INTER_LIMIT) continue;
        anyViol = true;
        cl.rollRad = 0;
        cl.yawRad = 0;
        if (relax >= 1) {
          // 随倾角收敛动态刷新当前旋转抬升，释放合理平移抬升余量同时守住总高封顶
          let curRotRise = 0;
          for (const m of cl.members) {
            const rr = rotateVec(cl.quat, [m.center[0] - cl.pivot[0], m.center[1] - cl.pivot[1], m.center[2] - cl.pivot[2]]);
            const r = cl.pivot[2] + rr[2] - m.center[2];
            if (r > curRotRise) curRotRise = r;
          }
          const relaxCap = cl.hasUpperStatic ? 0.62 : 1.18;
          cl.maxLift = Math.max(cl.maxLift, Math.max(0.24, relaxCap - curRotRise * 0.35));

          if (sMax > STATIC_LIMIT) {
            const floorRad = cl.hasUpperStatic && relax >= 5 ? rad(2.0) : rad(5.5);
            cl.mainRad = Math.max(floorRad, cl.mainRad * 0.8);
            if (relax >= 5) {
              cl.shift[0] *= 0.72;
              cl.shift[1] *= 0.72;
            }
          } else {
            cl.mainRad = Math.max(rad(5.5), cl.mainRad * 0.85);
            // 仅对跨簇仍相撞的个别板块放宽局部台阶高度余量（且若上方无墙体），让较高板块干净错层跨过前波/邻板块
            if (!cl.hasUpperStatic && relax >= 2) {
              cl.maxLift = Math.min(1.55, cl.maxLift + 0.14);
            }
          }
        }
        rebuildClusterObbs(cl);
      }
      if (!anyViol) break;
      runTranslationRounds(6, 12 + relax * 2);
    }

    // 末遍静态与跨簇同步扫尾（保证静态 <= 0.035 且跨簇 <= 0.045，不破坏刚体内部间距）
    for (let tail = 0; tail < 10; tail++) {
      let maxS = 0;
      for (const cl of eventClusters) {
        const s = resolveStaticOne(cl, 20 + tail);
        if (s > maxS) maxS = s;
      }
      const maxI = resolveInterPairs(20 + tail);
      if (maxS <= STATIC_LIMIT && maxI <= INTER_LIMIT) break;
    }

    // 5) 输出求解后的板块 piece，并登记进 priorClusters
    for (const cl of eventClusters) {
      const finalQuat: Quat = [cl.quat[0], cl.quat[1], cl.quat[2], cl.quat[3]];
      const peakQuat: Quat = cl.centerFixed
        ? qAxisAngle(0.72, -0.69, 0, cl.mainRad * 1.15)
        : buildTiltQuat(cl.ux, cl.uy, cl.mainRad, cl.rollRad, cl.yawRad, 1.06);
      const clusterShift: V3 = [cl.shift[0], cl.shift[1], cl.shift[2]];
      const priorMembers: { obb: BoxObb; vanishSec: number }[] = [];

      for (let i = 0; i < cl.members.length; i++) {
        const m = cl.members[i]!;
        const obb = cl.memberObbs[i]!;
        const texInfo = cubeTexOf(m.voxel);
        const tint = tintOf(m.voxel, m.gx, m.gz);
        const vanishSec = vanishByKey.get(m.key) ?? FAR_TIME;
        const uCell = clamp01((m.dist - 0.65) / Math.max(0.5, radius - 0.65));
        const stage = cl.centerFixed
          ? crackHi
          : clamp(Math.round(lerp(crackHi, crackLo, uCell) + m.n3 * 1.1), crackLo, crackHi);

        pieces.push({
          game: [m.gx, m.gy, m.gz],
          isWedge: false,
          clusterId: cl.cid,
          eventSec: ev.sec,
          startSec: cl.startSec,
          vanishSec,
          popSec,
          restPos: m.center,
          pivot: cl.pivot,
          clusterShift,
          finalPos: [obb.cx, obb.cy, obb.cz],
          popLift: cl.popLift,
          finalQuat,
          peakQuat,
          size: [1, 1, 1],
          tex: texInfo.tex,
          tintMask: texInfo.tintMask,
          tint,
          crackStage: stage,
          crackRot: m.rotQ,
        });
        priorMembers.push({ obb, vanishSec });
      }

      priorClusters.push({
        cid: cl.cid,
        members: priorMembers,
        boundCx: cl.boundCx,
        boundCy: cl.boundCy,
        boundCz: cl.boundCz,
        boundR: cl.boundR,
      });
    }

    // 6) 围绕坑沿补加落定在表面之上的真实材质碎块（走完整 3D OBB SAT 推离，绝不半埋穿插进任何平地砖或压斜板块）
    const wedgeCount = surfaceOnly ? 0 : (ev.wedgeCount ?? 0);
    if (wedgeCount > 0 && sampledForWedges.length > 0) {
      const rand = mulberry32(seed * 3571 + 29);
      const maxWedgeR = Math.min(2.25, Math.max(1.3, radius * 0.7));
      const allActiveBlockObbs: BoxObb[] = [];
      for (const cl of eventClusters) for (const o of cl.memberObbs) allActiveBlockObbs.push(o);
      for (const pc of activePrior) for (const o of pc.obbs) allActiveBlockObbs.push(o);
      const placedWedgeObbs: BoxObb[] = [];

      for (let i = 0; i < wedgeCount; i++) {
        const angle = ((i + (rand() - 0.5) * 0.55) / wedgeCount) * Math.PI * 2;
        const rDist = lerp(1.0, maxWedgeR, rand());
        const wx = cx + Math.cos(angle) * rDist;
        const wy = cy + Math.sin(angle) * rDist;
        const wgx = Math.floor(wx + ox);
        const wgz = Math.floor(oz - wy);
        if (isProtected(wgx, baseGy, wgz) || isProtected(wgx, baseGy + 1, wgz)) continue;
        const aboveW = grid.stateAt(wgx, baseGy + 1, wgz);
        if (aboveW !== null && !isFlatCoverState(aboveW)) continue;

        const baseStillStatic =
          isFullSolid(wgx, baseGy, wgz) && !exclude?.(wgx, baseGy, wgz, ev.sec) && !pressedCells.has(cellKey(wgx, baseGy, wgz));
        const subSolid = isFullSolid(wgx, baseGy - 1, wgz) && !exclude?.(wgx, baseGy - 1, wgz, ev.sec);
        if (!baseStillStatic && !subSolid && !pressedCells.has(cellKey(wgx, baseGy, wgz))) continue;

        const src = sampledForWedges[Math.floor(rand() * sampledForWedges.length)]!;
        const texInfo = cubeTexOf(src.voxel);
        const tint = tintOf(src.voxel, src.gx, src.gz);
        const s = 0.24 + 0.16 * rand();
        const wSize: V3 = [s, s * (0.84 + 0.22 * rand()), s * (0.78 + 0.22 * rand())];
        const ux = Math.cos(angle);
        const uy = Math.sin(angle);
        const tiltRad = rad(14 + 22 * rand());
        const rollRad = rad((rand() - 0.5) * 24);
        const yawRad = rad((rand() - 0.5) * 44);
        const wFinalQuat = buildTiltQuat(ux, uy, tiltRad, rollRad, yawRad, 1);
        const wPeakQuat = buildTiltQuat(ux, uy, tiltRad, rollRad, yawRad, 1.06);

        const baseSurfaceZ = baseStillStatic ? baseGy - oy + 1 : baseGy - oy;
        const halfZ = obbHalfZ(makeBoxObb([0, 0, 0], wFinalQuat, wSize));
        let ex = wx;
        let ey = wy;
        let ez = baseSurfaceZ + halfZ - 0.008;

        // 收集该碎块周边静态块
        const localStatic: BoxObb[] = [];
        for (let dy = -1; dy <= 1; dy++) {
          for (let dz = -1; dz <= 1; dz++) {
            for (let dx = -1; dx <= 1; dx++) {
              const nx = wgx + dx;
              const ny = baseGy + dy;
              const nz = wgz + dz;
              if (!isFullSolid(nx, ny, nz) || exclude?.(nx, ny, nz, ev.sec)) continue;
              const pc = pressedCells.get(cellKey(nx, ny, nz));
              if (pc && pc.vanishSec > ev.sec) continue;
              localStatic.push(makeAabbObb(cellCenter(nx, ny, nz)));
            }
          }
        }

        // 迭代把碎块干净推至静态块与压斜板块表面之上，零穿插；推不干净则放弃该碎块
        let clean = false;
        for (let step = 0; step < 14; step++) {
          const wObb = makeBoxObb([ex, ey, ez], wFinalQuat, wSize);
          let worstHit: SatHit | null = null;
          for (const sb of localStatic) {
            const h = obbOverlapSat(wObb, sb);
            if (h && (!worstHit || h.depth > worstHit.depth)) worstHit = h;
          }
          for (const bo of allActiveBlockObbs) {
            const h = obbOverlapSat(wObb, bo);
            if (h && (!worstHit || h.depth > worstHit.depth)) worstHit = h;
          }
          for (const wo of placedWedgeObbs) {
            const h = obbOverlapSat(wObb, wo);
            if (h && (!worstHit || h.depth > worstHit.depth)) worstHit = h;
          }
          if (!worstHit || worstHit.depth <= 0.025) {
            clean = true;
            break;
          }
          const push = worstHit.depth - 0.005;
          if (worstHit.nz >= 0.35) {
            ez += push;
          } else {
            ex += worstHit.nx * push * 0.55;
            ey += worstHit.ny * push * 0.55;
            ez += push * 0.72;
          }
        }

        if (!clean || ez - baseSurfaceZ > 1.15) continue;
        const endPos: V3 = [ex, ey, ez];
        const startPos: V3 = [ex, ey, ez - 0.14];
        const shift: V3 = [0, 0, endPos[2] - startPos[2]];
        placedWedgeObbs.push(makeBoxObb(endPos, wFinalQuat, wSize));
        pieces.push({
          game: [src.gx, src.gy, src.gz],
          isWedge: true,
          clusterId: nextClusterId++,
          eventSec: ev.sec,
          startSec: ev.sec + rDist / waveSpeed,
          vanishSec: FAR_TIME,
          popSec: popSec * 1.1,
          restPos: startPos,
          pivot: startPos,
          clusterShift: shift,
          finalPos: endPos,
          popLift: 0.06 + 0.04 * rand(),
          finalQuat: wFinalQuat,
          peakQuat: wPeakQuat,
          size: wSize,
          tex: texInfo.tex,
          tintMask: texInfo.tintMask,
          tint,
          crackStage: clamp(Math.round(lerp(crackHi, crackLo, rDist / radius)), 4, 9),
          crackRot: Math.floor(rand() * 4) & 3,
        });
      }
    }

    // 额外指定的顶面挖掘裂纹（例如紧邻落点但由静态震地系统画出的落块顶面）
    for (const extra of ev.extraSurfaceCracks ?? []) {
      const [egx, egy, egz] = extra.game;
      const eKey = cellKey(egx, egy, egz);
      if (crackedTopKeys.has(eKey)) continue;
      crackedTopKeys.add(eKey);
      const ec = cellCenter(egx, egy, egz);
      const ed = Math.hypot(ec[0] - cx, ec[1] - cy);
      const eRot = Math.abs(Math.floor(cellHash(egx, egy, egz, seed + 31) * 16)) & 3;
      surfaceCracks.push({
        game: extra.game,
        center: [ec[0], ec[1], egy - oy + 1 + SURFACE_CRACK_LIFT],
        startSec: ev.sec + ed / waveSpeed,
        growSec: 0.06,
        stage: clamp(Math.round(extra.stage), 0, 9),
        rot: eRot,
      });
    }
  }

  // 按时刻递增构建分阶段 hideGroups（同一时刻归并成一组，每组累积前序所有盒子，保证同阶段引用稳定）
  hideEvents.sort((a, b) => a.sec - b.sec);
  const hideGroups: { sec: number; boxes: number[][] }[] = [];
  const runningBoxes: number[][] = [];
  for (let i = 0; i < hideEvents.length; ) {
    const sec = hideEvents[i]!.sec;
    while (i < hideEvents.length && Math.abs(hideEvents[i]!.sec - sec) < 1e-6) {
      runningBoxes.push(hideEvents[i]!.box);
      i++;
    }
    hideGroups.push({ sec, boxes: [...runningBoxes] });
  }
  const hideBoxes = hideGroups.length ? hideGroups[hideGroups.length - 1]!.boxes : [];

  // 为被压斜格的未动邻格与坑底补画原本被游戏剔除的面，杜绝歪斜缝隙露出虚空
  const cavityFaces = buildCavityFaces(grid, origin, biome, pressedCells, exclude);

  return { world, impacts, pieces, surfaceCracks, cavityFaces, hideBoxes, hideGroups, firstSec };
};

const buildCavityFaces = (
  grid: BlockGrid,
  origin: readonly [number, number, number],
  biome: string,
  pressedCells: Map<string, { gx: number; gy: number; gz: number; sec: number; vanishSec: number }>,
  exclude?: (gx: number, gy: number, gz: number, sec: number) => boolean,
): CavityFaces => {
  const [ox, oy, oz] = origin;
  const { blockProps, faceTable, blockTint } = grid.table;
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const tex: number[] = [];
  const tint: number[] = [];
  const ao: number[] = [];
  const win: number[] = [];
  const index: number[] = [];

  const cellKey = (gx: number, gy: number, gz: number) => `${gx},${gy},${gz}`;
  const emitted = new Set<string>();

  for (const c of pressedCells.values()) {
    for (let d = 0; d < 6; d++) {
      const [dx, dy, dz] = SCENE_DIR_GAME[d]!;
      const nx = c.gx + dx;
      const ny = c.gy + dy;
      const nz = c.gz + dz;
      const nKey = cellKey(nx, ny, nz);
      if (pressedCells.has(nKey)) continue;
      if (exclude?.(nx, ny, nz, c.sec)) continue;
      const nVoxel = grid.voxelAt(nx, ny, nz);
      if (!nVoxel || !blockProps.full[nVoxel]) continue;
      const backDir = d ^ 1;
      const faceDedup = `${nKey}:${backDir}`;
      if (emitted.has(faceDedup)) continue;
      emitted.add(faceDedup);

      const faces = faceTable[nVoxel]!;
      const tintHex = blockProps.tint[nVoxel] ? blockTint(nVoxel, biome, nx, nz) : 0xffffff;
      const tr = srgbToLin(((tintHex >> 16) & 255) / 255);
      const tg = srgbToLin(((tintHex >> 8) & 255) / 255);
      const tb = srgbToLin((tintHex & 255) / 255);
      const cx = nx - ox;
      const cy = oz - 1 - nz;
      const cz = ny - oy;
      // 裂缝底面与壁面天然背光，压暗环境光遮蔽增强连块翻起后的地壳深缝阴影
      const cavityAo = srgbToLin(backDir === 4 ? 0.36 : 0.56);

      for (let f = 0; f < faces.length; f += faceStride) {
        if (faces[f + 1] !== backDir) continue;
        const dir = faces[f]!;
        const nVec = dir < 6 ? SCENE_DIR_VEC[dir]! : [faces[f + 26]!, faces[f + 27]!, faces[f + 28]!];
        const base = pos.length / 3;
        const overlay = faces[f + 3]! >= 0 ? faces[f + 3]! : -1;
        const tinted = faces[f + 4] ? 1 : 0;
        for (let corner = 0; corner < 4; corner++) {
          const src = 3 - corner;
          pos.push(cx + faces[f + 6 + src * 3]!, cy + faces[f + 7 + src * 3]!, cz + faces[f + 8 + src * 3]!);
          nor.push(nVec[0]!, nVec[1]!, nVec[2]!);
          uv.push(faces[f + 18 + src * 2]!, faces[f + 19 + src * 2]!);
          tex.push(faces[f + 2]!, overlay, tinted);
          tint.push(tr, tg, tb);
          ao.push(cavityAo);
          win.push(c.sec, c.vanishSec);
        }
        index.push(base, base + 1, base + 2, base, base + 2, base + 3);
      }
    }
  }

  return {
    pos: Float32Array.from(pos),
    nor: Float32Array.from(nor),
    uv: Float32Array.from(uv),
    tex: Float32Array.from(tex),
    tint: Float32Array.from(tint),
    ao: Float32Array.from(ao),
    win: Float32Array.from(win),
    index: Uint32Array.from(index),
    faceCount: index.length / 6,
  };
};

export type PressedPiecePose = {
  pos: V3;
  quat: Quat;
  scale: V3;
  /** 当前应显示的原版挖掘裂纹阶段（−1 表示未裂，0..9 为 destroy_stage） */
  crackStage: number;
};

/**
 * 纯函数求某块受压方块在 sec 时刻的刚体姿态与裂纹阶段：
 * - sec < eventSec（搭配 pressedHideBoxesAt 分阶段隐藏时）：原地形尚未藏格，本块隐藏（scale 0）避免重影
 * - eventSec <= sec <= startSec：原地形已藏格，原地整格稳稳站岗在 restPos 等待冲击波抵达；斜插碎块隐藏
 * - 爆发期（popSec）：围绕共享刚体枢轴 pivot 同步旋转与平移，前 55% 极速弹起到过冲峰值，后 45% 沉重回落卡死
 * - 冲击后：永久保持连块歪斜卡死在地里，直到 vanishSec（若有后续崩碎）才自动隐藏交棒
 */
export const pressedPiecePoseAt = (piece: PressedBlockPiece, sec: number): PressedPiecePose => {
  if (sec < piece.eventSec || sec >= piece.vanishSec) {
    return {
      pos: piece.restPos,
      quat: qIdentity,
      scale: [0, 0, 0],
      crackStage: -1,
    };
  }
  const dt = sec - piece.startSec;
  if (dt <= 0) {
    return {
      pos: piece.restPos,
      quat: qIdentity,
      scale: piece.isWedge ? [0, 0, 0] : piece.size,
      crackStage: -1,
    };
  }
  const p = clamp01(dt / Math.max(1e-4, piece.popSec));
  const peakT = 0.55;
  let quat: Quat;
  let shiftK: number;
  let lift: number;
  let scale: V3;

  if (p < peakT) {
    const k = easeOutCubic(p / peakT);
    quat = qSlerp(qIdentity, piece.peakQuat, k);
    shiftK = k;
    lift = piece.popLift * Math.sin(k * Math.PI * 0.5);
    const ws = piece.isWedge ? easeOutCubic(clamp01(p / 0.35)) : 1;
    scale = [piece.size[0] * ws, piece.size[1] * ws, piece.size[2] * ws];
  } else if (p < 1) {
    const settle = smoothstep01((p - peakT) / (1 - peakT));
    quat = qSlerp(piece.peakQuat, piece.finalQuat, settle);
    shiftK = 1;
    lift = piece.popLift * (1 - settle);
    scale = piece.size;
  } else {
    quat = piece.finalQuat;
    shiftK = 1;
    lift = 0;
    scale = piece.size;
  }

  let pos: V3;
  if (p >= 1) {
    pos = piece.finalPos;
  } else {
    const rel: V3 = [
      piece.restPos[0] - piece.pivot[0],
      piece.restPos[1] - piece.pivot[1],
      piece.restPos[2] - piece.pivot[2],
    ];
    const rotRel = rotateVec(quat, rel);
    pos = [
      piece.pivot[0] + piece.clusterShift[0] * shiftK + rotRel[0],
      piece.pivot[1] + piece.clusterShift[1] * shiftK + rotRel[1],
      piece.pivot[2] + piece.clusterShift[2] * shiftK + rotRel[2] + lift,
    ];
  }

  const crackK = clamp01(dt / Math.max(0.04, piece.popSec * 0.55));
  const crackStage =
    piece.crackStage < 0 ? -1 : clamp(Math.round(lerp(Math.max(0, piece.crackStage - 4), piece.crackStage, crackK)), 0, 9);

  return { pos, quat, scale, crackStage };
};

const EMPTY_BOXES: number[][] = [];
/** 取全量藏格盒子（向后兼容：若使用全量静态藏格，请在渲染前传 eventSec=-Infinity 或使用 pressedHideBoxesAt） */
export const pressedHideBoxes = (plan: PressedBlockPlan): number[][] => plan.hideBoxes;

/** 到 sec 为止需从原地形藏掉的盒子列表（同阶段返回同一数组引用，冲击前不提前藏格、冲击后不触发网格重建） */
export const pressedHideBoxesAt = (plan: PressedBlockPlan, sec: number): number[][] => {
  let out = EMPTY_BOXES;
  for (const g of plan.hideGroups) {
    if (g.sec <= sec + 1e-6) out = g.boxes;
    else break;
  }
  return out;
};
