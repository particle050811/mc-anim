// 光体的纯函数：方块格码、区段拼窗口、另摆的方块、各层窗口的套法、光照级场、方块网格反推格码。方块格码按数据根里的真方块表。
import { describe, expect, it } from 'vitest';
import { sectionCells } from '../voxel/区段.ts';
import { buildPackTables, noBiome, padRing, sectionToVoxels, type SectionData } from '../voxel/区段包.ts';
import type { VoxelGrid } from '../voxel/生成.ts';
import type { BlockMeshInfo } from '../voxel/方块网格信息.ts';
import { voxelFromState } from '../voxel/真实方块表.ts';
import { cascades, cellCode, CODE_AIR, CODE_OPAQUE, EMIT_OPAQUE, emitColors, extraCells, fillWindow, levelField, stampExtra, lightWindows, sectionCodes, sectionCodesFromData, windowSections, type LightWindow } from './光体.ts';
import { meshLightCodes } from './光体网格.ts';

const fire = cellCode[voxelFromState('minecraft:fire')]!;
const lava = cellCode[voxelFromState('minecraft:lava')]!;
const win = (W: number, H: number, D: number, L = 0): LightWindow => ({ L, x0: 0, y0: 0, z0: 0, W, H, D });
const at = (w: LightWindow, x: number, y: number, z: number) => (z * w.H + y) * w.W + x;

