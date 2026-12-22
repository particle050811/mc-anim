// 选址用的粗勘察：SeedGen 隔 stride 格取一列地面（sourcing/seedgen/ScoutTile.java），出俯视图、高度群系表和雪山谷候选，不烘包。
// 一张网格是一个种子的一个矩形，行从北往南（z 变大）、列从西往东。纯逻辑，开服在 流程.ts。
import fs from 'node:fs';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';
import { UsageError } from '../../cli/参数.ts';
import { readNbt, type Compound } from '../nbt.ts';
import { stateString } from '../存档.ts';
import { CoordChart } from '../查询/图.ts';
import type { RGB } from '../查询/颜色.ts';
import { parseCorners } from './范围.ts';

/** 一块 64 × 64 个取样点，块边 = 64 × 步长 */
export const scoutSamples = 64;
export type ScoutBox = { x0: number; z0: number; tilesX: number; tilesZ: number };
export type ScoutGrid = { seed: string; stride: number; x0: number; z0: number; nx: number; nz: number; height: Int16Array; state: Uint16Array; biome: Uint8Array; stateTable: string[]; biomeTable: string[] };

/** 两角（含端点）向外取整到取样块 */
export const scoutBox = (corners: string, stride: number): ScoutBox => {
  if (!Number.isInteger(stride) || stride < 1 || stride > 256 || (stride & (stride - 1))) throw new UsageError('--scout 的步长要是 1～256 里 2 的幂');
  const side = scoutSamples * stride;
  const [ax, az, bx, bz] = parseCorners(corners).map((v) => Math.floor(v / side)) as [number, number, number, number];
  return { x0: Math.min(ax, bx) * side, z0: Math.min(az, bz) * side, tilesX: Math.abs(ax - bx) + 1, tilesZ: Math.abs(az - bz) + 1 };
};

export const scoutTiles = (box: ScoutBox, stride: number): [number, number][] =>
  Array.from({ length: box.tilesX * box.tilesZ }, (_, i) => [box.x0 + (i % box.tilesX) * scoutSamples * stride, box.z0 + Math.floor(i / box.tilesX) * scoutSamples * stride]);

export const readScoutGrid = (dir: string, seed: string, box: ScoutBox, stride: number): ScoutGrid => {
  const nx = box.tilesX * scoutSamples, nz = box.tilesZ * scoutSamples;
  const grid: ScoutGrid = { seed, stride, x0: box.x0, z0: box.z0, nx, nz, height: new Int16Array(nx * nz), state: new Uint16Array(nx * nz), biome: new Uint8Array(nx * nz), stateTable: [], biomeTable: [] };
  const intern = (table: string[], name: string) => (table.includes(name) ? table.indexOf(name) : table.push(name) - 1);
  for (const [x, z] of scoutTiles(box, stride)) {
    const file = path.join(dir, `${seed}.${x}.${z}.nbt`);
    const tag = readNbt(gunzipSync(fs.readFileSync(file)));
    const { heights, states, biomeIds } = tag;
    if (tag.seed !== BigInt(seed) || tag.x !== x || tag.z !== z || tag.stride !== stride || !(heights instanceof Int32Array) || !(states instanceof Int32Array) || !(biomeIds instanceof Int32Array) || heights.length !== scoutSamples ** 2)
      throw new Error(`${file} 种子、坐标或步长不符`);
    const stateIds = (tag.palette as Compound[]).map((b) => intern(grid.stateTable, stateString(b.Name as string, b.Properties as Record<string, string>)));
    const biomes = (tag.biomes as string[]).map((b) => intern(grid.biomeTable, b));
    const col = (x - box.x0) / stride, row = (z - box.z0) / stride;
    for (let j = 0; j < scoutSamples; j++)
      for (let i = 0; i < scoutSamples; i++) {
        const from = j * scoutSamples + i, to = (row + j) * nx + col + i;
        grid.height[to] = heights[from]!;
        grid.state[to] = stateIds[states[from]!]!;
        grid.biome[to] = biomes[biomeIds[from]!]!;
      }
  }
  return grid;
};

