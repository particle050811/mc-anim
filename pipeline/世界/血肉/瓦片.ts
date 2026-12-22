// 取材适配器写的方块列（每 64×64 一个 NBT，sourcing/seedgen/Tile.java）整片读进来、改完写回去。
// 烘焙走 种子/列段.ts 的 readSeedRegion，直接读这些文件；这里给要逐列改的步骤（封雪、截面、高度）用。
import fs from 'node:fs';
import path from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import { readNbt, writeNbt, type Compound, type NbtLabel } from '../nbt.ts';

const side = 64;
export type Rect = readonly [number, number, number, number];
/** runs[i] 是一列从最高格往下的段：[段底 y, 状态号, 群系号]，首尾相接到维度底；i = (z − z0) × width + (x − x0) */
export type Columns = { x0: number; z0: number; width: number; depth: number; minY: number; maxY: number; states: string[]; biomes: string[]; runs: Int32Array[] };

const joinState = (b: Compound) => {
  const p = b.Properties as Record<string, string> | undefined;
  return p ? `${b.Name as string}[${Object.keys(p).sort().map((k) => `${k}=${p[k]}`).join(',')}]` : (b.Name as string);
};
const splitState = (s: string): NbtLabel => {
  const m = /^([^[]+)(?:\[(.*)\])?$/.exec(s)!;
  const props = Object.fromEntries((m[2] ?? '').split(',').filter(Boolean).map((kv) => kv.split('=') as [string, string]).map(([k, v]) => [k, { t: 'string', v }] as const));
  return { t: 'compound', v: { Name: { t: 'string', v: m[1]! }, ...(m[2] ? { Properties: { t: 'compound', v: props } } : {}) } };
};
const interner = (list: string[]) => {
  const ids = new Map(list.map((v, i) => [v, i]));
  return (v: string) => ids.get(v) ?? (ids.set(v, list.length), list.push(v) - 1);
};
export const internState = (c: Columns) => interner(c.states);

export const readColumns = (dir: string, [x0, z0, x1, z1]: Rect): Columns => {
  const width = x1 - x0 + 1, depth = z1 - z0 + 1;
  if ([x0, z0, width, depth].some((v) => v % side)) throw new Error(`范围要对齐 ${side} 格：${[x0, z0, x1, z1].join(', ')}`);
  const out: Columns = { x0, z0, width, depth, minY: 0, maxY: 0, states: ['minecraft:air'], biomes: [], runs: new Array(width * depth) };
  const stateId = interner(out.states), biomeId = interner(out.biomes);
  for (let x = x0; x <= x1; x += side)
    for (let z = z0; z <= z1; z += side) {
      const tag = readNbt(gunzipSync(fs.readFileSync(path.join(dir, `${x}.${z}.nbt`))));
      out.minY = tag.minY as number;
      out.maxY = tag.maxY as number;
      const states = (tag.palette as Compound[]).map((b) => stateId(/:(cave_|void_)?air$/.test(b.Name as string) ? 'minecraft:air' : joinState(b)));
      const biomes = (tag.biomes as string[]).map(biomeId);
      const counts = tag.counts as Int32Array, runs = tag.runs as Int32Array;
      for (let i = 0, p = 0; i < side * side; i++) {
        const col = runs.slice(p, (p += counts[i]! * 3));
        for (let k = 0; k < col.length; k += 3) {
          col[k + 1] = states[col[k + 1]!]!;
          col[k + 2] = biomes[col[k + 2]!]!;
        }
        out.runs[(z - z0 + Math.floor(i / side)) * width + (x - x0) + (i % side)] = col;
      }
    }
  return out;
};

export const writeColumns = (dir: string, c: Columns, seed: string) => {
  fs.mkdirSync(dir, { recursive: true });
  for (let tx = 0; tx < c.width; tx += side)
    for (let tz = 0; tz < c.depth; tz += side) {
      const states: string[] = [], biomes: string[] = [];
      const stateId = interner(states), biomeId = interner(biomes);
      const counts: number[] = [], runs: number[] = [];
      for (let i = 0; i < side * side; i++) {
        const col = c.runs[(tz + Math.floor(i / side)) * c.width + tx + (i % side)]!;
        counts.push(col.length / 3);
        for (let k = 0; k < col.length; k += 3) runs.push(col[k]!, stateId(c.states[col[k + 1]!]!), biomeId(c.biomes[col[k + 2]!]!));
      }
      const x = c.x0 + tx, z = c.z0 + tz;
      fs.writeFileSync(path.join(dir, `${x}.${z}.nbt`), gzipSync(writeNbt({
        seed: { t: 'long', v: BigInt(seed) }, x: { t: 'int', v: x }, z: { t: 'int', v: z }, minY: { t: 'int', v: c.minY }, maxY: { t: 'int', v: c.maxY },
        palette: { t: 'list', elementType: 'compound', v: states.map(splitState) },
        biomes: { t: 'list', elementType: 'string', v: biomes.map((v) => ({ t: 'string', v })) },
        counts: { t: 'intArray', v: counts }, runs: { t: 'intArray', v: runs },
      })));
    }
};

/** 一列摊成逐格的状态号、群系号，下标 = y − minY */
export const spread = (c: Columns, i: number, state: Uint16Array, biome: Uint16Array) => {
  let top = c.maxY;
  const col = c.runs[i]!;
  for (let k = 0; k < col.length; k += 3) {
    state.fill(col[k + 1]!, col[k]! - c.minY, top - c.minY);
    biome.fill(col[k + 2]!, col[k]! - c.minY, top - c.minY);
    top = col[k]!;
  }
};
export const pack = (c: Columns, state: Uint16Array, biome: Uint16Array): Int32Array => {
  const out: number[] = [];
  for (let y = c.maxY - 1; y >= c.minY; y--) {
    const k = y - c.minY;
    if (out.length && out[out.length - 2] === state[k] && out[out.length - 1] === biome[k]) out[out.length - 3] = y;
    else out.push(y, state[k]!, biome[k]!);
  }
  return Int32Array.from(out);
};

/** 把一块长方体清成空气（两端都含），直接改 dir 里的文件。文件可能是缓存的硬链接，先删再写，不动缓存那一份 */
export const clearBox = (dir: string, { from, to }: { from: readonly [number, number, number]; to: readonly [number, number, number] }, seed: string) => {
  const down = (v: number) => Math.floor(v / side) * side;
  const c = readColumns(dir, [down(from[0]), down(from[2]), down(to[0]) + side - 1, down(to[2]) + side - 1]);
  const state = new Uint16Array(c.maxY - c.minY), biome = new Uint16Array(c.maxY - c.minY);
  let cleared = 0;
  for (let z = from[2]; z <= to[2]; z++)
    for (let x = from[0]; x <= to[0]; x++) {
      const i = (z - c.z0) * c.width + x - c.x0;
      spread(c, i, state, biome);
      for (let y = from[1]; y <= to[1]; y++) if (state[y - c.minY]) cleared++;
      state.fill(0, from[1] - c.minY, to[1] + 1 - c.minY);
      c.runs[i] = pack(c, state, biome);
    }
  for (let x = c.x0; x < c.x0 + c.width; x += side) for (let z = c.z0; z < c.z0 + c.depth; z += side) fs.rmSync(path.join(dir, `${x}.${z}.nbt`));
  writeColumns(dir, c, seed);
  return cleared;
};

const loose = /^minecraft:(air|snow|(short_|tall_)?grass|(large_)?fern|dead_bush|dandelion|poppy|cornflower|.*_tulip|.*mushroom|sweet_berry_bush|vine|glow_lichen|sculk_vein|pointed_dripstone)$|^biomancy:(malignant_flesh_veins|primal_bloom)$/;
const tree = /(_leaves|_log|_wood)$/;
const bare = (state: string) => state.replace(/\[.*/, '');
/** 每种状态算哪一类：0 空和贴着的薄片、花草、一层雪，1 树，2 血肉的整块半砖，3 别的实心 */
export const kindOf = (state: string): 0 | 1 | 2 | 3 => {
  const id = bare(state);
  return loose.test(id) ? 0 : id.startsWith('biomancy:') ? 2 : tree.test(id) ? 1 : 3;
};

/** 每列地面的顶（最高的实心格 y + 1，不算树、花草、雪层）；want 给要认的类，默认血肉和别的实心都算 */
export const surfaceTops = (c: Columns, want: readonly number[] = [2, 3]): Int32Array => {
  const ok = c.states.map((s) => want.includes(kindOf(s)));
  return Int32Array.from(c.runs, (col) => {
    let top = c.maxY;
    for (let k = 0; k < col.length; k += 3) {
      if (ok[col[k + 1]!]) return top;
      top = col[k]!;
    }
    return c.minY;
  });
};
