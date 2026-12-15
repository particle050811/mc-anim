// 格式 3 的逐格预测模型；状态类、条件字面值先验见 .agents/memory/决策/0011-地形压缩.md。
import type { VoxelLib } from '../体素库.ts';
import type { SectionModel } from '../../../engine/voxel/区段模型.ts';
import type { SectionId } from '../../../engine/voxel/区段.ts';
// 内存里区段每边几列，同 engine/voxel/区段.ts 的 paddedSectionCols（pipeline 不静态引 engine 的非纯模块；encodeVerified 对一遍）
const paddedSide = 66;
import type { VoxelGrid } from '../../../engine/voxel/生成.ts';
import type { SectionData } from '../../../engine/voxel/区段包.ts';
/** 区段每边几列：按 runCounts 的长度算（存的是核心 64；内存里 66；转码读格式 3 时是 34，编码规则一样，只差列数） */
export const sideOf = (d: Pick<SectionData, 'runCounts'>) => {
  const side = Math.round(Math.sqrt(d.runCounts.length));
  if (side * side !== d.runCounts.length) throw new Error(`区段的列数 ${d.runCounts.length} 不是平方数`);
  return side;
};
/** 去邻圈：每边去掉最外一列（66 → 64），色板按核心里出现先后重排（列从小到大、列内从上往下），空气固定第 0 项，没用到的丢掉 */
const stripRing = (d: SectionData): SectionData => {
  const side = sideOf(d), core = side - 2;
  const newIds = new Int32Array(d.palette.length / 2).fill(-1), palette = [d.palette[0]!, d.palette[1]!];
  newIds[0] = 0;
  const runCounts = new Uint16Array(core * core), ids = new Uint16Array(d.paletteIndex.length), lengths = new Uint16Array(d.runLengths.length);
  let r = 0, w = 0;
  for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) {
    const n = d.runCounts[y * side + x]!;
    if (x >= 1 && x <= core && y >= 1 && y <= core) {
      for (let e = r + n; r < e; r++) {
        const p = d.paletteIndex[r]!;
        let q = newIds[p]!;
        if (q < 0) { q = newIds[p] = palette.length / 2; palette.push(d.palette[2 * p]!, d.palette[2 * p + 1]!); }
        ids[w] = q; lengths[w++] = d.runLengths[r]!;
      }
      runCounts[(y - 1) * core + x - 1] = n;
    } else r += n;
  }
  let seabed: Uint8Array | undefined;
  if (d.seabed?.some((v) => v)) {
    seabed = new Uint8Array(core * core);
    for (let y = 0; y < core; y++) seabed.set(d.seabed.subarray((y + 1) * side + 1, (y + 1) * side + 1 + core), y * core);
    if (!seabed.some((v) => v)) seabed = undefined;
  }
  return { L: d.L, i: d.i, j: d.j, kBottom: d.kBottom, nz: d.nz, palette: Uint16Array.from(palette), runCounts, paletteIndex: ids.subarray(0, w), runLengths: lengths.subarray(0, w), ...(seabed ? { seabed } : {}) };
};

// 模型表的布局（u16 下标）：p1、p2、p3 各 128 × 3 级，跳 64 × 3 级，整列 9 × 3 级
export const tableLayout = { p1: 0, p2: 384, p3: 768, 跳: 1152, 列: 1344, grandTotal: 1371 } as const;
export const levelOf = (L: number) => (L === 0 ? 0 : L <= 2 ? 1 : 2);

export interface BitSink {
  literal?(u: number, v: number): void;
  /** 概率数组 ps 第 i 项上记一位，返回这一位 */
  bit(ps: Uint16Array, i: number, b: number, state?: number): number;
}