// 群系示意色。雪山一族分得开（谷底林、雪坡、尖峰、冰峰），别的归大类，没列的按名字取一个稳定的灰绿。
const BIOME_COLORS: Record<string, RGB> = {
  snowy_plains: [226, 232, 238], ice_spikes: [170, 214, 240], snowy_taiga: [150, 184, 176], grove: [176, 206, 190], snowy_slopes: [206, 214, 232], jagged_peaks: [248, 248, 255], frozen_peaks: [160, 196, 246],
  stony_peaks: [176, 168, 160], stony_shore: [150, 146, 140], snowy_beach: [236, 232, 210], frozen_river: [150, 180, 230], frozen_ocean: [120, 150, 220], deep_frozen_ocean: [100, 130, 200],
  river: [80, 120, 220], ocean: [50, 80, 180], deep_ocean: [36, 56, 140], cold_ocean: [54, 84, 170], deep_cold_ocean: [40, 60, 140], lukewarm_ocean: [60, 110, 200], deep_lukewarm_ocean: [46, 84, 170], warm_ocean: [70, 150, 210],
  taiga: [82, 130, 104], old_growth_pine_taiga: [92, 120, 84], old_growth_spruce_taiga: [70, 112, 90], forest: [92, 146, 74], birch_forest: [120, 164, 92], old_growth_birch_forest: [112, 158, 88], dark_forest: [54, 92, 46], flower_forest: [130, 170, 90],
  plains: [150, 186, 100], sunflower_plains: [170, 190, 90], meadow: [136, 186, 130], cherry_grove: [232, 180, 208], beach: [232, 220, 170], desert: [226, 206, 140], savanna: [184, 176, 96], savanna_plateau: [176, 170, 100],
  swamp: [86, 100, 62], mangrove_swamp: [78, 104, 52], jungle: [70, 150, 40], sparse_jungle: [100, 160, 60], bamboo_jungle: [110, 170, 50], badlands: [206, 120, 60], eroded_badlands: [216, 130, 70], wooded_badlands: [180, 130, 70],
  windswept_hills: [130, 150, 130], windswept_forest: [110, 140, 110], windswept_gravelly_hills: [150, 150, 146], windswept_savanna: [170, 168, 104], mushroom_fields: [170, 120, 170],
};
export const biomeColor = (biome: string): RGB => {
  const known = BIOME_COLORS[biome.slice(biome.indexOf(':') + 1)];
  if (known) return known;
  let h = 7;
  for (const ch of biome) h = (h * 31 + ch.codePointAt(0)!) >>> 0;
  return [100 + (h % 60), 120 + ((h >> 8) % 60), 90 + ((h >> 16) % 60)];
};

/** 俯视图：群系色乘山体明暗（光从西北斜下来），每 32 格一道等高线，海平面（63）以下不打明暗。北在上。 */
export const drawScout = (g: ScoutGrid, marks: readonly { x: number; z: number }[] = []) => {
  const pixel = Math.max(1, Math.min(8, Math.floor(1536 / Math.max(g.nx, g.nz))));
  const chart = new CoordChart({ 列: g.nx, 行: g.nz, pixel, step: g.stride, horizStart: g.x0, vertStart: g.z0, vertDir: 1, horizontalLabel: 'x', verticalLabel: 'z' });
  const at = (i: number, j: number) => g.height[Math.min(g.nz - 1, Math.max(0, j)) * g.nx + Math.min(g.nx - 1, Math.max(0, i))]!;
  for (let j = 0; j < g.nz; j++)
    for (let i = 0; i < g.nx; i++) {
      const h = at(i, j);
      const base = biomeColor(g.biomeTable[g.biome[j * g.nx + i]!]!);
      const dx = (at(i + 1, j) - at(i - 1, j)) / (2 * g.stride), dz = (at(i, j + 1) - at(i, j - 1)) / (2 * g.stride);
      const light = h < 63 ? 0.9 : (dx + dz + 1.1) / Math.sqrt(1 + dx * dx + dz * dz) / 1.7 + 0.32;
      const contour = h >= 63 && (h >> 5 !== at(i - 1, j) >> 5 || h >> 5 !== at(i, j - 1) >> 5) ? 0.72 : 1;
      const f = Math.min(1.12, Math.max(0.28, light)) * contour;
      chart.cell(i, j, base.map((c) => Math.min(255, Math.round(c * f))) as RGB);
    }
  chart.grid();
  for (const m of marks) {
    const px = chart.left + Math.round(((m.x - g.x0) / g.stride) * pixel), py = chart.上 + Math.round(((m.z - g.z0) / g.stride) * pixel);
    for (const [w, h] of [[21, 3], [3, 21]] as const) chart.canvas.rect(px - (w >> 1), py - (h >> 1), w, h, [230, 20, 60]);
  }
  return chart.canvas.png();
};

