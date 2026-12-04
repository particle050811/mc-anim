// 边城机械动力 Layer 1 贪心体素网格与统一拼装器 MechBuilder（纯模块，不引 react、three、asset:）。
// 面向 480×400 全城性能：使用 Uint16Array 支持最多 65,535 种「材质 × 形状」组合，贪心合并后整座城仅需一个 InstancedMesh。
import {
  createEmptyMechPart,
  type ConnectedWindowSpec,
  type MechBlockName,
  type MechCuboid,
  type MechPartName,
  type MechScenePart,
  type MechShape,
  type ModelCell,
  type ObjStaticSpec,
  type ObjWheelSpec,
  type PistonSpec,
  type SpinBlockSpec,
  type WaterRectSpec,
  type WindmillSpec,
  type ZipLineSpec,
} from './类型.ts';

/** Layer 1 材质到 Create/原版模型部件或全局真实方块状态串的映射规格（图集与模型.ts 在运行时按此表从锁定图集拷出 16×16 贴图块） */
export type MechBlockAtlasDef = {
  name: MechBlockName;
  /** 主部件（提供 X/Y/Top/Bottom 面贴图；若给定 state 则优先从全局真实方块图集采样） */
  part?: MechPartName;
  /** 可选：直接从全局锁定真实方块表（defaultBlockTable + blockAtlas）按方块状态串采样 */
  state?: string;
  /** 原木横放时的贴图旋转方式（不填为直立） */
  logAxis?: 'x' | 'y';
  /** 随机混入的同格风化/裂纹变体（最多 2 种：[部件名或方块状态串, 比例]），在片元着色器里按格坐标哈希切换 */
  variants?: readonly (readonly [MechPartName | `minecraft:${string}` | `create:${string}`, number])[];
};

const def = (
  name: MechBlockName,
  part: MechPartName,
  opts?: { logAxis?: 'x' | 'y'; variants?: readonly (readonly [MechPartName | `minecraft:${string}` | `create:${string}`, number])[] },
): MechBlockAtlasDef => ({ name, part, ...opts });

const stateDef = (
  name: MechBlockName,
  state: `minecraft:${string}` | `create:${string}`,
  opts?: { logAxis?: 'x' | 'y'; variants?: readonly (readonly [MechPartName | `minecraft:${string}` | `create:${string}`, number])[] },
): MechBlockAtlasDef => ({ name, state, ...opts });

