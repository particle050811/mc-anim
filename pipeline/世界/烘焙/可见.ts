// 地形包「只保真看得见的格子」的安全项（用户 11-14 定目标，11-15 定做进管线）：封腔填实、埋格换石、第 0 级核心边。
// 网格不变，或只少掉封死的腔壁；核心边只换裙边的贴图。格式、解码不变，渲染那边不用知道。原型、抽样实测和取舍见 .agents/memory/决策/0011-地形压缩.md「只保真看得见的格子」。
// 烘焙和转码（转码.ts 的 转码目录）都走这里：训练用的样本、写进包的区段都是变换后的。
//
// 区段是 66×66 列的窗口（核心 64×64 加一圈；格式 4 以前是 34、32），cm[c·nz + k]，c = y·66 + x，k 从下往上。
// 那一圈包里不存（格式 7 起）：核心边要看隔壁，VisibleEnv 现取同级相邻区段的真核心边填进去（fillRing），只用来判，编码时去掉。
// 「整格」只看是不是整格不透明（方块表的 full，网格.ts occlusionMask 第 0 位）；树叶、玻璃、水、花草、半砖都不算。
// 区段最上一层上面当空气，最下一层下面当实心，同 网格.ts。
import type { SectionData, PackageInfo } from '../../../engine/voxel/区段包.ts';
import type { VoxelLib } from '../体素库.ts';
import { toColumnMajor, fromColumnMajor } from './区段编码.ts';
import type { SectionSource, SourceSection } from './区段源.ts';

// 同 engine/voxel/区段.ts 的 paddedSectionCols（pipeline 不静态引 engine 的非纯模块；VisibleEnv 开环境时对一遍）
export const windowEdge = 66;
const sectionCells = windowEdge - 2;

/** 保真范围：游戏 x0, z0, x1, z1（两端都含）。渲染时会挖开、整平导入地形的地方，碰到的区段整块原样保留（世界声明 [[烘焙.保真]]） */
export type PreserveBox = [number, number, number, number];
/** 世界声明给的变换设置；填充 是换进去的整格方块（默认 minecraft:stone，下界没有石头要另写） */
export type VisibleSettings = { fillBlock: string; faithful: PreserveBox[] };
/** 记进 包.json 的 可见：包按它做过变换。保真 排好序，名字不记（改名字不该变包版本） */
export type VisibleRecord = { fill: string; faithful: PreserveBox[] };
export const toRecord = (s: VisibleSettings): VisibleRecord => ({ fill: s.fillBlock, faithful: [...s.faithful].sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2] || a[3] - b[3]) });
/** 记录 a 是不是盖住了 b 的全部保真盒（同填充） */
export const recordCovers = (a: VisibleRecord, b: VisibleRecord) => a.fill === b.fill && b.faithful.every((x) => a.faithful.some((y) => y.join() === x.join()));

/** 可改的区段格子：色板可以加项；满[p] = 色板第 p 项是不是整格；石 = 填充方块的色板号。宽：窗口每边几列，不写是 windowEdge（测试拼别的宽度时用） */
export type CellGrid = { id: { L: number; i: number; j: number }; kBottom: number; nz: number; cm: Uint16Array; palette: number[]; fullMask: Uint8Array; stone: number; width?: number };

/** 状态号 → 整格（满）、挡面掩码（罩：1 整格、2 树叶、4 水这一层，网格.ts 只拿它剔核心边的面） */
const stateTable = (voxelLib: VoxelLib, info: Pick<PackageInfo, 'state' | 'biome'>) => {
  const value = voxelLib.sectionPack.buildPackTables(info).value, { full, leaf, layer } = voxelLib.blockTable.blockProps;
  const fullMask = Uint8Array.from(info.state, (_, s) => full[value[s]!]!);
  const occlusion = Uint8Array.from(info.state, (_, s) => { const v = value[s]!; return full[v]! | (leaf[v]! << 1) | (layer[v] === 3 ? 4 : 0); });
  return { fullMask, occlusion };
};