export class RangeEncoder implements BitSink {
  private low = 0;
  private range = 0xffffffff;
  private cache = 0;
  private cacheSize = 1;
  private out: Uint8Array;
  private n = 0;
  constructor(capacityHint: number) {
    this.out = new Uint8Array(capacityHint);
  }
  private writeByte(b: number) {
    if (this.n === this.out.length) {
      const x = new Uint8Array(this.n * 2);
      x.set(this.out);
      this.out = x;
    }
    this.out[this.n++] = b;
  }
  private shift() {
    if (this.low < 0xff000000 || this.low >= 0x100000000) {
      const carry = this.low >= 0x100000000 ? 1 : 0;
      let t = this.cache;
      do {
        this.writeByte((t + carry) & 255);
        t = 255;
      } while (--this.cacheSize);
      this.cache = Math.floor(this.low / 0x1000000) & 255;
    }
    this.cacheSize++;
    this.low = (this.low % 0x1000000) * 256;
  }
  bit(ps: Uint16Array, i: number, b: number, shift = 4) {
    const p = ps[i]!, bound = (this.range >>> 11) * p;
    if (!b) {
      this.range = bound;
      ps[i] = p + ((2048 - p) >> shift);
    } else {
      this.low += bound;
      this.range -= bound;
      ps[i] = p - (p >> shift);
    }
    while (this.range < 0x1000000) {
      this.range *= 256;
      this.shift();
    }
    return b;
  }
  /** 第一个输出字节恒为 0，不存；解码器正好读完剩下的字节（解码器靠这一点查坏数据） */
  finish() {
    for (let i = 0; i < 5; i++) this.shift();
    return this.out.subarray(1, this.n);
  }
}

/** SectionData → 列优先的格子 cm[c·nz + k]，k 从下往上 */
export const toColumnMajor = (d: Pick<SectionData, 'nz' | 'runCounts' | 'paletteIndex' | 'runLengths'>) => {
  const nz = d.nz, columnCount = d.runCounts.length, cm = new Uint16Array(columnCount * nz);
  let r = 0;
  for (let c = 0; c < columnCount; c++) {
    let z = nz;
    for (const end = r + d.runCounts[c]!; r < end; r++) {
      const p = d.paletteIndex[r]!, z0 = z - d.runLengths[r]!;
      if (p) cm.fill(p, c * nz + z0, c * nz + z);
      z = z0;
    }
  }
  return cm;
};

/** 列优先的格子 → SectionData：色板照 写区段.ts 按出现先后重排（列从小到大、列内从上往下），没用到的丢掉，空气固定第 0 项。
 *  色板 是 (状态号, 群系号) 交替的数组；烘出来的区段本来就是这个顺序，所以没改的格子原样回来 */
export const fromColumnMajor = (id: { L: number; i: number; j: number }, kBottom: number, nz: number, cm: Uint16Array, palette: ArrayLike<number>, columnCount: number): SectionData => {
  const newIds = new Int32Array(palette.length / 2).fill(-1), out = [palette[0]!, palette[1]!];
  newIds[0] = 0;
  const runCounts = new Uint16Array(columnCount), runIds: number[] = [], runLengths: number[] = [];
  for (let c = 0; c < columnCount; c++) {
    const r0 = runIds.length;
    // 全高地层和填实后的长列只在换色时查一次色板。不同旧色号各有独立的新号。
    const base = c * nz;
    for (let at = base + nz; at > base;) {
      const end = at, p = cm[--at]!;
      while (at > base && cm[at - 1] === p) at--;
      let q = newIds[p]!;
      if (q < 0) { q = newIds[p] = out.length / 2; out.push(palette[2 * p]!, palette[2 * p + 1]!); }
      runIds.push(q);
      runLengths.push(end - at);
    }
    runCounts[c] = runIds.length - r0;
  }
  return { L: id.L, i: id.i, j: id.j, kBottom, nz, palette: Uint16Array.from(out), runCounts, paletteIndex: Uint16Array.from(runIds), runLengths: Uint16Array.from(runLengths) };
};

// 同色行程可能分几次给出。先合并相邻同色，把色号和下界放在同一个字里，
// 跨列比较、找下一个变色高度都不需要把整座山还原成逐格数组。
const indexColumns = (d: SectionData) => {
  const starts = new Uint32Array(d.runCounts.length + 1), runs = new Uint32Array(d.paletteIndex.length);
  let read = 0, count = 0;
  for (let col = 0; col < d.runCounts.length; col++) {
    let height = d.nz, previous = -1;
    for (const end = read + d.runCounts[col]!; read < end; read++) {
      const value = d.paletteIndex[read]!, length = d.runLengths[read]!;
      if (!length) continue;
      height -= length;
      if (value !== previous) count++;
      runs[count - 1] = (value << 16) | height;
      previous = value;
    }
    if (height !== 0) throw new Error(`区段 ${d.L}/${d.i}/${d.j} 第 ${col} 列行程和区段高度不符`);
    starts[col + 1] = count;
  }
  return { starts, runs };
};