/** Layer 1 全部 76 种整格材质定义（顺序即 MechCuboid 的第 7 位 blockIndex） */
export const MECH_BLOCK_DEFS: readonly MechBlockAtlasDef[] = [
  // Create 机壳与金属块
  def('安山机壳', '安山机壳'),
  def('黄铜机壳', '黄铜机壳'),
  def('铜机壳', '铜机壳'),
  def('列车机壳', '列车机壳'),
  def('工业铁块', '工业铁块'),
  def('风化铁块', '风化铁块'),
  def('黄铜块', '黄铜块'),
  def('安山合金块', '安山合金块'),
  // Create 切制石材与城墙石砖
  def('切制安山岩砖', '切制安山岩砖', { variants: [['小安山岩砖', 0.14]] }),
  def('小安山岩砖', '小安山岩砖'),
  def('切制深板岩砖', '切制深板岩砖', { variants: [['裂纹深板岩砖', 0.08]] }),
  def('切制凝灰岩砖', '切制凝灰岩砖'),
  def('深板岩砖', '深板岩砖'),
  def('深板岩砖混裂', '深板岩砖', { variants: [['裂纹深板岩砖', 0.14], ['深板岩瓦', 0.06]] }),
  def('深板岩瓦', '深板岩瓦'),
  def('石砖', '石砖'),
  def('石砖混裂苔', '石砖', { variants: [['裂纹石砖', 0.08], ['苔石砖', 0.06]] }),
  def('圆石', '圆石'),
  def('磨制安山岩', '磨制安山岩'),
  def('安山岩', '安山岩'),
  def('石头', '石头'),
  def('深板岩', '深板岩'),
  def('凝灰岩', '凝灰岩'),
  def('磨制黑石', '磨制黑石'),
  def('黑色混凝土', '黑色混凝土'),
  // Create 四阶氧化铜瓦与铜块
  def('铜瓦', '铜瓦'),
  def('斑驳铜瓦', '斑驳铜瓦'),
  def('锈蚀铜瓦', '锈蚀铜瓦'),
  def('氧化铜瓦', '氧化铜瓦'),
  def('铜瓦顶砖', '铜瓦顶砖'),
  def('斑驳铜顶砖', '斑驳铜顶砖'),
  def('锈蚀铜顶砖', '锈蚀铜顶砖'),
  def('氧化铜顶砖', '氧化铜顶砖'),
  def('铜块', '铜块'),
  def('斑驳铜块', '斑驳铜块'),
  def('锈蚀铜块', '锈蚀铜块'),
  def('氧化铜块', '氧化铜块'),
  // 砖木结构
  def('砖块', '砖块', { variants: [['泥砖', 0.08]] }),
  def('泥砖', '泥砖'),
  stateDef('夯泥', 'minecraft:packed_mud'),
  def('平滑石头', '平滑石头'),
  def('平滑石台阶面', '平滑石台阶'),
  stateDef('平滑砂岩', 'minecraft:smooth_sandstone'),
  def('云杉木板', '云杉木板'),
  def('深橡木板', '深橡木板'),
  stateDef('橡木木板', 'minecraft:oak_planks'),
  stateDef('白桦木板', 'minecraft:birch_planks'),
  def('去皮云杉立柱', '去皮云杉立柱'),
  def('去皮云杉横梁X', '去皮云杉立柱', { logAxis: 'x' }),
  def('去皮云杉横梁Y', '去皮云杉立柱', { logAxis: 'y' }),
  def('去皮深橡立柱', '去皮深橡立柱'),
  def('去皮深橡横梁X', '去皮深橡立柱', { logAxis: 'x' }),
  def('去皮深橡横梁Y', '去皮深橡立柱', { logAxis: 'y' }),
  def('深橡原木', '深橡原木'),
  def('橡木原木', '橡木原木'),
  def('去皮橡木原木', '去皮橡木原木'),
  def('方解石', '方解石'),
  def('白色陶瓦', '白色陶瓦'),
  stateDef('陶瓦', 'minecraft:terracotta'),
  stateDef('浅灰陶瓦', 'minecraft:light_gray_terracotta'),
  stateDef('褐色陶瓦', 'minecraft:brown_terracotta'),
  stateDef('红色陶瓦', 'minecraft:red_terracotta'),
  // 民居与工坊天然石材（花岗岩/闪长岩/石灰岩/滴水石/凝灰岩/火山渣/深板岩瓦，绝不浪费安山岩盖民房）
  stateDef('花岗岩', 'minecraft:granite'),
  stateDef('磨制花岗岩', 'minecraft:polished_granite'),
  stateDef('切制花岗岩', 'create:cut_granite'),
  stateDef('切制花岗岩砖', 'create:cut_granite_bricks', { variants: [['create:small_granite_bricks', 0.14]] }),
  stateDef('小花岗岩砖', 'create:small_granite_bricks'),
  stateDef('磨制切制花岗岩', 'create:polished_cut_granite'),
  stateDef('闪长岩', 'minecraft:diorite'),
  stateDef('磨制闪长岩', 'minecraft:polished_diorite'),
  stateDef('切制闪长岩砖', 'create:cut_diorite_bricks', { variants: [['create:small_diorite_bricks', 0.12]] }),
  stateDef('切制石灰岩砖', 'create:cut_limestone_bricks', { variants: [['create:small_limestone_bricks', 0.12]] }),
  stateDef('切制滴水石砖', 'create:cut_dripstone_bricks', { variants: [['create:small_dripstone_bricks', 0.12]] }),
  stateDef('小凝灰岩砖', 'create:small_tuff_bricks'),
  stateDef('切制火山渣砖', 'create:cut_scoria_bricks', { variants: [['create:small_scoria_bricks', 0.14]] }),
  stateDef('切制赭石砖', 'create:cut_ochrum_bricks', { variants: [['create:small_ochrum_bricks', 0.12]] }),
  stateDef('切制方解石砖', 'create:cut_calcite_bricks'),
  stateDef('裂纹深板岩瓦', 'minecraft:cracked_deepslate_tiles'),
  stateDef('深板岩圆石', 'minecraft:cobbled_deepslate'),
  stateDef('磨制深板岩', 'minecraft:polished_deepslate'),
  // 功能整格块与装饰面
  def('翻牌屏', '翻牌屏'),
  def('流体储罐单', '流体储罐单'),
  def('流体储罐中', '流体储罐中'),
  def('流体储罐顶', '流体储罐顶'),
  def('流体储罐底', '流体储罐底'),
  def('流体储罐窗', '流体储罐窗'),
  def('木桶', '木桶'),
  def('书架', '书架'),
  def('齿轮箱', '齿轮箱'),
  def('装饰铁窗整块', '装饰铁窗'),
  def('工业铁窗整块', '工业铁窗'),
  def('深橡木窗整块', '深橡木窗'),
  def('白帆块', '白帆'),
  // 街区绿地/旗帜/地层
  def('草方块', '草方块'),
  def('泥土', '泥土'),
  def('砂土', '砂土'),
  def('砂砾', '砂砾'),
  def('橡树叶', '橡树叶'),
  def('白色羊毛', '白色羊毛'),
  def('蓝色羊毛', '蓝色羊毛'),
  def('黄色羊毛', '黄色羊毛'),
  def('红色羊毛', '红色羊毛'),
  def('橙色羊毛', '橙色羊毛'),
];

