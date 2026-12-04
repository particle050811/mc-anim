// 受压倾斜方块与原版挖掘裂纹的计划（纯模块，不引 react、three、asset:）：
// 重落地、重击或竖井砸穿时，冲击圈内真实的地面整格方块不是画 2D 黑色条纹，而是照《设身处地10》的 MC 风格：
// - 内圈真实方块被巨力压得内陷外翘、错位卡死在地里，带爆发弹起回落曲线（纯时间函数）；
// - 压斜方块 6 面自带原版 destroy_stage_0..9 像素裂纹（由 受压方块.tsx 融进同遍片元着色器，零 z-fighting）；
// - 被压斜/下陷格在原网格里通过 hideBlocks 藏掉，并自动为相邻未动格和坑底补齐被游戏剔除的洞壁面（防露虚空）；
// - 外圈未翻起地面与邻近碎坑底面叠加原版 destroy_stage 表面裂纹，坑沿可补少量半埋斜插碎块增强乱石层次。
// 坐标：场景坐标（Z 朝上、北 = +Y，1 = 一格）；时间：秒；随机全用 mulberry32 与确定性坐标散列。
import type { V3 } from '../../engine/core/坐标.ts';
import { clamp, clamp01, easeOutCubic, lerp, mulberry32, rad, smoothstep01 } from '../../engine/core/数学.ts';
import type { BlockGrid } from '../../engine/voxel/方块格.ts';
import { faceStride } from '../../engine/voxel/真实方块表.ts';

export type Quat = [number, number, number, number];

export type PressedBlockWorld = {
  grid: BlockGrid;
  origin: readonly [number, number, number];
  biome?: string;
  /** 返回 true 的游戏格在 sec 时刻已不可作为压斜源（例如已被灾变震地挪走、或在本次冲击当时及之前已被崩碎炸掉），避免穿模重叠 */
  exclude?: (gx: number, gy: number, gz: number, sec: number) => boolean;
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
  /** 是否保持中心正脚底一格可站立（微沉微倾 + 重裂纹，避免人物悬空或穿脚），默认 true */
  keepCenterStandable?: boolean;
  /** 爆发掀翘并回落卡死的时长（秒），默认 0.14 */
  popSec?: number;
  /** 冲击波向外传递速度（格/秒），默认 42 */
  waveSpeed?: number;
  /** 压斜主倾角范围（度，[外沿, 内圈]），默认 [12, 34] */
  tiltRangeDeg?: readonly [number, number];
  /** 内圈下陷与外沿拱起幅度系数，默认 1 */
  reliefScale?: number;
  /** 压斜方块表面 destroy_stage 裂纹等级范围 [最轻, 最重]（0..9），默认 [5, 9] */
  crackStageRange?: readonly [number, number];
  /** 围绕坑沿缝隙补充的半埋斜插真实材质碎块数，默认 0 */
  wedgeCount?: number;
  /** 可选：该次冲击额外避让的游戏坐标格（如上面压着其他特效落块的格） */
  excludeCells?: readonly V3[];
  /** 可选：额外在指定游戏格顶面叠原版挖掘裂纹（例如紧邻落点但由其他静态系统绘制的落块顶面） */
  extraSurfaceCracks?: readonly { game: V3; stage: number }[];
  seed?: number;
};

