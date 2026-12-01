// anim world structure：从存档（或地形包）导出一块方块成 Sponge .schem（版本 3，带群系），给作品覆盖层贴结构（pipeline/世界/远景/贴结构.ts）。
// 空气、skip 的方块、hide 盒里的格写成结构空位（贴的时候不动原来的方块），再裁到剩下方块的包围盒；最小角的游戏坐标打出来，摆放照它算。
// skip 的写法同 mcai mesh：方块 id 冒号后面、方括号前面的部分，* 通配。
import type { CompactStructure } from '../编辑/结构.ts';
import type { BlockSource } from './源.ts';

/** 游戏坐标的方块盒，两端都含 */
export type BlockBox = [number, number, number, number, number, number];
export type ExportedStructure = { structure: Omit<CompactStructure, 'blockEntityCount' | '格式'>; min: [number, number, number]; blockCount: number; missingColumns: number; states: Map<string, number> };

export const exportStructure = (src: BlockSource, [x1, y1, z1, x2, y2, z2]: BlockBox, skip: RegExp | null, hide: BlockBox[]): ExportedStructure => {
  const xs: number[] = [], ys: number[] = [], zs: number[] = [], st: number[] = [], bi: number[] = [];
  const palette: string[] = [], biomePalette: string[] = [];
  const stateIds = new Map<string, number>(), biomeIds = new Map<string, number>(), states = new Map<string, number>();
  const intern = (m: Map<string, number>, list: string[], k: string) => {
    let i = m.get(k);
    if (i === undefined) m.set(k, (i = list.push(k) - 1));
    return i;
  };
  const skipped = new Map<string, boolean>();
  const isSkipped = (s: string) => {
    let v = skipped.get(s);
    if (v === undefined) skipped.set(s, (v = !!skip && skip.test(s.replace(/^[^:]*:|\[.*$/g, ''))));
    return v;
  };
  const hidden = (x: number, y: number, z: number) => hide.some(([a, b, c, d, e, f]) => x >= a && x <= d && y >= b && y <= e && z >= c && z <= f);
  let missingColumns = 0;
  for (let z = z1; z <= z2; z++)
    for (let x = x1; x <= x2; x++) {
      const col = src.列(x, z);
      if (!col) {
        missingColumns++;
        continue;
      }
      for (const seg of col.segment) {
        if (!seg.state || seg.state === 'minecraft:air' || isSkipped(seg.state)) continue;
        for (let y = Math.max(seg.bottom, y1); y <= Math.min(seg.topY, y2); y++) {
          if (hidden(x, y, z)) continue;
          xs.push(x), ys.push(y), zs.push(z);
          st.push(intern(stateIds, palette, seg.state));
          bi.push(seg.biome ? intern(biomeIds, biomePalette, seg.biome) : 0);
          states.set(seg.state, (states.get(seg.state) ?? 0) + 1);
        }
      }
    }
  if (!xs.length) throw new Error('范围里一块要导的方块都没有');
  // 几十万个数，不能展开进 Math.min（参数个数有上限）
  const range = (a: number[]) => a.reduce(([l, h], v) => [Math.min(l, v), Math.max(h, v)], [Infinity, -Infinity]);
  const [[lx, hx], [ly, hy], [lz, hz]] = [range(xs), range(ys), range(zs)] as [number, number][];
  const lo = [lx!, ly!, lz!] as [number, number, number];
  const size = [hx! - lx! + 1, hy! - ly! + 1, hz! - lz! + 1] as [number, number, number];
  // 调色表 0 留给空位
  const ids = new Int32Array(size[0] * size[1] * size[2]), biomes = new Int32Array(ids.length);
  for (let n = 0; n < xs.length; n++) {
    const at = ((ys[n]! - lo[1]) * size[2] + (zs[n]! - lo[2])) * size[0] + (xs[n]! - lo[0]);
    ids[at] = st[n]! + 1;
    biomes[at] = bi[n]!;
  }
  if (!biomePalette.length) biomePalette.push('minecraft:plains');
  return { structure: { size, palette: [null, ...palette], ids, biomePalette, biomeIds: biomes }, min: lo, blockCount: xs.length, missingColumns, states };
};