export const toGrid = (d: SectionData, stateFullMask: Uint8Array, fillId: number): CellGrid => {
  const palette = Array.from(d.palette);
  let stone = -1;
  for (let p = 1; p < palette.length / 2; p++) if (palette[2 * p] === fillId && palette[2 * p + 1] === 65535) { stone = p; break; }
  if (stone < 0) { stone = palette.length / 2; palette.push(fillId, 65535); }
  const fullMask = new Uint8Array(palette.length / 2);
  for (let p = 1; p < fullMask.length; p++) fullMask[p] = stateFullMask[palette[2 * p]!]!;
  return { id: { L: d.L, i: d.i, j: d.j }, kBottom: d.kBottom, nz: d.nz, cm: toColumnMajor(d), palette, fullMask, stone };
};
export const copyGrid = (g: CellGrid): CellGrid => ({ ...g, cm: g.cm.slice() });

/** 格子 → SectionData（色板重排见 区段编码.ts 的 fromColumnMajor） */
export const makeSection = (g: CellGrid): SectionData => fromColumnMajor(g.id, g.kBottom, g.nz, g.cm, g.palette, (g.width ?? windowEdge) ** 2);

/** 埋格换石：整格、六个邻格也都整格的换成填充方块。只动第 2～63 列（第 1、64 列是核心的边，网格给它们出裙边，另由核心边那一项管；第 0、65 列是隔壁的）。邻格都按没换之前判，换完仍是整格，先后无关。返回换了几格 */
export const replaceBuriedWithStone = (g: CellGrid): number => {
  const { nz, cm, fullMask, stone } = g, edge = g.width ?? windowEdge, rowStride = edge * nz;
  let changed = 0;
  for (let y = 2; y <= edge - 3; y++) for (let x = 2; x <= edge - 3; x++) {
    const base = (y * edge + x) * nz;
    for (let k = 0; k < nz - 1; k++) {
      const at = base + k, p = cm[at]!;
      if (p === stone || !fullMask[p] || !fullMask[cm[at + 1]!] || (k > 0 && !fullMask[cm[at - 1]!])) continue;
      if (!fullMask[cm[at - nz]!] || !fullMask[cm[at + nz]!] || !fullMask[cm[at - rowStride]!] || !fullMask[cm[at + rowStride]!]) continue;
      // 两种方块都挡光，邻格只查 fullMask，可以当场替换，无需存下整片地下的下标。
      cm[at] = stone;
      changed++;
    }
  }
  return changed;
};

/** 和露天连通的非整格（空气、水、树叶、花草、半砖……）：六邻连通，不设最小口径（1 格的口也算通）。
 *  种子：最上一层的非整格；离窗口边不到 种子圈 列的非整格（窗口外不知道，当连通） */
export const openAirConnected = (g: CellGrid, seedRing: number): Uint8Array => {
  const { nz, cm, fullMask } = g, edge = g.width ?? windowEdge, colCount = edge * edge, rowStride = edge * nz;
  const open = new Uint8Array(cm.length);
  if (!nz) return open;
  // 同一列连续的非整格必然相通。每次从一个入口向上下扩到底，留下 [起, 止) 去找相邻四列同高度的入口。
  // 没有按高度合并隔着地板的两层，一格宽的竖井、横洞仍按六邻连通。栈按待查的列段增长。
  const stack: number[] = [];
  const visit = (start: number, end: number) => {
    for (let at = start; at < end; at++) {
      if (open[at] || fullMask[cm[at]!]) continue;
      const bottom = at - at % nz, top = bottom + nz;
      let lo = at;
      while (lo > bottom && !fullMask[cm[lo - 1]!]) lo--;
      while (at + 1 < top && !fullMask[cm[at + 1]!]) at++;
      open.fill(1, lo, at + 1);
      stack.push(lo, at + 1);
    }
  };
  for (let c = 0; c < colCount; c++) {
    const x = c % edge, y = (c - x) / edge, end = (c + 1) * nz;
    const side = x < seedRing || y < seedRing || x >= edge - seedRing || y >= edge - seedRing;
    visit(end - (side ? nz : 1), end);
  }
  while (stack.length) {
    const end = stack.pop()!, start = stack.pop()!, col = Math.floor(start / nz), x = col % edge;
    if (x > 0) visit(start - nz, end - nz);
    if (x + 1 < edge) visit(start + nz, end + nz);
    if (col >= edge) visit(start - rowStride, end - rowStride);
    if (col < colCount - edge) visit(start + rowStride, end + rowStride);
  }
  return open;
};

