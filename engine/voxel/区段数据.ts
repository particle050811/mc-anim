// 区段数据格式与无方块表依赖的纯转换（padRing、sectionToVoxels）：
// 从 区段包.ts 拆出，使 区段解码.ts 与 区段工人.ts 不再传递引用 真实方块表.ts（避免把 9.1 MB 方块表.json 打进 Worker 包）。
import { sectionCells, paddedSectionCols } from './区段.ts';
import type { VoxelGrid, PaletteEntry } from './生成.ts';

export const seabedSteps = 16; // 海底层一格分几档（见 区段包.ts 文件头「海底层」）
export const noBiome = 65535;

export type SectionData = {
  L: number;
  i: number;
  j: number;
  kBottom: number;
  nz: number;
  palette: Uint16Array; // [状态号, 群系号, …]，第 0 项总是空气
  runCounts: Uint16Array; // 区段边² 个（内存里 66²；只有去了邻圈、正要编码的是 64²）
  paletteIndex: Uint16Array;
  runLengths: Uint16Array;
  seabed?: Uint8Array; // 海底层（见 区段包.ts 文件头）：区段边² 个，0～15；不带这层的区段没有这一项
};

// 包里的状态号、群系号 → 体素值、染色（每个包建一次）
export type PackTable = { value: Uint16Array; 色: (stateIdx: number, biomeIdx: number) => PaletteEntry['c'] };

// 区段数据 → 体素块（engine/voxel/生成.ts 的格式：x、y 两边各带一圈，这圈是空气、网格不读，原点是下标 (1, 1, 0) 那一格的最小角）
export const sectionToVoxels = (data: SectionData, tables: PackTable): VoxelGrid => {
  const cellM = 2 ** data.L;
  const cols = paddedSectionCols;
  const palette: PaletteEntry[] = [];
  for (let idx = 0; idx < data.palette.length; idx += 2) {
    const st = data.palette[idx]!;
    palette.push({ v: tables.value[st]!, c: tables.色(st, data.palette[idx + 1]!) });
  }
  const vox = new Uint16Array(cols * cols * data.nz);
  let run = 0;
  for (let column = 0; column < cols * cols; column++) {
    let z = data.nz;
    for (let runEnd = run + data.runCounts[column]!; run < runEnd; run++) {
      const paletteIdx = data.paletteIndex[run]!;
      const z0 = z - data.runLengths[run]!;
      if (paletteIdx) for (let k = z0; k < z; k++) vox[k * cols * cols + column] = paletteIdx;
      z = z0;
    }
  }
  return { nx: cols, ny: cols, nz: data.nz, cell: cellM, origin: [data.i * sectionCells * cellM, data.j * sectionCells * cellM, data.kBottom * cellM], vox, palette: palette, ...(data.seabed ? { floorRaise: data.seabed.slice() } : {}) };
};

/** 只有核心的区段 → 66 列，四周一圈整列空气（nz 为 0 时一段都没有）。四个数组放同一块缓冲（区段工人整块转交给主线程） */
export const padRing = (d: SectionData): SectionData => {
  const side = paddedSectionCols, core = sectionCells, P = d.palette.length / 2, R = d.paletteIndex.length;
  if (d.runCounts.length !== core * core) throw new Error(`区段 ${d.L}/${d.i}/${d.j} 有 ${d.runCounts.length} 列，补邻圈要 ${core}×${core}`);
  const ringRuns = d.nz > 0 ? 1 : 0, total = R + ringRuns * (side * side - core * core);
  const ab = new ArrayBuffer((2 * P + side * side + 2 * total) * 2), palette = new Uint16Array(ab, 0, 2 * P), runCounts = new Uint16Array(ab, 4 * P, side * side);
  const paletteIndex = new Uint16Array(ab, 4 * P + 2 * side * side, total), runLengths = new Uint16Array(ab, 4 * P + 2 * side * side + 2 * total, total);
  palette.set(d.palette);
  // 核心一行的列在源里挨着，整行一次拷（逐列拷时每个区段要建八千个 subarray，解码慢一半）
  let r = 0, w = 0;
  const ring = (c: number) => { if (ringRuns) { runLengths[w++] = d.nz; runCounts[c] = 1; } }; // paletteIndex 已是 0 = 空气
  for (let x = 0; x < side; x++) ring(x);
  for (let y = 1; y <= core; y++) {
    ring(y * side);
    let n = 0;
    for (let x = 0; x < core; x++) n += runCounts[y * side + x + 1] = d.runCounts[(y - 1) * core + x]!;
    paletteIndex.set(d.paletteIndex.subarray(r, r + n), w);
    runLengths.set(d.runLengths.subarray(r, r + n), w);
    r += n; w += n;
    ring(y * side + side - 1);
  }
  for (let x = 0; x < side; x++) ring((side - 1) * side + x);
  let seabed: Uint8Array | undefined;
  if (d.seabed) {
    seabed = new Uint8Array(side * side);
    for (let y = 0; y < core; y++) seabed.set(d.seabed.subarray(y * core, (y + 1) * core), (y + 1) * side + 1);
  }
  return { L: d.L, i: d.i, j: d.j, kBottom: d.kBottom, nz: d.nz, palette, runCounts, paletteIndex, runLengths, ...(seabed ? { seabed } : {}) };
};
