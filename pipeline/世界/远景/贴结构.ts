// 作品覆盖层贴结构：把 anim world structure 导出的 .schem 原样摆进覆盖层（终焉高原城堡从叠画的方块网格改成世界里的方块，用户 12-01 选的做法）。
// 第 0 级逐格写；第 1 级起只重算脚下有格子变了的粗格，照烘焙一级级合并的规矩（烘焙/合并.ts：Voxy Mipper，2×2×2 子格先比不透明度再比位序，不做发光优先，暮色不开），
// 子格取覆盖层最终的上一级（挖、整平、贴过、重算过的），没变的粗格原样。结构空位不动原来的方块。
// 区段只存地表附近：贴到存的最高一格以上就把这个区段往上扩；区段 k底 以下当实心、没存。第 0 级结构里有不是整格不透明的格（水、洞里的空气）落到 k底 以下的，
// 把那个区段往下扩到结构的底，新扩的层先填可见变换的填充（埋住的换石头，同 烘焙/转码.ts 的 legacyFill），再贴（娜迦庭院西边的水沟比新世界存的深）；
// 只有整格不透明的落到 k底 以下就不扩，跳过（贴不贴一样）。粗级 k底 以下的子格不知道是什么，留原样不重算（打个数）。
import type { SectionId } from '../../../engine/voxel/区段.ts';
import type { VoxelGrid } from '../../../engine/voxel/生成.ts';
import type { CompactStructure } from '../编辑/结构.ts';
import type { EntryTable } from '../烘焙/条目.ts';
import type { VoxelLib } from '../体素库.ts';
import type { BlockBox } from '../查询/导出结构.ts';

/** 地形改动里登记的一处：file 是 asset:<id>（.schem），at 是结构最小角摆到的游戏坐标；
 *  seedAt 是导出时最小角在原存档里的游戏坐标：随机模型（石头正反、符文砖……）照原处的坐标挑好、写死成「状态#n」（真实方块表.ts 的 pinState），
 *  搬了家的结构和在原处（叠画网格时）看到的一样；不给就照新位置挑 */
//  only、hide（原存档的游戏坐标，两端都含，要给 seedAt）：只贴 only 盒里的格、hide 盒里的格不贴——叠画网格时按方块藏掉的（核心外、归边）、
//  只拿网格的一块搬去别处画的（娜迦庭院挪门），照样做；hide 可以几千个盒子，先铺成结构那么大的掩码
export type PasteOptions = { seedAt?: [number, number, number]; only?: BlockBox; hide?: BlockBox[] };
export type StructurePaste = { name: string; file: string; at: [number, number, number] } & PasteOptions;
/** 拿在手里、等贴完再编码的区段：palette 是 (状态号, 群系号) 交替，号是作品表的（底包的号是它的前缀），grid.vox 存的是 palette 的下标 */
export type HeldSection = { id: SectionId; grid: VoxelGrid; palette: number[] };

const unknown = 0xffff; // 区段 k底 以下或这一级没有区段
const cells = 64; // engine/voxel/区段.ts 的 sectionCells

/** 场景格范围（第 0 级、半开）：结构摆进包坐标后的外包盒 */
export const pasteBounds = (s: Pick<CompactStructure, 'size'>, at: [number, number, number], origin: [number, number, number]) => {
  const [ox, oy, oz] = origin, [w, h, l] = s.size;
  return { x0: at[0] - ox, x1: at[0] - ox + w, y0: oz - at[2] - l, y1: oz - at[2], z0: at[1] - oy, z1: at[1] - oy + h };
};
export type PasteBounds = ReturnType<typeof pasteBounds>;
/** 第 L 级的区段 (i, j) 的核心碰不碰得到外包盒 */
export const sectionHitsBounds = (id: SectionId, b: PasteBounds) => {
  const w = cells * 2 ** id.L;
  return id.i * w < b.x1 && (id.i + 1) * w > b.x0 && id.j * w < b.y1 && (id.j + 1) * w > b.y0;
};