/** 封腔填实：不和露天连通的非整格填成填充方块。碰到核心的边（第 1、64 列）或那一圈就当连通（跨区段不判，见 0011），所以填的都在第 2～63 列。返回填掉的格（下标） */
export const fillSealedCavity = (g: CellGrid): Int32Array => {
  const { cm, fullMask, stone } = g, openMask = openAirConnected(g, 2), filled: number[] = [];
  for (let at = 0; at < cm.length; at++) if (!fullMask[cm[at]!] && !openMask[at]) filled.push(at);
  for (const at of filled) cm[at] = stone;
  return Int32Array.from(filled);
};

/** 核心边（第 1、64 列）上六面被埋的整格换填充方块：网格只给它出朝外的裙边面（邻段这一帧同级在画时不画），换了以后裙边贴图变成填充方块、并得更大。
 *  朝外那一格看 g 的第 0、65 列，调用方先填上隔壁的真核心边（fillRing）。
 *  有邻 = [+x, −x, +y, −y] 那一侧同一级的区段在不在包里，不在的那一侧（包的边）不动。
 *  可挡(x, y, k, 侧)：邻段换粗一级画时，这块裙边朝着的那一格整个被粗格挡住（见 可见环境.父格挡）；不给 = 都挡（测试用）。返回换掉的格（下标） */
export const replaceCoreEdgeWithStone = (g: CellGrid, hasNeighbor: readonly boolean[], canBlock?: (x: number, y: number, k: number, side: number) => boolean): Int32Array => {
  const { nz, cm, fullMask, stone } = g, edge = g.width ?? windowEdge, rowStride = edge * nz, changed: number[] = [];
  for (let y = 1; y < edge - 1; y++) for (let x = 1; x < edge - 1; x++) {
    if (x > 1 && x < edge - 2 && y > 1 && y < edge - 2) continue;
    const sides = [];
    if (x === edge - 2) sides.push(0);
    if (x === 1) sides.push(1);
    if (y === edge - 2) sides.push(2);
    if (y === 1) sides.push(3);
    if (sides.some((side) => !hasNeighbor[side])) continue;
    const base = (y * edge + x) * nz;
    height: for (let k = 0; k < nz - 1; k++) {
      const at = base + k, p = cm[at]!;
      if (p === stone || !fullMask[p] || !fullMask[cm[at + 1]!] || (k > 0 && !fullMask[cm[at - 1]!]) || !fullMask[cm[at - nz]!] || !fullMask[cm[at + nz]!] || !fullMask[cm[at - rowStride]!] || !fullMask[cm[at + rowStride]!]) continue;
      if (canBlock) for (const side of sides) if (!canBlock(x, y, k, side)) continue height;
      changed.push(at);
    }
  }
  for (const at of changed) cm[at] = stone;
  return Int32Array.from(changed);
};

export type TransformRecord = { filled: Int32Array; buriedCount: number; 核心边: Int32Array };
/** 三项按这个顺序做（封腔填完的格算整格，再判埋没埋）；原格子不动，返回改后的和记录。g0 的第 0、65 列要先填好隔壁（只有核心边一项看） */
export const applySafety = (g0: CellGrid, hasNeighbor: readonly boolean[], canBlock?: (x: number, y: number, k: number, side: number) => boolean) => {
  const g = copyGrid(g0);
  const filled = fillSealedCavity(g), buriedCount = replaceBuriedWithStone(g);
  const coreEdge = g.id.L === 0 ? replaceCoreEdgeWithStone(g, hasNeighbor, canBlock) : new Int32Array(0);
  return { g, changeRecord: { filled, buriedCount, 核心边: coreEdge } satisfies TransformRecord };
};