const MECH_BLOCK_INDEX = new Map<MechBlockName, number>(MECH_BLOCK_DEFS.map((d, i) => [d.name, i]));

export const mechBlockIndex = (name: MechBlockName): number => {
  const idx = MECH_BLOCK_INDEX.get(name);
  if (idx === undefined) throw new Error(`机械动力 Layer 1 未知方块「${name}」`);
  return idx;
};

const MECH_SHAPES: readonly MechShape[] = [
  'full',
  'slabBottom',
  'slabTop',
  'stairNorth',
  'stairSouth',
  'stairEast',
  'stairWest',
  'invStairNorth',
  'invStairSouth',
  'invStairEast',
  'invStairWest',
];
const SHAPE_INDEX = new Map<MechShape, number>(MECH_SHAPES.map((s, i) => [s, i]));
const SHAPE_COUNT = MECH_SHAPES.length;

/** 把 (blockName, shape) 编码成 Uint16 格子值（0 = 空气） */
export const encodeMechCell = (block: MechBlockName, shape: MechShape = 'full'): number =>
  1 + mechBlockIndex(block) * SHAPE_COUNT + SHAPE_INDEX.get(shape)!;

const decodeMechCell = (code: number): { blockIdx: number; shape: MechShape } => {
  const raw = code - 1;
  return { blockIdx: Math.floor(raw / SHAPE_COUNT), shape: MECH_SHAPES[raw % SHAPE_COUNT]! };
};

/** 3D 机械动力体素网格（坐标范围 [x0, x1)×[y0, y1)×[z0, z1)，支持负 z 或自定义局部盒） */
export class MechVoxelGrid {
  readonly x0: number;
  readonly y0: number;
  readonly z0: number;
  readonly nx: number;
  readonly ny: number;
  readonly nz: number;
  readonly cells: Uint16Array;

  constructor(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) {
    this.x0 = x0;
    this.y0 = y0;
    this.z0 = z0;
    this.nx = x1 - x0;
    this.ny = y1 - y0;
    this.nz = z1 - z0;
    this.cells = new Uint16Array(this.nx * this.ny * this.nz);
  }

  private indexOf(x: number, y: number, z: number): number {
    const i = x - this.x0;
    const j = y - this.y0;
    const k = z - this.z0;
    if (i < 0 || j < 0 || k < 0 || i >= this.nx || j >= this.ny || k >= this.nz) return -1;
    return (k * this.ny + j) * this.nx + i;
  }

  get(x: number, y: number, z: number): number {
    const idx = this.indexOf(x, y, z);
    return idx < 0 ? 0 : this.cells[idx]!;
  }

  set(x: number, y: number, z: number, block: MechBlockName, shape: MechShape = 'full'): void {
    const idx = this.indexOf(x, y, z);
    if (idx >= 0) this.cells[idx] = encodeMechCell(block, shape);
  }