/** 一块受压变形方块（原地真实方块或坑沿斜插碎块） */
export type PressedBlockPiece = {
  /** 来源游戏格（斜插碎块记录取样格） */
  game: V3;
  /** 是否为半埋斜插碎块（false = 原地整格，冲击前画在原位；true = 冲击瞬间从缝里挤出） */
  isWedge: boolean;
  /** 冲击开始生效的时刻（含从中心传出的波延迟） */
  startSec: number;
  /** 若该格在后续更晚的剧情里被崩碎炸飞，在此刻隐藏交棒给崩碎系统（否则 Infinity） */
  vanishSec: number;
  /** 爆发卡死动画时长（秒） */
  popSec: number;
  /** 原位中心（场景坐标） */
  restPos: V3;
  /** 卡死后的目标中心（场景坐标） */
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
  /** 需从原地形网格里藏掉的盒子（场景坐标 [x0,y0,z0,x1,y1,z1]，含受压格与其正上方的贴地薄片） */
  hideBoxes: number[][];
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
  const { grid, origin, exclude, vanishAt } = world;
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
  // 记录已被选中压斜的实心格（key → 最早生效时刻），避免多个冲击重复占同一格
  const pressedCells = new Map<string, { gx: number; gy: number; gz: number; sec: number }>();
  const hiddenExtraCells = new Map<string, [number, number, number]>();
  const crackedTopKeys = new Set<string>();

  const cellKey = (gx: number, gy: number, gz: number) => `${gx},${gy},${gz}`;
  let firstSec = Infinity;

  impacts.forEach((ev, evIdx) => {
    if (ev.sec < firstSec) firstSec = ev.sec;
    const seed = ev.seed ?? 4109 + evIdx * 131;
    const [cx, cy, cz] = ev.at;
    const baseGy = Math.floor(cz + oy) - 1;
    const strength = ev.strength ?? 1.5;
    const radius = Math.max(0.8, ev.radius);
    const crackRadius = ev.crackRadius ?? radius + 1.6;
    const popSec = ev.popSec ?? 0.14;
    const waveSpeed = ev.waveSpeed ?? 42;
    const [tiltMinDeg, tiltMaxDeg] = ev.tiltRangeDeg ?? [12, 34];
    const relief = (ev.reliefScale ?? 1) * clamp(0.7 + 0.2 * strength, 0.7, 1.45);
    const [crackLo, crackHi] = ev.crackStageRange ?? [5, 9];
    const keepCenter = ev.keepCenterStandable ?? true;
    const outerReach = Math.ceil(Math.max(radius, crackRadius) + 1);

    const centerGx = Math.floor(cx + ox);
    const centerGz = Math.floor(oz - cy);
    const evExcluded = ev.excludeCells?.length ? new Set(ev.excludeCells.map(([x, y, z]) => cellKey(x, y, z))) : null;
    const isExcluded = (gx: number, gy: number, gz: number) =>
      Boolean(exclude?.(gx, gy, gz, ev.sec) || evExcluded?.has(cellKey(gx, gy, gz)));
    const sampledForWedges: { gx: number; gy: number; gz: number; voxel: number }[] = [];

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
        const isWorldRemoved = Boolean(exclude?.(gx, baseGy, gz, ev.sec));
        const isManualKeepFlat = Boolean(evExcluded?.has(cellKey(gx, baseGy, gz)));
        const baseFull = isFullSolid(gx, baseGy, gz);

        // 情况 D：若表层已被世界层崩碎/震地挖空，但下面一层是完好实心格，则给暴露的坑底补重度原版像素裂纹
        if (dist <= radius + 0.3 && (isWorldRemoved || !baseFull)) {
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

        if (!aboveOpen || !baseFull || isManualKeepFlat) continue;

        const key = cellKey(gx, baseGy, gz);
        const n1 = cellHash(gx, baseGy, gz, seed + 1);
        const n2 = cellHash(gx, baseGy, gz, seed + 2);
        const n3 = cellHash(gx, baseGy, gz, seed + 3);
        const n4 = cellHash(gx, baseGy, gz, seed + 4);
        const rotQ = Math.abs(Math.floor((n4 + 1) * 8)) & 3;
        const voxel = grid.voxelAt(gx, baseGy, gz);
        const delay = dist / waveSpeed;

        // 情况 A/B：压斜圈内（带轻微自然锯齿边界）
        const edgeJitter = radius + 0.35 * n1;
        if (dist <= edgeJitter && !pressedCells.has(key)) {
          const texInfo = cubeTexOf(voxel);
          const tint = tintOf(voxel, gx, gz);
          sampledForWedges.push({ gx, gy: baseGy, gz, voxel });
          pressedCells.set(key, { gx, gy: baseGy, gz, sec: ev.sec });
          if (aboveFlat) hiddenExtraCells.set(cellKey(gx, baseGy + 1, gz), [gx, baseGy + 1, gz]);

          const isCenterFoot = keepCenter && dist < 0.55;
          let finalPos: V3;
          let finalQuat: Quat;
          let peakQuat: Quat;
          let popLift: number;
          let stage: number;

          if (isCenterFoot) {
            // 角色正脚底格：极轻微沉陷与微倾，保证脚不悬空不穿模，同时布满最重 9 级像素裂纹
            finalPos = [center[0], center[1], center[2] - 0.03];
            const ang = rad(6);
            finalQuat = qAxisAngle(0.72, -0.69, 0, ang);
            peakQuat = qAxisAngle(0.72, -0.69, 0, ang * 1.3);
            popLift = 0.015;
            stage = crackHi;
          } else {
            const u = clamp01((dist - 0.65) / Math.max(0.5, radius - 0.65));
            const invD = dist > 1e-4 ? 1 / dist : 1;
            const ux = rx * invD;
            const uy = ry * invD;
            // 右手定则：绕 (uy, -ux, 0) 转正角 → 靠中心一侧下陷、外沿高高翘起
            const tiltScale = clamp(0.75 + 0.16 * strength, 0.75, 1.3);
            const mainDeg = clamp(lerp(tiltMaxDeg, tiltMinDeg, u) * tiltScale + n2 * 5.5, 7, 42);
            const mainRad = rad(mainDeg);
            // 次轴侧倾与微扭转，制造参差锯齿折角
            const rollRad = rad(n3 * lerp(13, 6, u));
            const yawRad = rad(n4 * lerp(9, 4, u));

            const buildQuat = (scale: number): Quat => {
              const qTilt = qAxisAngle(uy, -ux, 0, mainRad * scale);
              const qRoll = qAxisAngle(ux, uy, 0, rollRad * scale);
              const qYaw = qAxisAngle(0, 0, 1, yawRad * scale);
              return qMul(qYaw, qMul(qRoll, qTilt));
            };
            finalQuat = buildQuat(1);
            peakQuat = buildQuat(1.15);

            // 高低错落：约七成外沿拱起（棱角清晰跃出地面），约三成被巨力深压下陷（卡进地底）
            const deepSink = u < 0.65 && n1 < -0.32;
            const dz = deepSink
              ? (-0.10 - 0.14 * (1 - u) * (0.5 + 0.5 * Math.abs(n2))) * relief
              : (0.03 + 0.15 * (1 - u) * (0.45 + 0.55 * (n1 * 0.5 + 0.5))) * relief;
            const dr = (0.04 + 0.08 * (1 - u)) * (0.7 + 0.3 * n2);
            finalPos = [center[0] + ux * dr, center[1] + uy * dr, center[2] + dz];
            // 爆发过冲幅度收紧，体现重压卡死而非高弹跳挡贴地镜头
            popLift = (0.035 + 0.055 * (1 - u)) * relief;
            stage = clamp(Math.round(lerp(crackHi, crackLo, u) + n3 * 1.1), crackLo, crackHi);
          }

          const vanishSec = vanishAt ? vanishAt(gx, baseGy, gz) : FAR_TIME;
          pieces.push({
            game: [gx, baseGy, gz],
            isWedge: false,
            startSec: ev.sec + delay,
            vanishSec: Number.isFinite(vanishSec) ? vanishSec : FAR_TIME,
            popSec,
            restPos: center,
            finalPos,
            popLift,
            finalQuat,
            peakQuat,
            size: [1, 1, 1],
            tex: texInfo.tex,
            tintMask: texInfo.tintMask,
            tint,
            crackStage: stage,
            crackRot: rotQ,
          });
        } else if (dist <= crackRadius && !pressedCells.has(key) && !crackedTopKeys.has(key)) {
          // 情况 C：外圈完好地面顶面叠加原版 destroy_stage 渐变裂纹
          crackedTopKeys.add(key);
          const v = clamp01((dist - radius) / Math.max(0.5, crackRadius - radius));
          const stage = clamp(Math.round(lerp(Math.max(3, crackLo - 1), 1, v) + n2 * 0.8), 0, 7);
          surfaceCracks.push({
            game: [gx, baseGy, gz],
            center: [center[0], center[1], baseGy - oy + 1 + SURFACE_CRACK_LIFT],
            startSec: ev.sec + delay,
            growSec: 0.08,
            stage,
            rot: rotQ,
          });
        }
      }
    }

    // 围绕坑沿补加半埋错位斜插碎块（紧贴砸坑周围一圈，避免跑到远处贴镜头）
    const wedgeCount = ev.wedgeCount ?? 0;
    if (wedgeCount > 0 && sampledForWedges.length > 0) {
      const rand = mulberry32(seed * 3571 + 29);
      const maxWedgeR = Math.min(2.25, Math.max(1.3, radius * 0.7));
      for (let i = 0; i < wedgeCount; i++) {
        const angle = ((i + (rand() - 0.5) * 0.55) / wedgeCount) * Math.PI * 2;
        const rDist = lerp(1.0, maxWedgeR, rand());
        const wx = cx + Math.cos(angle) * rDist;
        const wy = cy + Math.sin(angle) * rDist;
        const wgx = Math.floor(wx + ox);
        const wgz = Math.floor(oz - wy);
        // 避开实心墙体/感测体/箱子，只放在露天地面或碎坑沿
        const aboveW = grid.stateAt(wgx, baseGy + 1, wgz);
        if (aboveW !== null && !isFlatCoverState(aboveW)) continue;
        const src = sampledForWedges[Math.floor(rand() * sampledForWedges.length)]!;
        const texInfo = cubeTexOf(src.voxel);
        const tint = tintOf(src.voxel, src.gx, src.gz);
        const s = 0.28 + 0.20 * rand();
        const ux = Math.cos(angle);
        const uy = Math.sin(angle);
        const tiltRad = rad(26 + 26 * rand());
        const rollRad = rad((rand() - 0.5) * 34);
        const yawRad = rad((rand() - 0.5) * 50);
        const makeQ = (k: number) =>
          qMul(
            qAxisAngle(0, 0, 1, yawRad * k),
            qMul(qAxisAngle(ux, uy, 0, rollRad * k), qAxisAngle(uy, -ux, 0, tiltRad * k)),
          );
        const floorZ = isExcluded(wgx, baseGy, wgz) ? baseGy - oy + 0.15 : cz;
        const startPos: V3 = [wx, wy, floorZ - s * 0.55];
        const endPos: V3 = [wx, wy, floorZ + s * (0.04 + 0.18 * rand())];
        pieces.push({
          game: [src.gx, src.gy, src.gz],
          isWedge: true,
          startSec: ev.sec + rDist / waveSpeed,
          vanishSec: FAR_TIME,
          popSec: popSec * 1.1,
          restPos: startPos,
          finalPos: endPos,
          popLift: 0.08 + 0.06 * rand(),
          finalQuat: makeQ(1),
          peakQuat: makeQ(1.18),
          size: [s, s * (0.82 + 0.25 * rand()), s * (0.78 + 0.25 * rand())],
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
  });

  // 汇总需从原地形藏掉的盒子
  const hideBoxes: number[][] = [];
  const pushHideBox = (gx: number, gy: number, gz: number) => {
    hideBoxes.push([
      gx - ox + HIDE_EPS,
      oz - gz - 1 + HIDE_EPS,
      gy - oy + HIDE_EPS,
      gx - ox + 1 - HIDE_EPS,
      oz - gz - HIDE_EPS,
      gy - oy + 1 - HIDE_EPS,
    ]);
  };
  for (const c of pressedCells.values()) pushHideBox(c.gx, c.gy, c.gz);
  for (const [gx, gy, gz] of hiddenExtraCells.values()) pushHideBox(gx, gy, gz);

  // 为被压斜格的未动邻格与坑底补画原本被游戏剔除的面，杜绝歪斜缝隙露出虚空
  const cavityFaces = buildCavityFaces(grid, origin, biome, pressedCells, exclude);

  return { world, impacts, pieces, surfaceCracks, cavityFaces, hideBoxes, firstSec };
};

const buildCavityFaces = (
  grid: BlockGrid,
  origin: readonly [number, number, number],
  biome: string,
  pressedCells: Map<string, { gx: number; gy: number; gz: number; sec: number }>,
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
      // 裂缝底面与壁面天然背光，压暗环境光遮蔽增强立体纵深阴影
      const cavityAo = srgbToLin(backDir === 4 ? 0.42 : 0.62);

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
          win.push(c.sec, FAR_TIME);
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
 * 纯函数求某块受压方块在 sec 时刻的姿态与裂纹阶段：
 * - 冲击前：原地整格稳稳停在 restPos（与原地形无缝一致）；斜插碎块隐藏（scale 0）
 * - 爆发期（popSec）：前 55% 极速弹起到过冲峰值，后 45% 沉重回落卡死到目标歪斜态
 * - 冲击后：永久保持歪斜卡死在地里，绝不瞬移复原
 */
export const pressedPiecePoseAt = (piece: PressedBlockPiece, sec: number): PressedPiecePose => {
  if (sec >= piece.vanishSec) {
    return {
      pos: piece.finalPos,
      quat: piece.finalQuat,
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
  let pos: V3;
  let quat: Quat;
  let scale: V3;

  if (p < peakT) {
    const k = easeOutCubic(p / peakT);
    const lift = piece.popLift * Math.sin(k * Math.PI * 0.5);
    pos = [
      lerp(piece.restPos[0], piece.finalPos[0], k),
      lerp(piece.restPos[1], piece.finalPos[1], k),
      lerp(piece.restPos[2], piece.finalPos[2], k) + lift,
    ];
    quat = qSlerp(qIdentity, piece.peakQuat, k);
    const ws = piece.isWedge ? easeOutCubic(clamp01(p / 0.35)) : 1;
    scale = [piece.size[0] * ws, piece.size[1] * ws, piece.size[2] * ws];
  } else if (p < 1) {
    const settle = smoothstep01((p - peakT) / (1 - peakT));
    const lift = piece.popLift * (1 - settle);
    pos = [piece.finalPos[0], piece.finalPos[1], piece.finalPos[2] + lift];
    quat = qSlerp(piece.peakQuat, piece.finalQuat, settle);
    scale = piece.size;
  } else {
    pos = piece.finalPos;
    quat = piece.finalQuat;
    scale = piece.size;
  }

  // 裂纹在前 50% 爆发期内迅速裂满
  const crackK = clamp01(dt / Math.max(0.04, piece.popSec * 0.55));
  const crackStage =
    piece.crackStage < 0 ? -1 : clamp(Math.round(lerp(Math.max(0, piece.crackStage - 4), piece.crackStage, crackK)), 0, 9);

  return { pos, quat, scale, crackStage };
};

/** 取需并入画布 hideBlocks 的藏格盒子列表（同计划返回同一数组引用，地形网格不重建） */
export const pressedHideBoxes = (plan: PressedBlockPlan): number[][] => plan.hideBoxes;