/** 同级隔壁区段朝本段那一条核心边（64 列）每格是不是整格；k 按隔壁自己的 k底 */
export type NeighborEdge = { kBottom: number; nz: number; full: Uint8Array };

/** 隔壁区段 d 朝本段的那条核心边：侧 = 隔壁在本段哪一侧（0 +x：取隔壁第 1 列；1 −x：第 64 列；2 +y、3 −y 同理沿 y）。从行程直接取，不展开整段 */
export const neighborEdgeOf = (d: SectionData, side: number, stateFullMask: Uint8Array): NeighborEdge => {
  const nz = d.nz, full = new Uint8Array(sectionCells * nz), fixed = side === 0 || side === 2 ? 1 : sectionCells;
  let r = 0;
  for (let c = 0; c < windowEdge * windowEdge; c++) {
    const x = c % windowEdge, y = (c - x) / windowEdge, n = d.runCounts[c]!;
    const along = side < 2 ? (x === fixed ? y : -1) : y === fixed ? x : -1;
    if (along < 1 || along > sectionCells) { r += n; continue; }
    let z = nz;
    for (const e = r + n; r < e; r++) {
      const p = d.paletteIndex[r]!, z0 = z - d.runLengths[r]!;
      if (p && stateFullMask[d.palette[2 * p]!]) full.fill(1, (along - 1) * nz + z0, (along - 1) * nz + z);
      z = z0;
    }
  }
  return { kBottom: d.kBottom, nz, full };
};

/** 把 g 的第 0、65 列（不含四角）换成同级隔壁的真核心边：整格填填充方块、别的填空气；隔壁 k底 以下当实心（同网格），存的顶以上是空气。
 *  隔壁(侧, Δi, Δj) 给 null（不在包里）的那一侧是空气（核心边那一项本来就不动那一侧） */
export const fillRing = (g: CellGrid, edgeOf: (side: number, di: number, dj: number) => NeighborEdge | null) => {
  const { nz, cm, stone } = g, edge = g.width ?? windowEdge, cells = edge - 2;
  [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([a, b], side) => {
    const e = edgeOf(side, a!, b!);
    for (let t = 1; t <= cells; t++) {
      const x = side === 0 ? edge - 1 : side === 1 ? 0 : t, y = side === 2 ? edge - 1 : side === 3 ? 0 : t, base = (y * edge + x) * nz;
      for (let k = 0; k < nz; k++) {
        const k1 = g.kBottom + k - (e?.kBottom ?? 0);
        cm[base + k] = e && (k1 < 0 || (k1 < e.nz && e.full[(t - 1) * e.nz + k1])) ? stone : 0;
      }
    }
  });
};

type ParentSection = { data: SectionData; starts: Uint32Array };
type ParentColumn = { along: number; kBottom: number; occlusion: Uint8Array };

/** 一个包（变换的源：烘焙的中性表暂存包，或要转的旧包）的变换环境：整包索引（邻段在不在）、保真区段、第 1 级区段（核心边查父格）。
 *  源见 区段源.ts（旧格式拼成现行的 64×64）；读的永远是原样的格子。源由调用方开、关 */
export class VisibleEnv {
  readonly fullMask: Uint8Array;
  readonly occlusion: Uint8Array;
  readonly fillId: number;
  readonly record: VisibleRecord;
  private faithful = new Set<string>();
  private parentCache = new Map<string, ParentSection | null>();
  // 按块逐行转码时，一条边只会被同一个邻居问一次。同一段会从四边和自身反复访问，
  // 只共享变换前的原始行程。每个工人限制字节，避免高山、全高下界让缓存随列高膨胀。
  private originals = new Map<string, { data: SectionData; bytes: number }>();
  private retainedBytes = 0;
  private source: SectionSource;