describe('光体', () => {
  it('方块的格码：火、熔岩发光，地狱岩挡光，空气、树叶不挡，菌光体是挡光的光源', () => {
    expect(fire).toBeGreaterThanOrEqual(2);
    expect(fire).toBeLessThan(EMIT_OPAQUE);
    expect(cellCode[voxelFromState('minecraft:oak_leaves')]).toBe(CODE_AIR);
    expect(cellCode[voxelFromState('minecraft:netherrack')]).toBe(CODE_OPAQUE);
    expect(cellCode[voxelFromState('minecraft:shroomlight')]).toBeGreaterThanOrEqual(EMIT_OPAQUE);
    expect(cellCode[0]).toBe(CODE_AIR);
    expect(emitColors[lava - 2]![0]).toBe(1);
  });

  it('区段 → 格码：体素块底下当挡光，顶上当空气；拼窗口按全局格号对齐', () => {
    const n = sectionCells + 2;
    const g: VoxelGrid = { nx: n, ny: n, nz: 2, cell: 1, origin: [64, 0, 3], vox: new Uint16Array(n * n * 2), palette: [{ v: 0, c: [255, 255, 255] }, { v: voxelFromState('minecraft:fire'), c: [255, 255, 255] }] };
    g.vox[(1 * n + 1 + 5) * n + 1 + 7] = 1; // 核心 (7, 5)、第 1 层（z = 4）
    const codes = sectionCodes(g, 0, 8);
    const c = (x: number, y: number, z: number) => codes[(z * sectionCells + y) * sectionCells + x];
    expect(c(0, 0, 2)).toBe(CODE_OPAQUE);
    expect(c(0, 0, 3)).toBe(CODE_AIR);
    expect(c(7, 5, 4)).toBe(fire);
    expect(c(7, 5, 6)).toBe(CODE_AIR);
    const w: LightWindow = { L: 0, x0: 60, y0: 0, z0: 0, W: 16, H: 8, D: 8 };
    expect(windowSections(w).map((q) => q.i)).toEqual([0, 1]);
    const filled = fillWindow(w, (i) => (i === 1 ? codes : null));
    expect(filled[at(w, 4 + 7, 5, 4)]).toBe(fire);
    expect(filled[at(w, 3, 5, 0)]).toBe(CODE_AIR); // i = 0 那块拿不到，当空气
  });

  it('直接从游程编码区段数据解格码与经 sectionToVoxels 再转逐字节相同', () => {
    const info = { origin: [0, 0, 0] as [number, number, number], state: ['minecraft:air', 'minecraft:netherrack', 'minecraft:lava', 'minecraft:shroomlight', 'minecraft:oak_leaves'], biome: [] as string[] };
    const tables = buildPackTables(info);
    const core = sectionCells;
    const runCounts = new Uint16Array(core * core);
    const pIdx: number[] = [];
    const rLen: number[] = [];
    const nz = 12;
    for (let y = 0; y < core; y++) {
      for (let x = 0; x < core; x++) {
        const col = y * core + x;
        if ((x + y) % 5 === 0) {
          runCounts[col] = 3;
          pIdx.push(0, 2, 1);
          rLen.push(4, 3, 5);
        } else if ((x * 3 + y) % 7 === 0) {
          runCounts[col] = 2;
          pIdx.push(3, 4);
          rLen.push(6, 6);
        } else {
          runCounts[col] = 1;
          pIdx.push(0);
          rLen.push(nz);
        }
      }
    }
    const coreData: SectionData = {
      L: 1,
      i: 2,
      j: -1,
      kBottom: 2,
      nz,
      palette: new Uint16Array([0, noBiome, 1, noBiome, 2, noBiome, 3, noBiome, 4, noBiome]),
      runCounts,
      paletteIndex: new Uint16Array(pIdx),
      runLengths: new Uint16Array(rLen),
    };
    const padded = padRing(coreData);
    for (const [z0, D] of [[0, 20], [6, 8], [-4, 16]] as const) {
      const expected = sectionCodes(sectionToVoxels(padded, tables), z0, D);
      const actual = sectionCodesFromData(padded, tables.value, z0, D);
      expect(Buffer.from(actual).equals(Buffer.from(expected))).toBe(true);
    }
  });

  it('各层窗口：细的套在粗的里面，离边留得出渐变', () => {
    for (const cam of [[0, 0, 60], [31.9, -15.9, 60], [1000.5, -777.7, 10]]) {
      const ws = lightWindows(cam, [0, 128]);
      expect(ws.map((w) => w.L)).toEqual(cascades.map((c) => c.L));
      for (let n = 1; n < ws.length; n++) {
        const a = ws[n - 1]!, b = ws[n]!;
        const margin = Math.min(b.x0 - a.x0, a.x0 + a.W * 2 ** a.L - (b.x0 + b.W * 2 ** b.L), b.y0 - a.y0, a.y0 + a.H * 2 ** a.L - (b.y0 + b.H * 2 ** b.L));
        expect(margin).toBeGreaterThanOrEqual(32);
      }
      expect(ws.every((w) => w.x0 % 2 ** w.L === 0 && w.z0 === 0 && w.D * 2 ** w.L === 128)).toBe(true);
    }
  });

  it('光照级场：直走一格减一级，斜走按欧氏步长（√2、√3，按 1/32 级取整）；挡光格全 0、不是探针', () => {
    const w = win(16, 4, 4);
    const codes = new Uint8Array(16 * 4 * 4);
    codes[at(w, 1, 1, 1)] = 2;
    codes[at(w, 1, 1, 3)] = CODE_OPAQUE;
    const out = levelField({ w, codes, colors: [[1, 1, 1]] });
    const level = (x: number, y: number, z: number) => out[at(w, x, y, z) * 4]! * 15;
    expect(level(1, 1, 1)).toBeCloseTo(15, 6);
    expect(level(5, 1, 1)).toBeCloseTo(11, 6);
    expect(level(2, 2, 1)).toBeCloseTo(15 - 45 / 32, 6);
    expect(level(2, 2, 2)).toBeCloseTo(15 - 55 / 32, 6);
    expect(out[at(w, 5, 1, 1) * 4 + 3]).toBe(1);
    expect([...out.subarray(at(w, 1, 1, 3) * 4, at(w, 1, 1, 3) * 4 + 4)]).toEqual([0, 0, 0, 0]);
    // 米每级 2：走两米才减一级
    expect(levelField({ w, codes, colors: [[1, 1, 1]] }, 2)[at(w, 5, 1, 1) * 4]! * 15).toBeCloseTo(13, 6);
  });

  it('光照级场优化实现与朴素 26 邻参考逐位相同（含多色抢格、墙角挡斜、边界、不透明光源与退化步长）', () => {
    const refLevelField = (w: LightWindow, codes: Uint8Array, colors: readonly (readonly number[])[], metersPerLevel = 1): Float32Array => {
      const { W, H, D } = w;
      const WH = W * H;
      const N = codes.length;
      const U = 32;
      const cell = 2 ** w.L;
      const val = new Int16Array(N);
      const from = new Uint8Array(N);
      const steps: { dx: number; dy: number; dz: number; cost: number }[] = [];
      for (let dz = -1; dz <= 1; dz++)
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            const m = Math.abs(dx) + Math.abs(dy) + Math.abs(dz);
            if (m === 0) continue;
            steps.push({ dx, dy, dz, cost: Math.max(1, Math.round((cell * Math.sqrt(m) * U) / metersPerLevel)) });
          }
      const maxV = 15 * U;
      const buckets: number[][] = Array.from({ length: maxV + 1 }, () => []);
      const blocking = (c: number) => c === CODE_OPAQUE || c >= EMIT_OPAQUE;
      for (let i = 0; i < N; i++) {
        const c = codes[i]!;
        if (c < 2) continue;
        const col = colors[(c & (EMIT_OPAQUE - 1)) - 2]!;
        const v = Math.round(maxV * Math.max(col[0]!, col[1]!, col[2]!));
        if (v <= val[i]!) continue;
        val[i] = v;
        from[i] = c & (EMIT_OPAQUE - 1);
        buckets[v]!.push(i);
      }
      for (let v = maxV; v > 0; v--) {
        const list = buckets[v]!;
        for (let n = 0; n < list.length; n++) {
          const i = list[n]!;
          if (val[i] !== v) continue;
          const x = i % W, y = ((i - x) / W) % H, z = (i - x - y * W) / WH;
          for (const s of steps) {
            const nv = v - s.cost;
            if (nv <= 0) continue;
            const xx = x + s.dx, yy = y + s.dy, zz = z + s.dz;
            if (xx < 0 || yy < 0 || zz < 0 || xx >= W || yy >= H || zz >= D) continue;
            const j = (zz * H + yy) * W + xx;
            if (blocking(codes[j]!) || nv <= val[j]!) continue;
            if (s.dx && (s.dy || s.dz) && blocking(codes[i + s.dx]!)) continue;
            if (s.dy && (s.dx || s.dz) && blocking(codes[i + s.dy * W]!)) continue;
            if (s.dz && (s.dx || s.dy) && blocking(codes[i + s.dz * WH]!)) continue;
            val[j] = nv;
            from[j] = from[i]!;
            buckets[nv]!.push(j);
          }
        }
        buckets[v] = [];
      }
      const out = new Float32Array(N * 4);
      for (let i = 0; i < N; i++) {
        if (blocking(codes[i]!)) continue;
        out[i * 4 + 3] = 1;
        const v = val[i]!;
        if (!v) continue;
        const col = colors[from[i]! - 2]!;
        const l = 0.2126 * col[0]! + 0.7152 * col[1]! + 0.0722 * col[2]! || 1;
        const k = v / maxV;
        out[i * 4] = (col[0]! / l) * k;
        out[i * 4 + 1] = (col[1]! / l) * k;
        out[i * 4 + 2] = (col[2]! / l) * k;
      }
      return out;
    };

    const colors: [number, number, number][] = [
      [1, 0.42, 0.12],
      [0.35, 0.8, 1],
      [0.7, 0.55, 0.3],
    ];
    let seed = 20261210;
    const rand = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 0x100000000);
    for (const [L, metersPerLevel] of [[0, 1], [1, 1], [2, 1], [0, 500]] as const) {
      const w = win(17, 13, 11, L);
      const codes = new Uint8Array(w.W * w.H * w.D);
      for (let i = 0; i < codes.length; i++) {
        const r = rand();
        if (r < 0.28) codes[i] = CODE_OPAQUE;
        else if (r < 0.31) codes[i] = 2 + (i % colors.length);
        else if (r < 0.33) codes[i] = EMIT_OPAQUE + 2 + ((i + 1) % colors.length);
      }
      const got = levelField({ w, codes, colors }, metersPerLevel);
      const exp = refLevelField(w, codes, colors, metersPerLevel);
      expect(Buffer.from(got.buffer).equals(Buffer.from(exp.buffer))).toBe(true);
    }
  });

  it('方块网格：贴在格面上的实心面反推出挡光格，marker 处发光', () => {
    // 一个方块 (0,0,0)～(1,1,1)（游戏坐标），只导出顶面（朝 +y）；一盏灯笼在 (3,0,0)
    const stride = 28;
    const verts = [[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]];
    const buf = new DataView(new ArrayBuffer(4 * stride));
    verts.forEach((v, i) => v.forEach((c, a) => buf.setFloat32(i * stride + a * 4, c, true)));
    const info = { layers: [{ name: 'solid', quads: 1, byteOffset: 0 }], vertexBytes: stride, markers: { 'minecraft:lantern': [[3.5, 0, 0.5]] } } as unknown as BlockMeshInfo;
    const { w, codes, colors } = meshLightCodes(info, new Uint8Array(buf.buffer));
    // 场景坐标 [x, −z, y]：方块在场景格 (0, −1, 0)，灯笼在 (3, −1, 0)
    const cell = (x: number, y: number, z: number) => codes[((z - w.z0) * w.H + (y - w.y0)) * w.W + (x - w.x0)];
    expect(cell(0, -1, 0)).toBe(CODE_OPAQUE);
    expect(cell(0, -1, 1)).toBe(CODE_AIR);
    expect(cell(3, -1, 0)).toBe(2);
    expect(colors[0]![0]).toBe(1);
  });
});