  /** 仅在空气处放置（防止屋檐/装饰覆盖已有承重墙） */
  put(x: number, y: number, z: number, block: MechBlockName, shape: MechShape = 'full'): void {
    const idx = this.indexOf(x, y, z);
    if (idx >= 0 && this.cells[idx] === 0) this.cells[idx] = encodeMechCell(block, shape);
  }

  clear(x: number, y: number, z: number): void {
    const idx = this.indexOf(x, y, z);
    if (idx >= 0) this.cells[idx] = 0;
  }

  /** 填满 [x0, x1)×[y0, y1)×[z0, z1) */
  fill(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, block: MechBlockName, shape: MechShape = 'full'): void {
    const code = encodeMechCell(block, shape);
    const ix0 = Math.max(0, x0 - this.x0);
    const ix1 = Math.min(this.nx, x1 - this.x0);
    const iy0 = Math.max(0, y0 - this.y0);
    const iy1 = Math.min(this.ny, y1 - this.y0);
    const iz0 = Math.max(0, z0 - this.z0);
    const iz1 = Math.min(this.nz, z1 - this.z0);
    for (let k = iz0; k < iz1; k++) {
      const zOff = k * this.ny;
      for (let j = iy0; j < iy1; j++) {
        const row = (zOff + j) * this.nx;
        this.cells.fill(code, row + ix0, row + ix1);
      }
    }
  }

  /** 挖空 [x0, x1)×[y0, y1)×[z0, z1)（用于开门洞、窗洞、运河槽、竖井口） */
  clearBox(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): void {
    const ix0 = Math.max(0, x0 - this.x0);
    const ix1 = Math.min(this.nx, x1 - this.x0);
    const iy0 = Math.max(0, y0 - this.y0);
    const iy1 = Math.min(this.ny, y1 - this.y0);
    const iz0 = Math.max(0, z0 - this.z0);
    const iz1 = Math.min(this.nz, z1 - this.z0);
    for (let k = iz0; k < iz1; k++) {
      const zOff = k * this.ny;
      for (let j = iy0; j < iy1; j++) {
        const row = (zOff + j) * this.nx;
        this.cells.fill(0, row + ix0, row + ix1);
      }
    }
  }
}

const splitMechShape = (
  shape: MechShape,
  x: number,
  y: number,
  z: number,
  sx: number,
  sy: number,
  sz: number,
  blockIdx: number,
): MechCuboid[] => {
  switch (shape) {
    case 'full':
      return [[x, y, z, sx, sy, sz, blockIdx]];
    case 'slabBottom':
      return [[x, y, z, sx, sy, 0.5, blockIdx]];
    case 'slabTop':
      return [[x, y, z + 0.5, sx, sy, 0.5, blockIdx]];
    case 'stairNorth':
      return [[x, y, z, sx, sy, 0.5, blockIdx], [x, y + 0.5, z + 0.5, sx, 0.5, 0.5, blockIdx]];
    case 'stairSouth':
      return [[x, y, z, sx, sy, 0.5, blockIdx], [x, y, z + 0.5, sx, 0.5, 0.5, blockIdx]];
    case 'stairEast':
      return [[x, y, z, sx, sy, 0.5, blockIdx], [x + 0.5, y, z + 0.5, 0.5, sy, 0.5, blockIdx]];
    case 'stairWest':
      return [[x, y, z, sx, sy, 0.5, blockIdx], [x, y, z + 0.5, 0.5, sy, 0.5, blockIdx]];
    case 'invStairNorth':
      return [[x, y, z + 0.5, sx, sy, 0.5, blockIdx], [x, y + 0.5, z, sx, 0.5, 0.5, blockIdx]];
    case 'invStairSouth':
      return [[x, y, z + 0.5, sx, sy, 0.5, blockIdx], [x, y, z, sx, 0.5, 0.5, blockIdx]];
    case 'invStairEast':
      return [[x, y, z + 0.5, sx, sy, 0.5, blockIdx], [x + 0.5, y, z, 0.5, sy, 0.5, blockIdx]];
    case 'invStairWest':
      return [[x, y, z + 0.5, sx, sy, 0.5, blockIdx], [x, y, z, 0.5, sy, 0.5, blockIdx]];
  }
};