  constructor(voxelLib: VoxelLib, source: SectionSource, settings: VisibleSettings) {
    this.source = source;
    if (voxelLib.sectionPack.paddedSectionCols !== windowEdge) throw new Error(`可见.ts 的窗口边 ${windowEdge} 和 engine 的区段 ${voxelLib.sectionPack.paddedSectionCols} 列对不上`);
    const info = source.info;
    ({ fullMask: this.fullMask, occlusion: this.occlusion } = stateTable(voxelLib, info));
    this.fillId = info.state.indexOf(settings.fillBlock);
    if (this.fillId < 0) throw new Error(`包的状态表里没有填充方块 ${settings.fillBlock}（世界声明 [烘焙] 填充 换一种这个维度有的整格方块）`);
    if (!this.fullMask[this.fillId]) throw new Error(`填充方块 ${settings.fillBlock} 不是整格不透明`);
    this.record = toRecord(settings);
    // 保真盒碰到的区段（各级，四周多留 2 格）：游戏 (x, z) → 第 0 级的格 (x − ox, oz − 1 − z)，同 导入地形.ts 的 toSceneBox
    const [ox, , oz] = info.origin;
    for (const [x0, z0, x1, z1] of this.record.faithful) {
      const a0 = x0 - ox, a1 = x1 - ox, b0 = oz - 1 - z1, b1 = oz - 1 - z0;
      for (let L = 0; L <= source.coarsestLevel; L++) {
        const s = 2 ** L, w = sectionCells * s;
        for (let j = Math.floor((b0 - 2 * s) / w); j <= Math.floor((b1 + 2 * s) / w); j++)
          for (let i = Math.floor((a0 - 2 * s) / w); i <= Math.floor((a1 + 2 * s) / w); i++) this.faithful.add(`${L}/${i}/${j}`);
      }
    }
  }

  hasSection = (L: number, i: number, j: number) => this.source.has(L, i, j);
  inPreserve = (L: number, i: number, j: number) => this.faithful.has(`${L}/${i}/${j}`);
  get preservedSectionCount() { return [...this.faithful].filter((k) => { const [L, i, j] = k.split('/').map(Number); return this.source.has(L!, i!, j!); }).length; }

  private originalAt(i: number, j: number, read?: () => SectionData): SectionData | null {
    const key = `${i}/${j}`;
    const hit = this.originals.get(key);
    if (hit) {
      this.originals.delete(key);
      this.originals.set(key, hit);
      return hit.data;
    }
    const data = read ? read() : this.source.取(0, i, j);
    if (!data) return null;
    const bytes = data.palette.byteLength + data.runCounts.byteLength + data.paletteIndex.byteLength + data.runLengths.byteLength + (data.seabed?.byteLength ?? 0);
    const limit = 16 * 1024 * 1024;
    if (bytes <= limit) {
      while (this.retainedBytes + bytes > limit) {
        const first = this.originals.keys().next().value!;
        this.retainedBytes -= this.originals.get(first)!.bytes;
        this.originals.delete(first);
      }
      this.originals.set(key, { data, bytes });
      this.retainedBytes += bytes;
    }
    return data;
  }

  readOriginal(section: SourceSection): SectionData {
    const { L, i, j } = section.id;
    return L === 0 ? this.originalAt(i, j, section.取)! : section.取();
  }