/** 码流顺序同 wasm/区段解码.ts。现行只编 64 列，66、34 给旧格式测试。 */
export const walkModel = (rc: BitSink, d: SectionData, codeTable: Uint16Array) => {
  const { nz, palette, L } = d, sectionSide = sideOf(d);
  const { starts, runs } = indexColumns(d);
  let bits = 1;
  while (1 << bits < palette.length / 2) bits++;
  const probTree = new Uint16Array(1 << bits), l = levelOf(L), ctxOffset = l * 128;
  const { p1: o1, p2: o2, p3: o3, 跳: jumpOffset, 列: colOffset } = tableLayout;
  let lastMiss = 0, prevCol = 2;
  const sameColumn = (a: number, b: number) => {
    let from = starts[a]!, other = starts[b]!;
    const end = starts[a + 1]!;
    if (end - from !== starts[b + 1]! - other) return false;
    while (from < end) if (runs[from++] !== runs[other++]) return false;
    return true;
  };
  for (let c = 0; c < d.runCounts.length; c++) {
    const west = c % sectionSide > 0 ? c - 1 : c - sectionSide;
    const north = c >= sectionSide ? c - sectionSide : west;
    if (west >= 0) {
      const ctx = prevCol + 3 * l;
      if (!rc.bit(codeTable, colOffset + ctx, sameColumn(c, west) ? 0 : 1)) {
        prevCol = 0;
        continue;
      }
      if (north !== west && !rc.bit(codeTable, colOffset + ctx + 9, sameColumn(c, north) ? 0 : 1)) {
        prevCol = 1;
        continue;
      }
      prevCol = 2;
    }
    let westRun = west >= 0 ? starts[west]! : 0, northRun = north >= 0 ? starts[north]! : 0, currentRun = starts[c]!;
    let westBottom = west >= 0 ? nz : 0, northBottom = north >= 0 ? nz : 0;
    let W = 0, N = 0, v = 0, bottom = nz, k = nz - 1, limit = nz;
    while (k >= 0) {
      const isTop = k === nz - 1;
      const westChanged = !isTop && k < westBottom ? 1 : 0;
      const northChanged = !isTop && k < northBottom ? 1 : 0;
      if (k < westBottom) {
        const run = runs[westRun++]!;
        W = run >>> 16;
        westBottom = run & 65535;
      }
      if (k < northBottom) {
        const run = runs[northRun++]!;
        N = run >>> 16;
        northBottom = run & 65535;
      }
      const U = isTop ? W : v;
      if (k < bottom) {
        const run = runs[currentRun++]!;
        v = run >>> 16;
        bottom = run & 65535;
      }
      if (k < limit && U === W && U === N) {
        const m = k - Math.max(westBottom, northBottom) + 1;
        if (m >= 2) {
          const allSame = v === U && bottom <= k - m + 1;
          const bucket = 31 - Math.clz32(m), ctx = (bucket > 7 ? 7 : bucket) | (U === 0 ? 8 : 0) | (lastMiss << 4) | (isTop ? 32 : 0);
          if (!rc.bit(codeTable, jumpOffset + ctx + 64 * l, allSame ? 0 : 1, palette[2 * U]!)) {
            k -= m;
            lastMiss = 0;
            continue;
          }
          limit = k - m + 1;
        }
      }
      const ctx = ctxOffset + (westChanged | (northChanged << 1) | (W === U ? 4 : 0) | (N === U ? 8 : 0) | (W === N ? 16 : 0) | (lastMiss << 5) | (U === 0 ? 64 : 0));
      if (!rc.bit(codeTable, o1 + ctx, v === U ? 0 : 1, palette[2 * U]!)) {
        lastMiss = 0;
        k--;
        continue;
      }
      lastMiss = 1;
      if (W !== U && !rc.bit(codeTable, o2 + ctx, v === W ? 0 : 1, palette[2 * W]!)) {
        k--;
        continue;
      }
      if (N !== U && N !== W && !rc.bit(codeTable, o3 + ctx, v === N ? 0 : 1, palette[2 * N]!)) {
        k--;
        continue;
      }
      rc.literal?.(U, v);
      let n = 1;
      for (let i = bits - 1; i >= 0; i--) n = (n << 1) | rc.bit(probTree, n, (v >> i) & 1, U);
      k--;
    }
  }
};


