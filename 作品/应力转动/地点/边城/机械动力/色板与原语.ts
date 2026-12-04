// 边城机械动力色板与通用建筑/传动原语库（纯模块，不引 react、three、asset:）。
// B1（城墙/门楼/角塔）、B2（地标/运河/滑索）、B3（全城工坊街区）、B6（7-回城报告指挥室）统一调用，
// 保证全城 60/30/10 材质节奏、四阶氧化铜瓦渐变、3 格退台立面深度和齿轮物理啮合转向完全一致。
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, mod } from '@engine/core/数学.ts';
import type { Axis, Cardinal, ConnectedWindowStyle, MechBlockName, MechPartName, MechShape, ZipPackageSpec } from './类型.ts';
import type { MechBuilder } from './体素.ts';

// ---------- 一、三大标准材质色板（对应方案 Palette A / B / C） ----------

export type ArchitecturePalette = {
  /** 底层勒脚（深色压底，典型高 2..4 格） */
  plinth: MechBlockName;
  /** 主体退台墙面（占立面 60%） */
  wall: MechBlockName;
  /** 外凸框架柱与水平腰线（占立面 30%） */
  framePillar: MechBlockName;
  frameBeamX: MechBlockName;
  frameBeamY: MechBlockName;
  /** 檐口与腰带压顶 */
  trim: MechBlockName;
  /** 金属/黄铜工业点缀（占立面 10%） */
  accent: MechBlockName;
  /** 默认窗型 */
  windowStyle: ConnectedWindowStyle;
};

/** Palette A：城墙、北门门楼、63m 风车角塔、兵营堡垒（石质冷灰 + 工业铁 + 氧化铜压顶） */
export const PALETTE_FORTRESS: ArchitecturePalette = {
  plinth: '切制深板岩砖',
  wall: '切制安山岩砖',
  framePillar: '深板岩砖混裂',
  frameBeamX: '工业铁块',
  frameBeamY: '工业铁块',
  trim: '安山机壳',
  accent: '黄铜机壳',
  windowStyle: 'industrial',
};

/** Palette B：水车工坊、锯齿蒸汽厂房、运河动力枢纽（深板岩基座 + 安山机壳/木构 + 裸露铜管与大水车） */
export const PALETTE_FOUNDRY: ArchitecturePalette = {
  plinth: '深板岩砖混裂',
  wall: '切制安山岩砖',
  framePillar: '去皮云杉立柱',
  frameBeamX: '去皮云杉横梁X',
  frameBeamY: '去皮云杉横梁Y',
  trim: '安山机壳',
  accent: '铜机壳',
  windowStyle: 'industrial',
};

/** Palette C：红砖联排商铺、精密黄铜工坊、7-回城报告机械城防指挥室（深板岩脚 + 红砖/深橡木构 + 黄铜 + 装饰铁窗） */
export const PALETTE_GUILD: ArchitecturePalette = {
  plinth: '切制深板岩砖',
  wall: '砖块',
  framePillar: '去皮深橡立柱',
  frameBeamX: '去皮深橡横梁X',
  frameBeamY: '去皮深橡横梁Y',
  trim: '深橡木板',
  accent: '黄铜机壳',
  windowStyle: 'ornate',
};

// ---------- 二、确定性坐标散列与四阶氧化铜瓦自然渐变 ----------