  private parent = (i: number, j: number): ParentSection | null => {
    const k = `${i}/${j}`;
    let v = this.parentCache.get(k);
    if (v !== undefined) { this.parentCache.delete(k); this.parentCache.set(k, v); return v; }
    const d = this.source.取(1, i, j);
    v = null;
    if (d) {
      // 裙边只查粗级里的少数几条线。留行程原文和每列起点，不展开整座山。
      const starts = new Uint32Array(d.runCounts.length + 1);
      for (let c = 0; c < d.runCounts.length; c++) starts[c + 1] = starts[c]! + d.runCounts[c]!;
      v = { data: d, starts };
    }
    if (this.parentCache.size >= 256) this.parentCache.delete(this.parentCache.keys().next().value!);
    this.parentCache.set(k, v);
    return v;
  };

  /** 第 0 级区段 (i, j) 的核心边格 (x, y, k) 朝 侧 那一格的裙边：邻段换第 1 级画时，正对着的粗格整格（或树叶，粗级画成实心）就挡住了。
   *  粗格在粗段 k底 以下时粗段不出面，按网格的规矩当实心，要那一列最下面存着的一格是实心才算挡（不然从那个洞看得到，见 决策/0011-实测归档.md 的 507 格）；
   *  没有粗段、粗格高过粗段顶都不算挡 */
  private parentTest = ({ i, j, kBottom }: SectionData) => {
    // 核心边逐列、列内从下到上查。各方向留一列，四角同时查两面也不用反复找粗段。
    const last: ParentColumn[] = [];
    return (x: number, y: number, k: number, side: number) => {
      const along = side < 2 ? y : x;
      let column = last[side];
      if (column?.along !== along) {
        const ax = side === 0 ? windowEdge - 1 : side === 1 ? 0 : x, ay = side === 2 ? windowEdge - 1 : side === 3 ? 0 : y;
        const n = sectionCells, X = Math.floor((n * i + ax - 1) / 2), Y = Math.floor((n * j + ay - 1) / 2);
        const pi = Math.floor(X / n), pj = Math.floor(Y / n), p = this.parent(pi, pj);
        const occlusion = new Uint8Array(p?.data.nz ?? 0);
        if (p) {
          const { data, starts } = p;
          const c = (Y - n * pj + 1) * windowEdge + X - n * pi + 1;
          let top = data.nz;
          for (let r = starts[c]!; r < starts[c + 1]!; r++) {
            const slot = data.paletteIndex[r]!, bottom = top - data.runLengths[r]!;
            if (slot) occlusion.fill(this.occlusion[data.palette[2 * slot]!]!, bottom, top);
            top = bottom;
          }
        }
        last[side] = column = { along, kBottom: p?.data.kBottom ?? 0, occlusion };
      }
      const k1 = Math.max(0, Math.floor((kBottom + k) / 2) - column.kBottom);
      return k1 < column.occlusion.length && (column.occlusion[k1]! & 3) !== 0;
    };
  };

  /** 一个区段的变换。保真范围里的原样；什么都没改也原样（字节不变）。g0 的第 0、65 列是 fillRing 填的隔壁，改后的区段那一圈不存 */
  transform = (d: SectionData): { d: SectionData; changeRecord: TransformRecord | null; g0?: CellGrid; g?: CellGrid } => {
    if (this.inPreserve(d.L, d.i, d.j)) return { d, changeRecord: null };
    const g0 = toGrid(d, this.fullMask, this.fillId);
    if (d.L === 0) fillRing(g0, (side, a, b) => {
      const neighbor = this.originalAt(d.i + a, d.j + b);
      return neighbor && neighborEdgeOf(neighbor, side, this.fullMask);
    });
    const hasNeighbor = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => this.hasSection(d.L, d.i + a!, d.j + b!));
    const { g, changeRecord } = applySafety(g0, hasNeighbor, d.L === 0 ? this.parentTest(d) : undefined);
    if (!changeRecord.filled.length && !changeRecord.buriedCount && !changeRecord.核心边.length) return { d, changeRecord, g0, g };
    // 海底层只记每列最高那块整格的顶：三项都只把埋着的、封死的换成整格，最高的整格不变，原样带上
    return { d: { ...makeSection(g), ...(d.seabed ? { seabed: d.seabed } : {}) }, changeRecord, g0, g };
  };
}