/** 贪心合并体素网格为最少数量的长方体（并自动跳过完全被实心块埋死的内芯整块以进一步压减实例数） */
export const mergeMechCuboids = (grid: MechVoxelGrid, cullBuried = true): MechCuboid[] => {
  const { nx, ny, nz, cells } = grid;
  const done = new Uint8Array(cells.length);
  const out: MechCuboid[] = [];
  const strideZ = nx * ny;

  // 可选内部埋死体素剔除：6 邻域全都是 full 整块时，内部格不可见，直接标为已处理以减少碎盒
  if (cullBuried && nx > 2 && ny > 2 && nz > 2) {
    const isFull = (code: number) => code !== 0 && (code - 1) % SHAPE_COUNT === 0;
    for (let k = 1; k < nz - 1; k++) {
      const kz = k * strideZ;
      for (let j = 1; j < ny - 1; j++) {
        const row = kz + j * nx;
        for (let i = 1; i < nx - 1; i++) {
          const idx = row + i;
          if (!isFull(cells[idx]!)) continue;
          if (
            isFull(cells[idx - 1]!) &&
            isFull(cells[idx + 1]!) &&
            isFull(cells[idx - nx]!) &&
            isFull(cells[idx + nx]!) &&
            isFull(cells[idx - strideZ]!) &&
            isFull(cells[idx + strideZ]!)
          ) {
            done[idx] = 1;
          }
        }
      }
    }
  }

  const same = (idx: number, code: number) => cells[idx] === code && !done[idx];
  for (let k = 0; k < nz; k++) {
    const kz = k * strideZ;
    for (let j = 0; j < ny; j++) {
      const row = kz + j * nx;
      for (let i = 0; i < nx; i++) {
        const idx0 = row + i;
        const code = cells[idx0]!;
        if (!code || done[idx0]) continue;
        const { blockIdx, shape } = decodeMechCell(code);
        const kind: 'box' | 'slab' | 'rowX' | 'rowY' =
          shape === 'full'
            ? 'box'
            : shape === 'slabBottom' || shape === 'slabTop'
              ? 'slab'
              : shape.endsWith('North') || shape.endsWith('South')
                ? 'rowX'
                : 'rowY';

        let sx = 1;
        if (kind !== 'rowY') while (i + sx < nx && same(idx0 + sx, code)) sx++;

        let sy = 1;
        if (kind === 'box' || kind === 'slab' || kind === 'rowY') {
          growY: while (j + sy < ny) {
            const kr = idx0 + sy * nx;
            for (let dx = 0; dx < sx; dx++) if (!same(kr + dx, code)) break growY;
            sy++;
          }
        }

        let sz = 1;
        if (kind === 'box') {
          growZ: while (k + sz < nz) {
            const kl = idx0 + sz * strideZ;
            for (let dy = 0; dy < sy; dy++) {
              const r = kl + dy * nx;
              for (let dx = 0; dx < sx; dx++) if (!same(r + dx, code)) break growZ;
            }
            sz++;
          }
        }

        for (let dz = 0; dz < sz; dz++) {
          const zOff = idx0 + dz * strideZ;
          for (let dy = 0; dy < sy; dy++) {
            done.fill(1, zOff + dy * nx, zOff + dy * nx + sx);
          }
        }

        const x = grid.x0 + i;
        const y = grid.y0 + j;
        const z = grid.z0 + k;
        for (const box of splitMechShape(shape, x, y, z, sx, sy, sz, blockIdx)) out.push(box);
      }
    }
  }
  return out;
};

/** 供 B1/B2/B3/B6 直接使用的三层建造器：同时管体素网格（Layer 1）与异形/动态机械清单（Layer 2 & 3） */
export class MechBuilder {
  readonly grid: MechVoxelGrid | null;
  private readonly extraCuboids: MechCuboid[] = [];
  readonly models: ModelCell[] = [];
  readonly windows: ConnectedWindowSpec[] = [];
  readonly staticObjs: ObjStaticSpec[] = [];
  readonly spinners: SpinBlockSpec[] = [];
  readonly wheels: ObjWheelSpec[] = [];
  readonly windmills: WindmillSpec[] = [];
  readonly pistons: PistonSpec[] = [];
  readonly zipLines: ZipLineSpec[] = [];
  readonly waters: WaterRectSpec[] = [];