/**
 * 海底层（engine/voxel/区段包.ts「海底层」）的编码半边，解码半边是 engine/voxel/区段解码.ts 的 decodeSeabed，两边逐条对应，改一边必须改另一边并升格式版本。
 * 逐列（y 先 x 后）记 v（0～15）：a = 左边一列（行首取上边，第 0 列取 0），b = 上边一列（第 0 行取 a）。
 * 先记「v = a」一位，上下文 (a ≠ 0) + 2·(b = a)；不是、且 b ≠ a，再记「v = b」一位，上下文 (a ≠ 0)；都不是，记 v 的 4 位二叉树，上下文 (a ≠ 0)。
 * 概率 11 位、初值一半、按 1/16 更新，每个区段从头来。陆地一片 0、海里挨着的列常一样，大多只花一位
 */
const encodeSeabed = (values: Uint8Array, side: number): Uint8Array => {
  if (values.length !== side * side) throw new Error(`海底层 ${values.length} 个，要 ${side}×${side}`);
  const rc = new RangeEncoder(1024), same = new Uint16Array(4).fill(1024), above = new Uint16Array(2).fill(1024), tree = new Uint16Array(32).fill(1024);
  for (let c = 0; c < values.length; c++) {
    const v = values[c]!;
    if (v > 15) throw new Error(`海底层第 ${c} 列是 ${v}，只能 0～15`);
    const x = c % side, a = x ? values[c - 1]! : c >= side ? values[c - side]! : 0, b = c >= side ? values[c - side]! : a, nonzero = a ? 1 : 0;
    if (rc.bit(same, nonzero + (b === a ? 2 : 0), v === a ? 1 : 0, 4)) continue;
    if (b !== a && rc.bit(above, nonzero, v === b ? 1 : 0, 4)) continue;
    let node = 1;
    for (let n = 3; n >= 0; n--) {
      const bit = (v >> n) & 1;
      rc.bit(tree, nonzero * 16 + node, bit, 4);
      node = node * 2 + bit;
    }
  }
  return rc.finish();
};

/** 写进包的区段：66 列的先去邻圈，只存核心（engine/voxel/区段包.ts「邻圈」） */
export const encodeSection = (d: SectionData, sectionModel: SectionModel): Uint8Array => encodeColumns(coreOf(d), sectionModel);

/** 按给的列数原样编（现行只编核心，见 encodeSection；66、34 列只给测试造旧格式）。同一模型和格子生成相同的字节；区段之间不共享自适应状态，支持独立 Range 解码。
 *  带海底层（d.seabed 有不是 0 的）的 nz 置最高位、末尾接海底层 */
export const encodeColumns = (d: SectionData, sectionModel: SectionModel): Uint8Array => {
  const P = d.palette.length / 2;
  if (d.nz > 0x7fff || P < 1 || P > 0xffff || d.kBottom < -0x8000 || d.kBottom > 0x7fff) throw new Error(`区段放不进格式：nz ${d.nz}、色板 ${P} 项、kBottom ${d.kBottom}`);
  const ps = new Uint16Array(1371), probs = sectionModel.init.slice();
  const { tree, n } = initTree(d.palette, sectionModel), rc = new RangeEncoder(4096);
  walkModel({ bit(p, i, b, s = 0) {
    const lit = p !== ps;
    const idx = lit ? sectionModel.map[d.palette[2 * s]!]! * n + i : (i < 1344 ? sectionModel.map[s]! * 1371 : 0) + i;
    return rc.bit(lit ? tree : probs, idx, b, lit ? 4 : 5);
  } }, d, ps);
  const encoded = rc.finish(), seabed = d.seabed?.some((v) => v) ? encodeSeabed(d.seabed, sideOf(d)) : undefined;
  const body = 6 + d.palette.byteLength + encoded.length, out = new Uint8Array(body + (seabed ? seabed.length + 4 : 0)), dv = new DataView(out.buffer);
  dv.setUint16(0, d.nz | (seabed ? 0x8000 : 0), true); dv.setInt16(2, d.kBottom, true); dv.setUint16(4, P, true);
  out.set(new Uint8Array(d.palette.buffer, d.palette.byteOffset, d.palette.byteLength), 6);
  out.set(encoded, 6 + d.palette.byteLength);
  if (seabed) {
    out.set(seabed, body);
    dv.setUint32(body + seabed.length, seabed.length, true);
  }
  return out;
};