/** 纯整数坐标确定性哈希 → [0, 1)（与渲染器片元哈希同源风格，不依赖全局状态） */
export const cellHash01 = (x: number, y: number, z: number, seed = 0): number => {
  let h = Math.imul((x + 4096) ^ seed, 73856093) ^ Math.imul(y + 4096, 19349663) ^ Math.imul(z + 4096, 83492791);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

const COPPER_SHINGLE_STAGES: readonly MechBlockName[] = ['铜瓦', '斑驳铜瓦', '锈蚀铜瓦', '氧化铜瓦'];
const COPPER_TILE_STAGES: readonly MechBlockName[] = ['铜瓦顶砖', '斑驳铜顶砖', '锈蚀铜顶砖', '氧化铜顶砖'];

/**
 * 沿屋檐 (t=0) 到屋脊 (t=1) 的自然四阶氧化铜瓦选择（带轻微确定性抖动，杜绝机械斑马条纹）。
 * @param t01 归一化高度/老化程度 [0, 1]，0 为鲜铜檐口，1 为青绿氧化屋脊
 */
export const pickCopperStage = (
  t01: number,
  x: number,
  y: number,
  z: number,
  seed = 101,
  variant: 'shingles' | 'tiles' = 'shingles',
): MechBlockName => {
  const jitter = (cellHash01(x, y, z, seed) - 0.5) * 0.42;
  const u = clamp01(t01 + jitter);
  const idx = Math.min(3, Math.floor(u * 4));
  return (variant === 'shingles' ? COPPER_SHINGLE_STAGES : COPPER_TILE_STAGES)[idx]!;
};

// ---------- 三、齿轮啮合与机械传动链工具 ----------

/**
 * 物理啮合齿轮的从动转速（自动反向，满足大齿轮 16 齿 ↔ 小齿轮 8 齿的 2:1 变速比）。
 * 同尺寸齿轮啮合传 driverTeeth = drivenTeeth（如 8, 8）则仅反向等速。
 */
export const meshedRpm = (driverRpm: number, driverTeeth: number, drivenTeeth: number): number =>
  (-driverRpm * driverTeeth) / drivenTeeth;

/**
 * 物理啮合齿轮的从动相位（使从动轮齿尖准确落入主动轮齿谷，不穿齿）。
 */
export const meshedPhase = (driverPhase: number, drivenTeeth: number): number =>
  -driverPhase + Math.PI / drivenTeeth;

export type ShaftRunOptions = {
  from: V3;
  to: V3;
  axis: Axis;
  rpm: number;
  phase?: number;
  /** 每隔多少格在轴外加一个安山机壳/齿轮箱支架（0 = 不加，默认 6） */
  bracketEvery?: number;
  bracketPart?: MechPartName;
  /** 沿途挂小齿轮的步进下标列表（从 0 开始） */
  cogIndices?: readonly number[];
  /** 沿途挂大齿轮的步进下标列表（从 0 开始） */
  largeCogIndices?: readonly number[];
  network?: string;
};

/** 沿 X / Y / Z 轴拉一条完整实转传动杆，自动挂支架与啮合齿轮 */
export const addShaftRun = (b: MechBuilder, opts: ShaftRunOptions): void => {
  const { from, to, axis, rpm, phase = 0, bracketEvery = 6, bracketPart = '安山机壳', cogIndices = [], largeCogIndices = [], network } = opts;
  const cogSet = new Set(cogIndices);
  const largeSet = new Set(largeCogIndices);
  const axisIdx = axis === 'x' ? 0 : axis === 'y' ? 1 : 2;
  const start = Math.round(Math.min(from[axisIdx], to[axisIdx]));
  const end = Math.round(Math.max(from[axisIdx], to[axisIdx]));
  for (let v = start; v <= end; v++) {
    const step = v - start;
    const x = axis === 'x' ? v : from[0];
    const y = axis === 'y' ? v : from[1];
    const z = axis === 'z' ? v : from[2];
    if (largeSet.has(step)) {
      b.spinner({ part: '大齿轮', x, y, z, axis, rpm, phase, network });
    } else if (cogSet.has(step)) {
      b.spinner({ part: '齿轮', x, y, z, axis, rpm, phase, network });
    } else {
      b.spinner({ part: '传动杆', x, y, z, axis, rpm, phase, network });
    }
    if (bracketEvery > 0 && step > 0 && step < end - start && step % bracketEvery === 0 && !largeSet.has(step) && !cogSet.has(step)) {
      b.model(bracketPart, x, y, z);
    }
  }
};

export type GearPairOptions = {
  x: number;
  y: number;
  z: number;
  axis: Axis;
  /** 从动轮相对主动轮的垂直偏移（如沿 Z+1、X+1 等） */
  offset: V3;
  driverSize?: 'small' | 'large';
  drivenSize?: 'small' | 'large';
  rpm: number;
  phase?: number;
  network?: string;
};

/** 放一对物理啮合齿轮（自动算反向转速与错半齿相位） */
export const addGearPair = (
  b: MechBuilder,
  opts: GearPairOptions,
): { drivenRpm: number; drivenPhase: number } => {
  const { x, y, z, axis, offset, driverSize = 'large', drivenSize = 'small', rpm, phase = 0, network } = opts;
  const t1 = driverSize === 'large' ? 16 : 8;
  const t2 = drivenSize === 'large' ? 16 : 8;
  const drivenRpm = meshedRpm(rpm, t1, t2);
  const drivenPhase = meshedPhase(phase, t2);
  b.spinner({ part: driverSize === 'large' ? '大齿轮' : '齿轮', x, y, z, axis, rpm, phase, network });
  b.spinner({
    part: drivenSize === 'large' ? '大齿轮' : '齿轮',
    x: x + offset[0],
    y: y + offset[1],
    z: z + offset[2],
    axis,
    rpm: drivenRpm,
    phase: drivenPhase,
    network,
  });
  return { drivenRpm, drivenPhase };
};

export type ChainConveyorZipOptions = {
  from: V3;
  to: V3;
  rpm: number;
  phase?: number;
  sag?: number;
  /** 沿线自动均布的悬挂纸板箱数量（默认 3） */
  packageCount?: number;
  /** 是否在两端下方加金属桁架吊柱到指定支撑高度 supportZ（不传则不加柱） */
  supportTopZ?: number;
  network?: string;
};

/** 一键架设 Create 6.0 高空链式滑索（两端真 OBJ 链轮座 + 双链条 + 滑动纸箱 + 可选吊装桁架柱） */
export const addChainConveyorZip = (b: MechBuilder, opts: ChainConveyorZipOptions): void => {
  const { from, to, rpm, phase = 0, sag = 0.35, packageCount = 3, supportTopZ, network } = opts;
  const packages: ZipPackageSpec[] = [];
  for (let i = 0; i < packageCount; i++) {
    packages.push({
      part: i % 2 === 0 ? '捆扎纸箱' : '纸箱',
      offset: (i + 0.35) / Math.max(1, packageCount),
      dropZ: 0.9,
      scale: 0.72,
    });
  }
  b.zipLine({ from, to, rpm, phase, sag, packages, withPulleys: true, network });
  if (supportTopZ !== undefined) {
    for (const pt of [from, to]) {
      const zLo = Math.min(Math.round(pt[2]) + 1, Math.round(supportTopZ));
      const zHi = Math.max(Math.round(pt[2]) + 1, Math.round(supportTopZ));
      for (let z = zLo; z <= zHi; z++) {
        b.model('金属桁架柱', Math.round(pt[0]), Math.round(pt[1]), z);
      }
    }
  }
};

// ---------- 四、建筑原语（铜瓦人字顶、锯齿厂房顶、3 格退台立面、桁架天桥、蒸汽锅炉、烟囱） ----------

export type CopperGableRoofOptions = {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  baseZ: number;
  /** 屋脊走向：'x' 表示屋脊沿东西、坡面朝南北；'y' 表示屋脊沿南北、坡面朝东西 */
  ridgeAxis: 'x' | 'y';
  /** 出檐格数（默认 1） */
  overhang?: number;
  /** 山墙填充材质（默认切制安山岩砖） */
  gableWall?: MechBlockName;
  /** 屋脊压顶材质（默认深板岩瓦） */
  ridgeCap?: MechBlockName;
  /** 铜瓦类型（默认 shingles） */
  variant?: 'shingles' | 'tiles';
  /** 整体氧化偏移 [0..0.5]（默认 0.08，越大越偏青绿） */
  agingBias?: number;
  seed?: number;
};

/** 建一座四阶氧化铜瓦双坡人字屋顶（带楼梯斜坡、出檐、山墙封口和屋脊压顶） */
export const buildCopperGableRoof = (b: MechBuilder, opts: CopperGableRoofOptions): number => {
  const {
    x0,
    y0,
    x1,
    y1,
    baseZ,
    ridgeAxis,
    overhang = 1,
    gableWall = '切制安山岩砖',
    ridgeCap = '深板岩瓦',
    variant = 'shingles',
    agingBias = 0.08,
    seed = 2026,
  } = opts;
  const span = ridgeAxis === 'x' ? y1 - y0 : x1 - x0;
  const steps = Math.max(1, Math.floor((span + 1) / 2));

  for (let s = 0; s < steps; s++) {
    const z = baseZ + s;
    const t01 = clamp01((steps > 1 ? s / (steps - 1) : 1) * 0.88 + agingBias);
    if (ridgeAxis === 'x') {
      const ySouth = y0 - overhang + s;
      const yNorth = y1 - 1 + overhang - s;
      for (let x = x0 - overhang; x < x1 + overhang; x++) {
        const isEdge = x === x0 - overhang || x === x1 + overhang - 1;
        const cSouth = isEdge ? ridgeCap : pickCopperStage(t01, x, ySouth, z, seed, variant);
        const cNorth = isEdge ? ridgeCap : pickCopperStage(t01, x, yNorth, z, seed, variant);
        b.set(x, ySouth, z, cSouth, 'stairNorth');
        if (yNorth > ySouth) b.set(x, yNorth, z, cNorth, 'stairSouth');
        else b.set(x, ySouth, z, ridgeCap, 'slabBottom');
      }
      // 东西两侧山墙封实
      if (yNorth - ySouth >= 2) {
        b.fill(x0, ySouth + 1, z, x0 + 1, yNorth, z + 1, gableWall);
        b.fill(x1 - 1, ySouth + 1, z, x1, yNorth, z + 1, gableWall);
      }
    } else {
      const xWest = x0 - overhang + s;
      const xEast = x1 - 1 + overhang - s;
      for (let y = y0 - overhang; y < y1 + overhang; y++) {
        const isEdge = y === y0 - overhang || y === y1 + overhang - 1;
        const cWest = isEdge ? ridgeCap : pickCopperStage(t01, xWest, y, z, seed, variant);
        const cEast = isEdge ? ridgeCap : pickCopperStage(t01, xEast, y, z, seed, variant);
        b.set(xWest, y, z, cWest, 'stairEast');
        if (xEast > xWest) b.set(xEast, y, z, cEast, 'stairWest');
        else b.set(xWest, y, z, ridgeCap, 'slabBottom');
      }
      // 南北两侧山墙封实
      if (xEast - xWest >= 2) {
        b.fill(xWest + 1, y0, z, xEast, y0 + 1, z + 1, gableWall);
        b.fill(xWest + 1, y1 - 1, z, xEast, y1, z + 1, gableWall);
      }
    }
  }
  return baseZ + steps;
};

export type SawtoothRoofOptions = {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  baseZ: number;
  /** 单个锯齿跨度（格，典型 6..8） */
  baySpan?: number;
  /** 锯齿沿 X 或 Y 重复 */
  repeatAxis?: 'x' | 'y';
  /** 天窗窗格样式 */
  windowStyle?: ConnectedWindowStyle;
  gableWall?: MechBlockName;
  seed?: number;
};

/** 建一座工业锯齿形蒸汽厂房屋顶（单坡氧化铜瓦 + 连续高窗采光立面） */
export const buildSawtoothRoof = (b: MechBuilder, opts: SawtoothRoofOptions): number => {
  const {
    x0,
    y0,
    x1,
    y1,
    baseZ,
    baySpan = 6,
    repeatAxis = 'y',
    windowStyle = 'industrial',
    gableWall = '切制安山岩砖',
    seed = 3031,
  } = opts;
  const toothH = Math.max(2, Math.min(5, baySpan - 2));
  if (repeatAxis === 'y') {
    for (let by = y0; by < y1 - 2; by += baySpan) {
      const byEnd = Math.min(y1, by + baySpan);
      const span = byEnd - by;
      const h = Math.min(toothH, span - 1);
      // 朝北的竖直天窗立面（放在 byEnd - 1 处）
      const winW = Math.max(1, x1 - x0 - 2);
      if (winW >= 1 && h >= 2) {
        b.window({ x: x0 + 1, y: byEnd - 1, z: baseZ, facing: 'north', width: winW, height: h - 1, style: windowStyle });
      }
      // 东西封山墙 + 铜瓦缓坡向南降落
      for (let step = 0; step < span; step++) {
        const y = by + step;
        const dz = Math.min(h - 1, Math.floor((step * h) / Math.max(1, span - 1)));
        const z = baseZ + dz;
        const t01 = clamp01(dz / Math.max(1, h - 1));
        for (let x = x0; x < x1; x++) {
          b.set(x, y, z, pickCopperStage(t01, x, y, z, seed, 'shingles'), 'stairNorth');
        }
        if (dz > 0) {
          b.fill(x0, y, baseZ, x0 + 1, y + 1, z, gableWall);
          b.fill(x1 - 1, y, baseZ, x1, y + 1, z, gableWall);
        }
      }
    }
  } else {
    for (let bx = x0; bx < x1 - 2; bx += baySpan) {
      const bxEnd = Math.min(x1, bx + baySpan);
      const span = bxEnd - bx;
      const h = Math.min(toothH, span - 1);
      const winW = Math.max(1, y1 - y0 - 2);
      if (winW >= 1 && h >= 2) {
        b.window({ x: bxEnd - 1, y: y0 + 1, z: baseZ, facing: 'east', width: winW, height: h - 1, style: windowStyle });
      }
      for (let step = 0; step < span; step++) {
        const x = bx + step;
        const dz = Math.min(h - 1, Math.floor((step * h) / Math.max(1, span - 1)));
        const z = baseZ + dz;
        const t01 = clamp01(dz / Math.max(1, h - 1));
        for (let y = y0; y < y1; y++) {
          b.set(x, y, z, pickCopperStage(t01, x, y, z, seed, 'shingles'), 'stairEast');
        }
        if (dz > 0) {
          b.fill(x, y0, baseZ, x + 1, y0 + 1, z, gableWall);
          b.fill(x, y1 - 1, baseZ, x + 1, y1, z, gableWall);
        }
      }
    }
  }
  return baseZ + toothH;
};

export type RecessedFacadeOptions = {
  /** 建筑实体外框 [x0, x1)×[y0, y1)×[z0, z1) */
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  z0: number;
  z1: number;
  palette: ArchitecturePalette;
  /** 底层勒脚高度（默认 2） */
  plinthH?: number;
  /** 开间柱距（典型 4 或 5 格，默认 4） */
  baySpan?: number;
  /** 每层楼高（典型 4 或 5 格，默认 4） */
  floorH?: number;
  /** 哪些立面开无缝大窗（默认全部四面） */
  windowFaces?: readonly Cardinal[];
  /** 是否在外墙四角与每开间加外挑 1 格的机械框架柱（默认 true） */
  protrudeFrame?: boolean;
};

/**
 * 建一座带 3 格视觉深度的 Create 建筑主壳体（深板岩勒脚 + 退台主墙 + 外凸柱梁框架 + 自动开无缝连通窗 + 檐口压顶）。
 * 严格约束在 [x0, x1)×[y0, y1)×[z0, z1) 内（protrudeFrame 仅向外多探 1 格柱饰，可按红线关闭）。
 */
export const buildRecessedBuildingShell = (b: MechBuilder, opts: RecessedFacadeOptions): void => {
  const {
    x0,
    y0,
    x1,
    y1,
    z0,
    z1,
    palette,
    plinthH = 2,
    baySpan = 4,
    floorH = 4,
    windowFaces = ['north', 'south', 'east', 'west'],
    protrudeFrame = false,
  } = opts;
  const h = z1 - z0;
  if (x1 - x0 < 5 || y1 - y0 < 5 || h < 4) return;

  // 1. 底层实心勒脚 + 四周外墙（内空，省体素并支持窗洞）
  b.fill(x0, y0, z0, x1, y1, z0 + plinthH, palette.plinth);
  // 南北外墙
  b.fill(x0, y0, z0 + plinthH, x1, y0 + 1, z1, palette.wall);
  b.fill(x0, y1 - 1, z0 + plinthH, x1, y1, z1, palette.wall);
  // 东西外墙
  b.fill(x0, y0 + 1, z0 + plinthH, x0 + 1, y1 - 1, z1, palette.wall);
  b.fill(x1 - 1, y0 + 1, z0 + plinthH, x1, y1 - 1, z1, palette.wall);
  // 顶板封顶防漏光
  b.fill(x0 + 1, y0 + 1, z1 - 1, x1 - 1, y1 - 1, z1, palette.trim);

  // 2. 四角立柱 + 水平腰梁（每 floorH 格一道）
  const corners: readonly [number, number][] = [
    [x0, y0],
    [x1 - 1, y0],
    [x0, y1 - 1],
    [x1 - 1, y1 - 1],
  ];
  for (const [cx, cy] of corners) {
    b.fill(cx, cy, z0, cx + 1, cy + 1, z1, palette.framePillar);
    b.set(cx, cy, z0 + plinthH, palette.accent);
    b.set(cx, cy, z1 - 1, palette.accent);
  }
  for (let fz = z0 + plinthH; fz < z1; fz += floorH) {
    b.fill(x0, y0, fz, x1, y0 + 1, fz + 1, palette.frameBeamX);
    b.fill(x0, y1 - 1, fz, x1, y1, fz + 1, palette.frameBeamX);
    b.fill(x0, y0 + 1, fz, x0 + 1, y1 - 1, fz + 1, palette.frameBeamY);
    b.fill(x1 - 1, y0 + 1, fz, x1, y1 - 1, fz + 1, palette.frameBeamY);
  }
  // 顶檐收头
  b.fill(x0, y0, z1 - 1, x1, y0 + 1, z1, palette.trim);
  b.fill(x0, y1 - 1, z1 - 1, x1, y1, z1, palette.trim);
  b.fill(x0, y0 + 1, z1 - 1, x0 + 1, y1 - 1, z1, palette.trim);
  b.fill(x1 - 1, y0 + 1, z1 - 1, x1, y1 - 1, z1, palette.trim);

  // 3. 开间立柱与无缝连通窗
  const faceSet = new Set(windowFaces);
  const addWallBays = (facing: Cardinal) => {
    const alongX = facing === 'north' || facing === 'south';
    const lo = alongX ? x0 : y0;
    const hi = alongX ? x1 : y1;
    const fixed = facing === 'south' ? y0 : facing === 'north' ? y1 - 1 : facing === 'west' ? x0 : x1 - 1;
    const outDelta = facing === 'south' || facing === 'west' ? -1 : 1;

    for (let c = lo + baySpan; c < hi - 2; c += baySpan) {
      if (alongX) {
        b.fill(c, fixed, z0 + plinthH, c + 1, fixed + 1, z1, palette.framePillar);
        if (protrudeFrame) b.fill(c, fixed + outDelta, z0 + plinthH, c + 1, fixed + outDelta + 1, z1 - 1, palette.framePillar);
      } else {
        b.fill(fixed, c, z0 + plinthH, fixed + 1, c + 1, z1, palette.framePillar);
        if (protrudeFrame) b.fill(fixed + outDelta, c, z0 + plinthH, fixed + outDelta + 1, c + 1, z1 - 1, palette.framePillar);
      }
    }

    if (!faceSet.has(facing)) return;
    for (let fz = z0 + plinthH + 1; fz + 1 < z1 - 1; fz += floorH) {
      const winH = Math.min(floorH - 2, z1 - 1 - fz);
      if (winH < 1) continue;
      for (let bStart = lo + 1; bStart < hi - 2; bStart += baySpan) {
        const bEnd = Math.min(hi - 1, bStart + baySpan - 1);
        const winW = bEnd - bStart;
        if (winW < 1) continue;
        if (alongX) {
          b.clearBox(bStart, fixed, fz, bEnd, fixed + 1, fz + winH);
          b.window({ x: bStart, y: fixed, z: fz, facing, width: winW, height: winH, style: palette.windowStyle });
        } else {
          b.clearBox(fixed, bStart, fz, fixed + 1, bEnd, fz + winH);
          b.window({ x: fixed, y: bStart, z: fz, facing, width: winW, height: winH, style: palette.windowStyle });
        }
      }
    }
  };

  addWallBays('south');
  addWallBays('north');
  addWallBays('west');
  addWallBays('east');
};

export type GirderBridgeOptions = {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  deckZ: number;
  axis: 'x' | 'y';
  /** 是否在桥底悬吊一根实转主传动杆（默认 true） */
  withShaft?: boolean;
  rpm?: number;
  network?: string;
};

/** 建一座高空工业金属桁架天桥（金属桁架纵梁 + 安山脚手架桥面 + 栏杆 + 吊灯笼 + 可选桥底传动轴） */
export const buildGirderTrussBridge = (b: MechBuilder, opts: GirderBridgeOptions): void => {
  const { x0, y0, x1, y1, deckZ, axis, withShaft = true, rpm = 24, network } = opts;
  const beamPart: MechPartName = axis === 'x' ? '金属桁架X' : '金属桁架Z';
  for (let x = x0; x < x1; x++) {
    for (let y = y0; y < y1; y++) {
      const onEdge = axis === 'x' ? y === y0 || y === y1 - 1 : x === x0 || x === x1 - 1;
      const along = axis === 'x' ? x - x0 : y - y0;
      b.model(onEdge ? beamPart : '安山脚手架', x, y, deckZ);
      if (onEdge) {
        if (mod(along, 4) === 0) {
          b.model('金属桁架柱', x, y, deckZ + 1);
          b.model('金属桁架柱', x, y, deckZ + 2);
          b.model('金属桁架柱', x, y, deckZ + 3);
          b.model(beamPart, x, y, deckZ + 4);
        } else {
          b.model('铁栏杆', x, y, deckZ + 1);
        }
      } else if (mod(along, 6) === 3 && ((axis === 'x' && y === Math.floor((y0 + y1) / 2)) || (axis === 'y' && x === Math.floor((x0 + x1) / 2)))) {
        b.model('吊灯笼', x, y, deckZ + 3);
      }
      if (mod(along, 4) === 0 && !onEdge) {
        b.model(axis === 'x' ? '金属桁架Z' : '金属桁架X', x, y, deckZ + 4);
      }
    }
  }
  if (withShaft) {
    const mid = axis === 'x' ? Math.floor((y0 + y1) / 2) : Math.floor((x0 + x1) / 2);
    addShaftRun(b, {
      from: axis === 'x' ? [x0, mid, deckZ - 1] : [mid, y0, deckZ - 1],
      to: axis === 'x' ? [x1 - 1, mid, deckZ - 1] : [mid, y1 - 1, deckZ - 1],
      axis,
      rpm,
      bracketEvery: 5,
      network,
    });
  }
};

export type SteamBoilerOptions = {
  x: number;
  y: number;
  z: number;
  /** 锅炉水平截面宽度（默认 2×2） */
  size?: 2 | 3;
  height?: number;
  /** 蒸汽引擎朝向（驱动活塞与飞轮的方向） */
  engineFacing?: Cardinal;
  rpm?: number;
  network?: string;
};

/** 建一座 Create 多方块铜蒸汽锅炉（流体储罐阵 + 蒸汽哨 + 蒸汽引擎座 + 往复活塞 + 黄铜飞轮） */
export const buildSteamBoilerUnit = (b: MechBuilder, opts: SteamBoilerOptions): void => {
  const { x, y, z, size = 2, height = 4, engineFacing = 'south', rpm = 48, network } = opts;
  // 底座炉膛（深板岩 + 工业铁）
  b.fill(x, y, z, x + size, y + size, z + 1, '工业铁块');
  // 铜流体储罐主体
  for (let dz = 1; dz <= height; dz++) {
    const tankPart: MechBlockName = dz === 1 ? '流体储罐底' : dz === height ? '流体储罐顶' : dz === 2 ? '流体储罐窗' : '流体储罐中';
    b.fill(x, y, z + dz, x + size, y + size, z + dz + 1, tankPart);
  }
  // 顶置蒸汽哨
  b.model('蒸汽哨', x, y, z + height + 1);
  b.model('蒸汽哨管', x, y, z + height + 2);
  // 侧面蒸汽引擎 + 往复活塞 + 飞轮
  const ex = engineFacing === 'east' ? x + size : engineFacing === 'west' ? x - 1 : x;
  const ey = engineFacing === 'north' ? y + size : engineFacing === 'south' ? y - 1 : y;
  const ez = z + 2;
  const pistonAxis: Axis = engineFacing === 'east' || engineFacing === 'west' ? 'x' : 'y';
  const flyAxis: Axis = pistonAxis === 'x' ? 'y' : 'x';
  const stepX = engineFacing === 'east' ? 1 : engineFacing === 'west' ? -1 : 0;
  const stepY = engineFacing === 'north' ? 1 : engineFacing === 'south' ? -1 : 0;
  b.model('蒸汽引擎座', ex, ey, ez);
  b.piston({ x: ex + stepX, y: ey + stepY, z: ez, axis: pistonAxis, rpm, network });
  b.wheel({ kind: 'flywheel', x: ex + stepX * 2, y: ey + stepY * 2, z: ez, axis: flyAxis, rpm, network });
};

/** 建一根工业砖石烟囱（含深板岩基座、铁箍、收分与顶冠） */
export const buildChimneyStack = (
  b: MechBuilder,
  x: number,
  y: number,
  z0: number,
  height: number,
  body: MechBlockName = '砖块',
): void => {
  b.fill(x, y, z0, x + 2, y + 2, z0 + 2, '切制深板岩砖');
  b.fill(x, y, z0 + 2, x + 2, y + 2, z0 + height - 2, body);
  for (let z = z0 + 4; z < z0 + height - 2; z += 4) {
    b.fill(x, y, z, x + 2, y + 2, z + 1, '工业铁块');
  }
  b.fill(x, y, z0 + height - 2, x + 2, y + 2, z0 + height, '深板岩瓦');
};