  /** 可传入体素范围 [x0, x1, y0, y1, z0, z1] 启用自动贪心合并；若只推直接长方体和模型可省略 bounds */
  constructor(bounds?: readonly [number, number, number, number, number, number]) {
    this.grid = bounds ? new MechVoxelGrid(bounds[0], bounds[1], bounds[2], bounds[3], bounds[4], bounds[5]) : null;
  }

  /** Layer 1 放单格（有网格时入网格贪心合并，无网格时直接出 1×1×1 长方体） */
  set(x: number, y: number, z: number, block: MechBlockName, shape: MechShape = 'full'): void {
    if (this.grid) {
      this.grid.set(x, y, z, block, shape);
    } else {
      for (const c of splitMechShape(shape, x, y, z, 1, 1, 1, mechBlockIndex(block))) this.extraCuboids.push(c);
    }
  }

  put(x: number, y: number, z: number, block: MechBlockName, shape: MechShape = 'full'): void {
    if (this.grid) this.grid.put(x, y, z, block, shape);
    else this.set(x, y, z, block, shape);
  }

  /** Layer 1 填实心盒 [x0, x1)×[y0, y1)×[z0, z1) */
  fill(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, block: MechBlockName, shape: MechShape = 'full'): void {
    if (x1 <= x0 || y1 <= y0 || z1 <= z0) return;
    if (this.grid) {
      this.grid.fill(x0, y0, z0, x1, y1, z1, block, shape);
    } else if (shape === 'full') {
      this.extraCuboids.push([x0, y0, z0, x1 - x0, y1 - y0, z1 - z0, mechBlockIndex(block)]);
    } else {
      for (let z = z0; z < z1; z++) {
        for (let y = y0; y < y1; y++) {
          for (let x = x0; x < x1; x++) this.set(x, y, z, block, shape);
        }
      }
    }
  }

  /** 直接推一个精确浮点尺寸长方体（适合非整数厚度修饰条或无体素网格时的快速拼装） */
  cuboid(x: number, y: number, z: number, sx: number, sy: number, sz: number, block: MechBlockName): void {
    if (sx <= 0 || sy <= 0 || sz <= 0) return;
    this.extraCuboids.push([x, y, z, sx, sy, sz, mechBlockIndex(block)]);
  }

  clearBox(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): void {
    this.grid?.clearBox(x0, y0, z0, x1, y1, z1);
  }

  /** Layer 2 放一个 Create 非整格或倾斜模型 */
  model(part: MechPartName, x: number, y: number, z: number, opts?: { rx?: number; ry?: number; rz?: number; scale?: number }): void {
    this.models.push(opts ? { part, x, y, z, ...opts } : { part, x, y, z });
  }

  window(spec: ConnectedWindowSpec): void {
    this.windows.push(spec);
  }

  staticObj(spec: ObjStaticSpec): void {
    this.staticObjs.push(spec);
  }

  spinner(spec: SpinBlockSpec): void {
    this.spinners.push(spec);
  }

  wheel(spec: ObjWheelSpec): void {
    this.wheels.push(spec);
  }

  windmill(spec: WindmillSpec): void {
    this.windmills.push(spec);
  }

  piston(spec: PistonSpec): void {
    this.pistons.push(spec);
  }

  zipLine(spec: ZipLineSpec): void {
    this.zipLines.push(spec);
  }

  water(spec: WaterRectSpec): void {
    this.waters.push(spec);
  }

  /** 输出最终合并好的三层场景片 */
  finish(cullBuried = true): MechScenePart {
    const out = createEmptyMechPart();
    if (this.grid) {
      for (const c of mergeMechCuboids(this.grid, cullBuried)) out.cuboids.push(c);
    }
    for (const c of this.extraCuboids) out.cuboids.push(c);
    for (const m of this.models) out.models.push(m);
    for (const w of this.windows) out.windows.push(w);
    for (const o of this.staticObjs) out.staticObjs.push(o);
    for (const s of this.spinners) out.spinners.push(s);
    for (const wh of this.wheels) out.wheels.push(wh);
    for (const wm of this.windmills) out.windmills.push(wm);
    for (const pi of this.pistons) out.pistons.push(pi);
    for (const zl of this.zipLines) out.zipLines.push(zl);
    for (const wa of this.waters) out.waters.push(wa);
    return out;
  }
}
