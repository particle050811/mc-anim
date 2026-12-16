// 把一级的列切成区段、换成区段自己的色板、暂存行程，攒齐一块的各级后写成块文件（格式见 engine/voxel/区段包.ts）。照旧项目 工具/导入/烘焙/写区段.ts。
import { closeSync, openSync, writeSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { defaultModel, modelBytes, modelFileName } from '../../../engine/voxel/区段模型.ts';
import { TrainingStore } from './训练暂存.ts';
import type { VoxelLib } from '../体素库.ts';
import { noSurface, noTop, type Level } from './合并.ts';
import { encodeVerified } from './区段编码.ts';
import { entryLimit, type EntryTable } from './条目.ts';

// 烘焙不指定最粗级时用的：现有包都是 6（一块 4096 米）
export const defaultCoarsestLevel = 6;

export type LevelStats = { count: number; bytes: number; rawBytes: number; runCount: number; cellCount: number };

const neutralModel = defaultModel();
const sharedMarker = new Uint8Array(1);

export class SectionWriter {
  readonly training?: TrainingStore;
  levelStats: LevelStats[];
  tileFileCount = 0;
  private paletteIdx = new Int32Array(entryLimit).fill(-1);
  private tileSections: { id: { L: number; i: number; j: number }; bytes: Uint8Array }[] = [];

  private lib: VoxelLib;
  private 表: EntryTable;
  private output: string;
  private padCols: number;
  private tileCols: number;
  private coarsestLevel: number;

  constructor(voxelLib: VoxelLib, entryTable: EntryTable, output: string, padCols: number, coarsestLevel: number, share = true) {
    if (share) this.training = new TrainingStore();
    writeFileSync(path.join(output, modelFileName), modelBytes(neutralModel));
    this.lib = voxelLib;
    this.表 = entryTable;
    this.output = output;
    this.padCols = padCols;
    this.coarsestLevel = coarsestLevel;
    this.tileCols = voxelLib.sectionPack.tileSizeOf(coarsestLevel);
    this.levelStats = Array.from({ length: coarsestLevel + 1 }, () => ({ count: 0, bytes: 0, rawBytes: 0, runCount: 0, cellCount: 0 }));
  }

  /** wanted：只写这些区段（块里第 si 列、第 sj 行）；不给 = 核心里有数据的都写 */
  writeLevel(level: Level, ti: number, tj: number, wanted?: (si: number, sj: number) => boolean) {
    const { sectionCells } = this.lib.sections;
    const { paddedSectionCols } = this.lib.sectionPack;
    const { entryState, entryBiome } = this.表;
    const paletteIdx = this.paletteIdx;
    const cellSize = 2 ** level.L;
    const padAtLevel = this.padCols >> level.L;
    const sectionsPerSide = this.tileCols / (sectionCells * cellSize); // 一块里一边几个区段
    const runCounts = new Uint16Array(sectionCells * sectionCells);
    let runPaletteIdx = new Uint16Array(1 << 16);
    let runLengths = new Uint16Array(1 << 16);
    for (let sj = 0; sj < sectionsPerSide; sj++)
      for (let si = 0; si < sectionsPerSide; si++) {
        if (wanted && !wanted(si, sj)) continue;
        const gx0 = padAtLevel + si * sectionCells - 1;
        const gy0 = padAtLevel + sj * sectionCells - 1;
        // 列起点单调，每行只比首尾就能跳过整片没有数据的核心。邻圈仍参与非空区段的高度裁剪。
        let hasData = false;
        for (let row = 1; row <= sectionCells; row++) {
          const first = (gy0 + row) * level.W + gx0 + 1;
          if (level.runStarts[first + sectionCells]! > level.runStarts[first]!) { hasData = true; break; }
        }
        if (!hasData) continue;
        let minSurface = noSurface;
        let maxTop = noTop;
        for (let localY = 0; localY < paddedSectionCols; localY++)
          for (let localX = 0; localX < paddedSectionCols; localX++) {
            const levelCol = (gy0 + localY) * level.W + gx0 + localX;
            minSurface = Math.min(minSurface, level.surface[levelCol]!);
            maxTop = Math.max(maxTop, level.tops[levelCol]!);
          }
        const kBottom = Math.max(level.kb, Math.floor((minSurface - 4) / cellSize));
        const kTop = Math.max(kBottom, maxTop);
        const nz = kTop - kBottom + 1;
        const palette: number[] = [0, this.lib.sectionPack.noBiome];
        const usedEntries: number[] = [0];
        paletteIdx[0] = 0;
        let runCount = 0;
        // 高度范围沿用上面带邻圈的结果。格式 7 只存核心，按核心首次出现的顺序直接编号。
        for (let localY = 1; localY <= sectionCells; localY++)
          for (let localX = 1; localX <= sectionCells; localX++) {
            const levelCol = (gy0 + localY) * level.W + gx0 + localX;
            const r0 = runCount;
            const emitRun = (entry: number, len: number) => {
              let paletteSlot = paletteIdx[entry]!;
              if (paletteSlot < 0) {
                paletteSlot = paletteIdx[entry] = palette.length / 2;
                palette.push(entryState[entry]!, entryBiome[entry]!);
                usedEntries.push(entry);
              }
              if (runCount > r0 && runPaletteIdx[runCount - 1] === paletteSlot) runLengths[runCount - 1]! += len;
              else {
                if (runCount === runPaletteIdx.length) {
                  const x = new Uint16Array(runCount * 2);
                  x.set(runPaletteIdx);
                  runPaletteIdx = x;
                  const y = new Uint16Array(runCount * 2);
                  y.set(runLengths);
                  runLengths = y;
                }
                runPaletteIdx[runCount] = paletteSlot;
                runLengths[runCount++] = len;
              }
            };
            if (level.runStarts[levelCol + 1] === level.runStarts[levelCol]) emitRun(0, nz);
            else {
              let top = level.kt;
              for (let runIdx = level.runStarts[levelCol]!; runIdx < level.runStarts[levelCol + 1]!; runIdx++) {
                const bt = level.bottoms[runIdx]!;
                const hi = Math.min(top, kTop), lo = Math.max(bt, kBottom);
                if (hi >= lo) emitRun(level.entries[runIdx]!, hi - lo + 1);
                top = bt - 1;
                if (top < kBottom) break;
              }
            }
            runCounts[(localY - 1) * sectionCells + localX - 1] = runCount - r0;
          }
        for (const entry of usedEntries) paletteIdx[entry] = -1;
        const id = { L: level.L, i: ti * sectionsPerSide + si, j: tj * sectionsPerSide + sj };
        const data = { ...id, kBottom, nz, palette: Uint16Array.from(palette), runCounts, paletteIndex: runPaletteIdx.subarray(0, runCount), runLengths: runLengths.subarray(0, runCount) };
        const packed = this.training?.save(this.lib.sections.sectionKey(id), data) ? sharedMarker : encodeVerified(this.lib, data, neutralModel);
        this.tileSections.push({ id, bytes: packed });
        const st = this.levelStats[level.L]!;
        st.count++;
        st.bytes += packed.length;
        st.rawBytes += 36 + (palette.length + runCounts.length + 2 * runCount) * 2; // 不压缩时的大小
        st.runCount += runCount;
        st.cellCount += runCounts.length * nz;
      }
  }

  writeBlock(ti: number, tj: number) {
    const { encodeTile, tileFileName } = this.lib.sectionPack;
    const fd = openSync(path.join(this.output, tileFileName(ti, tj)), 'w');
    try {
      for (const b of encodeTile(ti, tj, this.coarsestLevel, this.tileSections)) writeSync(fd, b);
    } finally {
      closeSync(fd);
    }
    this.tileSections = [];
    this.tileFileCount++;
  }
}