/** 高度群系表：x、z、y、群系、最高方块，一行一个取样点 */
export const scoutTable = (g: ScoutGrid) => {
  const rows = ['x\tz\ty\t群系\t方块'];
  for (let k = 0; k < g.height.length; k++) rows.push(`${g.x0 + (k % g.nx) * g.stride}\t${g.z0 + Math.floor(k / g.nx) * g.stride}\t${g.height[k]}\t${g.biomeTable[g.biome[k]!]}\t${g.stateTable[g.state[k]!]}`);
  return rows.join('\n') + '\n';
};

/** 各群系占多少，从多到少 */
export const biomeShares = (g: ScoutGrid) => {
  const counts = new Array<number>(g.biomeTable.length).fill(0);
  for (const b of g.biome) counts[b]!++;
  return counts.map((n, i) => [g.biomeTable[i]!, n / g.biome.length] as const).sort((a, b) => b[1] - a[1]);
};

export type ValleySite = { x: number; z: number; y: number; biome: string; walls: number; opening: number; peak: number; score: number };
const SNOWY_FLOOR = /:(snowy_plains|snowy_taiga|grove|ice_spikes|snowy_slopes)$/;
/** 山墙在这个距离段里找：太近是脚下的坡，太远在画面里压不住 */
const WALL_RANGE = [128, 720] as const;
const WALL_RISE = 90;

/**
 * 积雪谷底候选：谷底是雪地群系、方圆 48 米高差不大，四周 16 个方向里往外 128～720 米的山高出谷底多少。
 * 要三面有墙（walls：高出 90 格以上的方向数）、又留个开口放机位（opening：高出不到 40 格的方向数）。分数 = 各方向墙高（封顶 170）之和，开口太少或谷底太陡扣掉。
 * 相邻 spacing 米以内只留最好的一个。
 */
export const valleySites = (g: ScoutGrid, count = 8, spacing = 640): ValleySite[] => {
  const at = (x: number, z: number) => {
    const i = Math.round((x - g.x0) / g.stride), j = Math.round((z - g.z0) / g.stride);
    return i < 0 || j < 0 || i >= g.nx || j >= g.nz ? NaN : g.height[j * g.nx + i]!;
  };
  const angles = Array.from({ length: 16 }, (_, k) => [Math.cos((k * Math.PI) / 8), Math.sin((k * Math.PI) / 8)] as const);
  const found: ValleySite[] = [];
  const skip = Math.max(1, Math.round(48 / g.stride));
  for (let j = 0; j < g.nz; j += skip)
    for (let i = 0; i < g.nx; i += skip) {
      const k = j * g.nx + i, y = g.height[k]!, biome = g.biomeTable[g.biome[k]!]!;
      if (y < 66 || !SNOWY_FLOOR.test(biome)) continue;
      const x = g.x0 + i * g.stride, z = g.z0 + j * g.stride;
      const ring = angles.map(([c, s]) => at(x + c * 48, z + s * 48));
      if (ring.some(Number.isNaN)) continue;
      const slope = Math.max(...ring, y) - Math.min(...ring, y);
      if (slope > 28) continue;
      const rises = angles.map(([c, s]) => {
        let top = -Infinity;
        for (let r = WALL_RANGE[0]; r <= WALL_RANGE[1]; r += Math.max(16, g.stride)) {
          const h = at(x + c * r, z + s * r);
          if (!Number.isNaN(h)) top = Math.max(top, h);
        }
        return top - y;
      });
      if (rises.some((r) => !Number.isFinite(r))) continue;
      const walls = rises.filter((r) => r >= WALL_RISE).length, opening = rises.filter((r) => r < 40).length;
      if (walls < 6 || opening < 2) continue;
      const score = rises.reduce((sum, r) => sum + Math.min(170, Math.max(0, r)), 0) - slope * 12 - Math.max(0, opening - 6) * 60;
      found.push({ x, z, y, biome, walls, opening, peak: Math.max(...rises) + y, score: Math.round(score) });
    }
  const picked: ValleySite[] = [];
  for (const s of found.sort((a, b) => b.score - a.score)) {
    if (picked.length === count) break;
    if (picked.every((p) => Math.hypot(p.x - s.x, p.z - s.z) >= spacing)) picked.push(s);
  }
  return picked;
};