/** sections：有格子变了的区段键（区段.ts 的 sectionKey） */
export type PasteReport = { blocks: number; buried: number; changed: number[]; keptUnknown: number; grown: number; lowered: number; sections: string[] };

/** 贴一处结构；held 里各级碰到外包盒的区段原地改（扩高、加色板项），返回每级变了几格 */
/** fill：可见变换的填充（世界声明，没有就石头），往下扩的区段新层填它 */
export const pasteStructure = (lib: VoxelLib, table: EntryTable, coarsest: number, origin: [number, number, number], s: CompactStructure, at: [number, number, number], held: Map<string, HeldSection>, fill: string, opts: PasteOptions = {}): PasteReport => {
  const { seedAt, only, hide } = opts;
  if ((only || hide?.length) && !seedAt) throw new Error('贴结构：only、hide 是原存档的坐标，要同时给 seedAt');
  const [sw, sh, sl] = s.size;
  let skipMask: Uint8Array | null = null;
  if (hide?.length) {
    skipMask = new Uint8Array(sw * sh * sl);
    for (const [x1, y1, z1, x2, y2, z2] of hide)
      for (let sy = Math.max(0, y1 - seedAt![1]); sy <= Math.min(sh - 1, y2 - seedAt![1]); sy++)
        for (let sz = Math.max(0, z1 - seedAt![2]); sz <= Math.min(sl - 1, z2 - seedAt![2]); sz++)
          skipMask.fill(1, (sy * sl + sz) * sw + Math.max(0, x1 - seedAt![0]), (sy * sl + sz) * sw + Math.min(sw - 1, x2 - seedAt![0]) + 1);
  }
  const outsideOnly = (sx: number, sy: number, sz: number) => {
    if (!only) return false;
    const x = seedAt![0] + sx, y = seedAt![1] + sy, z = seedAt![2] + sz;
    return x < only[0] || x > only[3] || y < only[1] || y > only[4] || z < only[2] || z > only[5];
  };
  const b = pasteBounds(s, at, origin);
  const pasted = (n: number, sx: number, sy: number, sz: number) => {
    const raw = s.palette[s.ids[n]!];
    return raw !== null && raw !== undefined && !skipMask?.[n] && !outsideOnly(sx, sy, sz) ? raw : null;
  };
  const opaqueCache = new Map<string, boolean>();
  const opaque = (raw: string) => {
    let o = opaqueCache.get(raw);
    if (o === undefined) opaqueCache.set(raw, (o = lib.knowledge.opaque[lib.knowledge.voxelValue(raw)] === 15));
    return o;
  };
  // 第 0 级区段往下扩（见文件头），返回扩了几个
  const lowerFloors = (level: HeldSection[], cells: number) => {
    const byColumn = new Map(level.map((h) => [`${h.id.i},${h.id.j}`, h]));
    const need = new Map<HeldSection, number>();
    const [w, hgt, l] = s.size;
    for (let sy = 0; sy < hgt; sy++)
      for (let sz = 0; sz < l; sz++)
        for (let sx = 0; sx < w; sx++) {
          const raw = pasted((sy * l + sz) * w + sx, sx, sy, sz);
          if (raw === null || opaque(raw)) continue;
          const gi = b.x0 + sx, gj = b.y1 - 1 - sz, gk = b.z0 + sy;
          const h = byColumn.get(`${Math.floor(gi / cells)},${Math.floor(gj / cells)}`);
          if (!h || gk >= h.grid.origin[2]) continue;
          need.set(h, Math.min(need.get(h) ?? Infinity, b.z0));
        }
    if (!need.size) return 0;
    const fillState = table.internState(fill);
    for (const [h, bottom] of need) {
      const g = h.grid, d = g.origin[2] - bottom, layer = g.nx * g.ny;
      let p = 0;
      while (p < h.palette.length / 2 && (h.palette[2 * p] !== fillState || h.palette[2 * p + 1] !== 65535)) p++;
      if (p === h.palette.length / 2) h.palette.push(fillState, 65535);
      const vox = new Uint16Array(layer * (g.nz + d)).fill(p, 0, layer * d);
      vox.set(g.vox, layer * d);
      h.grid = { ...g, origin: [g.origin[0], g.origin[1], bottom], nz: g.nz + d, vox };
    }
    return need.size;
  };
  const unit = 2 ** coarsest;
  const lo = (v: number) => Math.floor(v / unit) * unit, hi = (v: number) => Math.ceil(v / unit) * unit;
  // 对齐到最粗一格：每一级的范围都是整格，粗格的 8 个子格都在范围里
  const R = { x0: lo(b.x0), x1: hi(b.x1), y0: lo(b.y0), y1: hi(b.y1), z0: lo(b.z0), z1: hi(b.z1) };
  const sections = [...held.values()];
  const entryOf = (st: number, bi: number) => table.internEntry(st, bi);
  const report: PasteReport = { blocks: 0, buried: 0, changed: [], keptUnknown: 0, grown: 0, lowered: 0, sections: [] };
  let prev: { v: Uint16Array; dirty: Uint8Array; nx: number; ny: number; nz: number } | null = null;
  for (let L = 0; L <= coarsest; L++) {
    const c = 2 ** L, nx = (R.x1 - R.x0) / c, ny = (R.y1 - R.y0) / c, nz = (R.z1 - R.z0) / c;
    const rx = R.x0 / c, ry = R.y0 / c, rz = R.z0 / c;
    const v = new Uint16Array(nx * ny * nz).fill(unknown), dirty = new Uint8Array(v.length), covered = new Uint8Array(nx * ny);
    const at3 = (i: number, j: number, k: number) => (k * ny + j) * nx + i;
    const level = sections.filter((h) => h.id.L === L);
    if (L === 0) report.lowered = lowerFloors(level, cells);
    // 覆盖层眼下的样子（挖过、整平过）
    for (const h of level) {
      const g = h.grid, k0 = g.origin[2] / c, entries = Array.from({ length: h.palette.length / 2 }, (_, p) => entryOf(h.palette[2 * p]!, h.palette[2 * p + 1]!));
      for (let y = 1; y <= cells; y++) {
        const j = h.id.j * cells + y - 1 - ry;
        if (j < 0 || j >= ny) continue;
        for (let x = 1; x <= cells; x++) {
          const i = h.id.i * cells + x - 1 - rx;
          if (i < 0 || i >= nx) continue;
          covered[j * nx + i] = 1;
          for (let k = 0; k < nz; k++) {
            const kk = k + rz - k0;
            v[at3(i, j, k)] = kk < 0 ? unknown : kk >= g.nz ? 0 : entries[g.vox[(kk * g.ny + y) * g.nx + x]!]!;
          }
        }
      }
    }
    if (L === 0) {
      const [w, hgt, l] = s.size;
      const cache = new Map<string, number>();
      for (let sy = 0; sy < hgt; sy++)
        for (let sz = 0; sz < l; sz++)
          for (let sx = 0; sx < w; sx++) {
            const n = (sy * l + sz) * w + sx, raw = pasted(n, sx, sy, sz);
            if (raw === null) continue;
            const st = seedAt ? lib.blockTable.pinState(raw, seedAt[0] + sx, seedAt[1] + sy, seedAt[2] + sz) : raw;
            const bId = s.biomeIds?.[n] ?? -1, key = `${st}|${bId}`;
            let e = cache.get(key);
            if (e === undefined) cache.set(key, (e = entryOf(table.internState(st), bId >= 0 ? table.internBiome(s.biomePalette![bId]!) : 65535)));
            const a = at3(b.x0 + sx - rx, b.y1 - 1 - sz - ry, b.z0 + sy - rz);
            if (v[a] === unknown) {
              if (!covered[a % (nx * ny)]) throw new Error(`结构第 (${sx}, ${sy}, ${sz}) 格落在底包没有的区段里`);
              if (table.entryOpaque[e] !== 15) throw new Error(`结构第 (${sx}, ${sy}, ${sz}) 格（${st}）落在区段 k底 以下，区段没往下扩`);
              report.buried++;
              continue;
            }
            report.blocks++;
            if (v[a] !== e) (v[a] = e), (dirty[a] = 1);
          }
    } else {
      // 只看子格有变的粗格；子格先比不透明度、再按位序（东 > 上 > 南），同 合并.ts 的 mergeLevel
      const p = prev!, { entryAsAir, entryOpaque } = table, mergeKey = lib.knowledge.mergeKey;
      const todo = new Set<number>();
      for (let n = 0; n < p.dirty.length; n++) {
        if (!p.dirty[n]) continue;
        const i = n % p.nx, j = Math.floor(n / p.nx) % p.ny, k = Math.floor(n / (p.nx * p.ny));
        todo.add(at3(i >> 1, j >> 1, k >> 1));
      }
      for (const a of todo) {
        const i = a % nx, j = Math.floor(a / nx) % ny, k = Math.floor(a / (nx * ny));
        if (v[a] === unknown) { report.keptUnknown++; continue; }
        let best = 0, pick = 0, blind = false;
        for (let dz = 0; dz < 2; dz++)
          for (let dy = 0; dy < 2; dy++)
            for (let dx = 0; dx < 2; dx++) {
              const e = p.v[((2 * k + dz) * p.ny + 2 * j + dy) * p.nx + 2 * i + dx]!;
              if (e === unknown) blind = true;
              else if (!entryAsAir[e]) {
                const key = mergeKey(entryOpaque[e]!, 1, dx, dy, dz, 0);
                if (key > best) (best = key), (pick = e);
              }
            }
        if (blind) { report.keptUnknown++; continue; }
        if (v[a] !== pick) (v[a] = pick), (dirty[a] = 1);
      }
    }
    // 写回这一级的区段
    let changed = 0;
    for (const h of level) {
      const g0 = h.grid, k0 = g0.origin[2] / c;
      const index = new Map<number, number>();
      for (let p = 0; p < h.palette.length / 2; p++) index.set(h.palette[2 * p]! * 65536 + h.palette[2 * p + 1]!, p);
      const paletteOf = (e: number) => {
        const key = table.entryState[e]! * 65536 + table.entryBiome[e]!;
        let p = index.get(key);
        if (p === undefined) index.set(key, (p = h.palette.push(table.entryState[e]!, table.entryBiome[e]!) / 2 - 1));
        return p;
      };
      const writes: [number, number, number, number][] = [];
      let top = g0.nz;
      for (let y = 1; y <= cells; y++) {
        const j = h.id.j * cells + y - 1 - ry;
        if (j < 0 || j >= ny) continue;
        for (let x = 1; x <= cells; x++) {
          const i = h.id.i * cells + x - 1 - rx;
          if (i < 0 || i >= nx) continue;
          for (let k = 0; k < nz; k++) {
            const a = at3(i, j, k);
            if (!dirty[a]) continue;
            const kk = k + rz - k0;
            writes.push([x, y, kk, v[a]!]);
            if (v[a]) top = Math.max(top, kk + 1);
          }
        }
      }
      if (!writes.length) continue;
      if (top > g0.nz) {
        const vox = new Uint16Array(g0.nx * g0.ny * top);
        vox.set(g0.vox);
        h.grid = { ...g0, nz: top, vox };
        report.grown++;
      }
      const g = h.grid;
      for (const [x, y, kk, e] of writes) {
        if (kk >= g.nz) continue; // 存的范围以上本来就是空气
        g.vox[(kk * g.ny + y) * g.nx + x] = paletteOf(e);
        // 列里最高的整格方块可能换了，海底层不再算（同 导入区段.ts 挖框）
        if (g.floorRaise) g.floorRaise[y * g.nx + x] = 0;
      }
      changed += writes.length;
      report.sections.push(lib.sections.sectionKey(h.id));
    }
    report.changed.push(changed);
    prev = { v, dirty, nx, ny, nz };
  }
  return report;
};