/** 编码只存核心：66 列的去邻圈，已经是 64 列的原样 */
export const coreOf = (d: SectionData) => (sideOf(d) === paddedSide ? stripRing(d) : d);

/** 编完马上解回来比：核心格、色板、k底、nz、海底层都要一样（邻圈不存，不比） */
export const encodeVerified = (voxelLib: VoxelLib, data: SectionData, sectionModel: SectionModel): Uint8Array => {
  if (voxelLib.sectionPack.paddedSectionCols !== paddedSide) throw new Error(`区段编码.ts 的 paddedSide ${paddedSide} 和 engine 的区段 ${voxelLib.sectionPack.paddedSectionCols} 列对不上`);
  const d = coreOf(data), packed = encodeColumns(d, sectionModel), decoded = coreOf(voxelLib.sectionDecoder.decodeSection(packed, d, sectionModel));
  const arraysEqual = (a: Uint16Array, b: Uint16Array) => a.length === b.length && Buffer.compare(new Uint8Array(a.buffer, a.byteOffset, a.byteLength), new Uint8Array(b.buffer, b.byteOffset, b.byteLength)) === 0;
  const seabedEqual = (a?: Uint8Array, b?: Uint8Array) => (a?.some((v) => v) ? !!b && Buffer.from(a).equals(Buffer.from(b)) : !b);
  // 正常输入的行程已合并，三组数组相等就逐格相等。重复同色的非规范输入仍逐格比。
  const sameRuns = arraysEqual(d.runCounts, decoded.runCounts) && arraysEqual(d.paletteIndex, decoded.paletteIndex) && arraysEqual(d.runLengths, decoded.runLengths);
  if (decoded.kBottom !== d.kBottom || decoded.nz !== d.nz || !arraysEqual(decoded.palette, d.palette) || (!sameRuns && !arraysEqual(toColumnMajor(decoded), toColumnMajor(d))) || !seabedEqual(d.seabed, decoded.seabed)) throw new Error(`区段 ${d.L}/${d.i}/${d.j} 压完解回来不一样`);
  return packed;
};

const initTree = (palette: Uint16Array, m: SectionModel) => {
  const P = palette.length / 2, n = 1 << Math.max(1, Math.ceil(Math.log2(P)));
  const tree = new Uint16Array(m.classes * n), scratch = new Float64Array(n * 2);
  for (let c = 0; c < m.classes; c++) {
    scratch.fill(0);
    for (let v = 0; v < P; v++) { const s = palette[2 * v]!; scratch[n + v] = s < m.stride ? m.weights[c * m.stride + s]! : 1; }
    for (let i = n - 1; i > 0; i--) {
      const a = scratch[2 * i]!, b = scratch[2 * i + 1]!;
      scratch[i] = a + b;
      tree[c * n + i] = a + b ? Math.max(15, Math.min(2033, Math.round(a / (a + b) * 2048))) : 1024;
    }
  }
  return { tree, n };
};

/** 体素按高度排；区段编码按列排。调色板保留来源的状态和群系号。海底抬高（v.floorRaise）原样带成海底层 */
export const gridData = (id: SectionId, v: VoxelGrid, palette: number[]): SectionData => {
  const cols = v.nx * v.ny,
    cm = new Uint16Array(v.vox.length);
  for (let k = 0; k < v.nz; k++) for (let c = 0; c < cols; c++) cm[c * v.nz + k] = v.vox[k * cols + c]!;
  const data = fromColumnMajor(id, v.origin[2] / v.cell, v.nz, cm, palette, cols);
  return v.floorRaise?.some((r) => r) ? { ...data, seabed: v.floorRaise.slice() } : data;
};