describe('另摆的方块', () => {
  const blocks = extraCells([
    { pos: [1, 1, 0], state: 'minecraft:soul_fire' },
    { pos: [1, 1, -1 + 1e-9], state: 'minecraft:obsidian' },
    { pos: [2, 2, 2], state: 'minecraft:air' },
  ]);
  it('照方块表换格码，空气不进表', () => {
    expect(blocks).toEqual([
      { x: 1, y: 1, z: 0, code: cellCode[voxelFromState('minecraft:soul_fire')] },
      { x: 1, y: 1, z: -1, code: CODE_OPAQUE },
    ]);
  });
  it('1 米一层照格盖，不改传进来的那份', () => {
    const w = { L: 0, x0: 0, y0: 0, z0: -1, W: 4, H: 4, D: 3 };
    const codes = new Uint8Array(4 * 4 * 3);
    const out = stampExtra(w, codes, blocks);
    expect(out[(1 * 4 + 1) * 4 + 1]).toBe(blocks[0]!.code);
    expect(out[(0 * 4 + 1) * 4 + 1]).toBe(CODE_OPAQUE);
    expect(codes.every((c) => c === CODE_AIR)).toBe(true);
  });
  it('粗层只盖发光的：一块挡光的不盖满一大格', () => {
    const w = { L: 1, x0: 0, y0: 0, z0: -2, W: 2, H: 2, D: 2 };
    const out = stampExtra(w, new Uint8Array(8), blocks);
    expect([...out].filter((c) => c !== CODE_AIR)).toEqual([blocks[0]!.code]);
    expect(out[(1 * 2 + 0) * 2 + 0]).toBe(blocks[0]!.code);
  });
});
