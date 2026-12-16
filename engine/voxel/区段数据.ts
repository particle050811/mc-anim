// 区段工人只要包内状态的映射和颜色，不依赖模型面、贴图和全部随机候选。
import { paddedSectionCols, sectionCells } from './区段.ts';
import type { VoxelGrid, PaletteEntry } from './生成.ts';
import type { BlockTable } from './真实方块表.ts';

export const noBiome = 65535;
export const seabedSteps = 16; // 海底层一格分几档，见区段包.ts。
// 一个区段的数据（编码前 / 解码后、换成体素块之前）；解码（engine/voxel/区段解码.ts）出来的四个数组同一块缓冲
export type SectionData = {
  L: number;
  i: number;
  j: number;
  kBottom: number;
  nz: number;
  palette: Uint16Array; // 2P 个：(状态号, 群系号) 交替
  runCounts: Uint16Array; // 区段边² 个（内存里 66²；只有去了邻圈、正要编码的是 64²）
  paletteIndex: Uint16Array;
  runLengths: Uint16Array;
  seabed?: Uint8Array; // 海底层（见文件头）：区段边² 个，0～15；不带这层的区段没有这一项
};


export type SectionBlocks = Pick<BlockTable, 'voxelFromState' | 'blockTint'> & { blockProps: { tint: Uint8Array } };
export type PackColors = {
  value: Uint16Array; tint: Uint8Array; fixed: number[];
  colors: Uint8Array; routes: number; globalBiome: number[];
};
export const packTableFromColors = (colors: PackColors, blocks: SectionBlocks) => {
  const { value, tint, routes, globalBiome, colors: rgb } = colors;
  return {
    value, colors, blocks,
    色: (stateIdx: number, biomeIdx: number): PaletteEntry['c'] => {
      const route = tint[value[stateIdx]];
      if (!route || biomeIdx === noBiome) return [255, 255, 255];
      const offset = (globalBiome[biomeIdx] * routes + route) * 3;
      return [rgb[offset], rgb[offset + 1], rgb[offset + 2]];
    },
  };
};
export type PackTable = ReturnType<typeof packTableFromColors>;

// 区段数据 → 体素块（lib/体素/生成.ts 的格式：x、y 两边各带一圈，这圈是空气、网格不读，原点是下标 (1, 1, 0) 那一格的最小角）
export const sectionToVoxels = (data: SectionData, tables: Pick<PackTable, 'value' | '色'>, compact = false): VoxelGrid => {
  const cellM = 2 ** data.L;
  const cols = paddedSectionCols;
  const palette: PaletteEntry[] = [];
  for (let idx = 0; idx < data.palette.length; idx += 2) {
    const st = data.palette[idx];
    palette.push({ v: tables.value[st], c: tables.色(st, data.palette[idx + 1]) });
  }
  const size = cols * cols * data.nz;
  const vox = compact && palette.length <= 256 ? new Uint8Array(size) : new Uint16Array(size);
  let run = 0;
  for (let column = 0; column < cols * cols; column++) {
    let z = data.nz;
    for (let runEnd = run + data.runCounts[column]; run < runEnd; run++) {
      const paletteIdx = data.paletteIndex[run];
      const z0 = z - data.runLengths[run];
      if (paletteIdx) for (let k = z0; k < z; k++) vox[k * cols * cols + column] = paletteIdx;
      z = z0;
    }
  }
  return { nx: cols, ny: cols, nz: data.nz, cell: cellM, origin: [data.i * sectionCells * cellM, data.j * sectionCells * cellM, data.kBottom * cellM], vox, palette: palette, ...(data.seabed ? { floorRaise: data.seabed.slice() } : {}) };
};

// ---------- 邻圈 ----------
// 格式 7 起块文件里的区段只存 64 × 64 核心（用户 11-27 定去邻圈：邻圈是相邻区段边上那列的拷贝，两处各存一份，迟早对不上）。
// 内存里的 SectionData 照旧 66 × 66：解码后补一圈空气（padRing），网格不读这圈（engine/voxel/网格.ts「区段边」），
// 只为让网格、导入区段这些按 66 列写的循环不用改下标。编码前去掉（pipeline/世界/烘焙/区段编码.ts 的 stripRing）。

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
