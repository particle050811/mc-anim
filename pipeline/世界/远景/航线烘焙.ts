// 世界底包（一个维度一个包，docs/决策/0018-统一渲染存档格式.md）只合并存档、远地标（暮色）和存档外照抄或模拟的区段，不读作品登记。
// 主世界另把交界修正带进存档外的地面（farView.seamOf），粗级补水面、海草、地面草（farView.coarseColor，engine/voxel/粗级补色.ts）烘进包里，渲染时不再补。
import fs from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import type { SectionId } from '../../../engine/voxel/区段.ts';
import type { BoundaryColumns, RouteIndex } from '../../../engine/voxel/航线区段包.ts';
import type { SectionContext } from '../../../engine/voxel/导入区段.ts';
import { modelFileName } from '../../../engine/voxel/区段模型.ts';
import { loadFarVoxelLib } from '../体素库.ts';
import { EntryTable } from '../烘焙/条目.ts';
import { encodeSection, gridData } from '../烘焙/区段编码.ts';
import { walkSections, readPackModel } from '../烘焙/读区段.ts';
import { readPackDoc, writePackDoc } from '../烘焙/包信息.ts';
import { readTerrainTable, registerTerrainEntry, versionDir, release, packManifest, type TerrainRecord } from '../版本.ts';
import { compareTrimmed, keepTable, writeTrimmed, routeTrimMethod } from '../裁级/裁剪.ts';
import { nodeDataSource } from '../node数据源.ts';
import { draftRoot } from '../../环境/配置.ts';
import { farSectionData } from './区段烘焙.ts';
import type { WorldDecl } from '../声明.ts';
import { copyTerrain, parentTerrain } from './照抄.ts';
import { trueSurface, type Surface } from './真实地面.ts';
import type { CoarseHeightMap, SectionData } from '../../../engine/voxel/区段包.ts';
import type { DistantGrid } from '../../../engine/voxel/远景.ts';
import type { FarVoxelLib } from '../体素库.ts';

// 看片分界：L3 替换会明显改变两帧望远的林冠；L4 起基本只改地平线。正式保真版不按这道门槛替换。
export const simulateFromLevel = 4;
export const routeIndexFile = '航线.json.gz';
const maskText = (mask: Uint8Array) => {
  const bits = Buffer.alloc(Math.ceil(mask.length / 8));
  mask.forEach((v, c) => (bits[c >> 3]! |= v << (c & 7)));
  return bits.toString('base64');
};
const idFromKey = (key: string): SectionId => {
  const [L, i, j] = key.split('|').map(Number) as [number, number, number];
  return { L, i, j };
};

/**
 * 粗级补色（engine/voxel/粗级补色.ts）：块解成体素、补上、再编回去；补的方块按（状态、群系）进色板，颜色读包时算。没补上东西的原样返回（存档字节照旧用）。
 * want 只补这些列
 */
const coarseColorizer = (lib: FarVoxelLib, table: EntryTable, coarse: CoarseHeightMap, grid: DistantGrid, origin: [number, number, number]) => {
  const P = lib.sectionPack, white: [number, number, number] = [255, 255, 255];
  let value = new Uint16Array(0);
  const tables = { value, 色: () => white };
  return (data: SectionData, want?: (c: number) => boolean): SectionData => {
    if (data.L < 1) return data;
    if (value.length < table.stateList.length) {
      const grown = new Uint16Array(table.stateList.length);
      grown.set(value);
      for (let s = value.length; s < grown.length; s++) grown[s] = lib.blockTable.voxelFromState(table.stateList[s]!);
      tables.value = value = grown;
    }
    const v = P.sectionToVoxels(data, tables);
    v.waterLevel = grid.seaLevel - origin[1];
    const pairs = Array.from(data.palette), added = new Map<string, number>();
    const add = (state: string, biome: string | null) => {
      const k = `${state}|${biome}`;
      let n = added.get(k);
      if (n === undefined) {
        n = pairs.length / 2;
        pairs.push(table.internState(state), biome === null ? P.noBiome : table.internBiome(biome));
        v.palette.push({ v: lib.blockTable.voxelFromState(state), c: white });
        added.set(k, n);
      }
      return n;
    };
    // 海底层抬的是每列最高的整格方块：补色把那块上面的空格补成水、冰（跨海面那格）时，最高的整格方块换了，这列不再抬
    const raised = v.floorRaise, full = lib.blockTable.blockProps.full, cols = v.nx * v.ny;
    const floorOf = (c: number) => {
      let k = v.nz - 1;
      while (k >= 0 && !(v.vox[k * cols + c] && full[v.palette[v.vox[k * cols + c]!]!.v])) k--;
      return k;
    };
    const before = raised ? Int32Array.from(raised, (r, c) => (r ? floorOf(c) : -1)) : undefined;
    lib.coarseColor.fillCoarseColor(v, coarse, grid, origin, add, want);
    if (raised && added.size) raised.forEach((r, c) => { if (r && floorOf(c) !== before![c]) raised[c] = 0; });
    return added.size ? gridData({ L: data.L, i: data.i, j: data.j }, v, pairs) : data;
  };
};

export const bakeRoutePacks = async (world: WorldDecl, used: Set<string>, levels: number[], scratchDir?: string, copy = false) => {
  const far = world.farView!,
    pack = far.sectionPack!,
    scratch = scratchDir ?? path.join(draftRoot(), `工作-合包-${pack}`),
    base = world.pack[0]!.name,
    land = far.landmarkPack;
  const lib = await loadFarVoxelLib(),
    P = lib.sectionPack;
  // 并列也给主世界渲染使用，加载方块表的 Node 钩子注册完才能导入。
  const { emptyColumns, mergeColumns } = lib.merge;
  const { sectionKey } = lib.sections;
  const registry = readTerrainTable().pack,
    dir = (n: string) => versionDir(n, registry[n]!.version);
  const info = readPackDoc(lib, dir(base)),
    lm = land ? readPackDoc(lib, dir(land)) : undefined,
    model = readPackModel(dir(base));
  const { origin, coarsestLevel } = info,
    [ox, oy, oz] = origin;
  if (lm && (origin.some((v, i) => v !== lm.origin[i]) || coarsestLevel !== lm.coarsestLevel)) throw Error('存档包、远地标的原点和最粗级必须相同');
  const farDir = `terrain/${far.pack}/${registry[far.pack]!.version}`;
  const grid = await lib.distant.readDistantGrid(nodeDataSource(), farDir, far.pack);
  const seam = far.seamOf ? await lib.seam.readSeam(nodeDataSource(), farDir, far.seamOf) : null;
  if (far.seamOf && !seam) throw Error(`${far.pack} 里没有 交界.${far.seamOf}.*（世界声明的 远景.seamOf）`);
  if (seam && !lib.seam.seamBasisMatches(seam, info.maps.coarse, grid)) console.warn(`交界修正 交界.${far.seamOf} 不是按现在的 ${base}、${far.pack} 算的，交界会有台阶`);
  const correction = seam ? lib.seam.seamCorrection(seam, origin) : undefined;
  const table = new EntryTable(lib.knowledge);
  info.state.forEach((s) => table.internState(s));
  info.biome.forEach((b) => table.internBiome(b));
  const stateMap = lm ? lm.state.map((s) => table.internState(s)) : [],
    biomeMap = lm ? lm.biome.map((b) => table.internBiome(b)) : [];
  const cleanContext = (source: typeof info): SectionContext => ({ info: source, tables: P.buildPackTables(source), variesByPos: [], cutBoxes: [], flattenAreas: [] });
  const baseContext = cleanContext(info), landmarkContext = lm ? cleanContext(lm) : baseContext;
  // 完整版留原来可查的真实区段；存档外只做航线及其所有祖先，另铺全幅最粗一级。不是把整个远景生成 L0。
  type Raw = ReturnType<typeof walkSections> extends Generator<infer T> ? T : never;
  const originals = new Map<string, { row: Raw; base: boolean }>();
  for (const name of land ? [land, base] : [base]) for (const row of walkSections(lib, dir(name))) originals.set(sectionKey(row.id), { row, base: name === base });
  const keys = new Set([...originals.keys(), ...used]);
  for (const key of keys) {
    const q = idFromKey(key);
    if (q.L < coarsestLevel) keys.add(sectionKey({ L: q.L + 1, i: q.i >> 1, j: q.j >> 1 }));
  }
  const w = 64 * 2 ** coarsestLevel;
  for (let i = Math.floor((grid.x0 - ox) / w); i <= Math.floor((grid.x0 + (grid.nx - 1) * grid.step - ox) / w); i++)
    for (let j = Math.floor((oz - grid.z0 - (grid.nz - 1) * grid.step) / w); j <= Math.floor((oz - grid.z0) / w); j++)
      keys.add(sectionKey({ L: coarsestLevel, i, j }));
  const coarse = info.maps.coarse,
    cell = coarse.cell,
    step = 32;
  // 旧远景只在 32 米选级格点采样，扩展范围内永远优先用原来的 16 米格；两图都不取平均。
  const x0 = Math.floor((grid.x0 - ox - grid.step) / step) * step,
    y0 = Math.floor((oz - grid.z0 - grid.nz * grid.step) / step) * step;
  const nx = Math.ceil((grid.x0 + grid.nx * grid.step - ox - x0) / cell) + 2,
    ny = Math.ceil((oz - grid.z0 + grid.step - y0) / cell) + 2;
  const fallback = lib.sampler.fallbackSampler({ ...coarse, nx: 0, ny: 0 }, grid, seam, origin);
  const height = Int16Array.from({ length: nx * ny }, (_, n) => {
    const x = x0 + (n % nx) * cell,
      y = y0 + Math.floor(n / nx) * cell;
    const v = P.coarseHeightAt(coarse, x, y);
    return v === -Infinity ? fallback(Math.floor(x / step) * step, Math.floor(y / step) * step) : v;
  });
  const max = (h: Int16Array) => h.reduce((a, b) => Math.max(a, b), -Infinity),
    maxTop = lib.sampler.fallbackHeightRange([-32, max(coarse.height)], grid, origin, far.treeHeight ?? 50, lm ? max(lm.maps.coarse.height) : -Infinity)[1];
  fs.mkdirSync(scratch, { recursive: true });
  const root = fs.mkdtempSync(path.join(scratch, '航线包-')),
    stages = levels.map((L, n) => {
      const folder = path.join(root, String(n));
      fs.mkdirSync(folder);
      return { L, folder, simulated: [] as string[] };
    });
  const edges: Record<string, BoundaryColumns> = {};
  // 照抄样本池按世界声明 farView.copyPool 那一版存档包、远景网格挑；色板换成本次 table 的号
  const poolDir = () => {
    const d = versionDir(base, far.copyPool!.save);
    if (!fs.existsSync(d)) throw Error(`照抄样本池要的 ${base}@${far.copyPool!.save} 不在 ${d}（世界声明 farView.copyPool）`);
    return d;
  };
  const poolGrid = async () => {
    const d = `terrain/${far.pack}/${far.copyPool!.far}`;
    if (!fs.existsSync(versionDir(far.pack, far.copyPool!.far))) throw Error(`照抄样本池要的 ${far.pack}@${far.copyPool!.far} 不在（世界声明 farView.copyPool）`);
    return lib.distant.readDistantGrid(nodeDataSource(), d, far.pack);
  };
  const poolDoc = () => readPackDoc(lib, poolDir());
  const poolRows = () => {
    const dir = poolDir(), doc = poolDoc();
    if (doc.origin.some((v, i) => v !== origin[i])) throw Error(`照抄样本池 ${base}@${far.copyPool!.save} 的原点和现在的存档包不同`);
    const states = doc.state.map((s) => table.internState(s)), biomes = doc.biome.map((b) => table.internBiome(b));
    return [...walkSections(lib, dir)].map((row) => ({ id: row.id, 取: () => { const data = row.取(); return { ...data, palette: data.palette.map((v, n) => n % 2 ? (v === P.noBiome ? v : biomes[v]!) : states[v]!) }; } }));
  };
  // 改前那版存档包的群系表里有的用它的号，新出的群系接在后面
  const poolBiomeIndex = (names: string[]) => {
    const index = new Map(names.map((b, n) => [b, n]));
    return (biome: string) => index.get(biome) ?? names.length + table.internBiome(biome);
  };
  const copyLeaf = copy && copyTerrain(lib, table, grid, origin, far.copyPool ? poolRows() : [...originals.values()].filter(v => v.base).map(v => v.row), world.visible.faithful.map(v => v.boxes), correction, far.copyPool ? await poolGrid() : grid, far.copyPool ? poolBiomeIndex(poolDoc().biome) : undefined);
  const colorize = far.coarseColor ? coarseColorizer(lib, table, coarse, grid, origin) : undefined;
  const surfacePack = !!(copy && far.coarseSurface), seabedPack = !!(copy && (far.coarseSeabed || surfacePack));
  const cache = new Map<string, SectionData>();
  // 存档里修过真实高度的粗级区段（真实地面.ts），编好的字节；masks：存档区段里空着、拿存档外补的列
  const fixedBytes = new Map<string, Uint8Array>(), masks = new Map<string, Uint8Array>();
  const copied = (id: SectionId): SectionData => {
    const key = sectionKey(id), cached = cache.get(key);
    if (cached) return cached;
    if (!copyLeaf) throw Error('未启用照抄');
    const item = originals.get(key);
    const fill = () => id.L > 3 ? parentTerrain(lib, table, id, copied, far.coarseSeabed) : copyLeaf(id);
    let data: SectionData;
    const fixed = fixedBytes.get(key);
    if (!item) data = fill();
    else if (fixed) data = lib.sectionDecoder.decodeSection(fixed, id, model);
    else {
      data = item.row.取();
      const vox = lib.imported.importedSectionVoxels(data,item.base ? baseContext : landmarkContext), mask = emptyColumns(vox);
      if (!item.base) data = { ...data, palette: data.palette.map((v,n) => n%2 ? (v === P.noBiome ? v : biomeMap[v]!) : stateMap[v]!) };
      if (mask) {
        if (item.base) { edges[key] = { bottom: vox.origin[2]/vox.cell,nz:vox.nz,empty:maskText(mask) }; masks.set(key, mask); }
        const other = fill();
        const sv = P.sectionToVoxels(other,{value:new Uint16Array(table.stateList.length),色:()=>[255,255,255]});
        data = gridData(id,mergeColumns(vox,sv,mask),[...data.palette,...other.palette.slice(2),table.internState('minecraft:stone'),P.noBiome]);
      }
    }
    if (cache.size >= 512) cache.delete(cache.keys().next().value!);
    cache.set(key,data);
    return data;
  };
  if (surfacePack) {
    // 存档包烘的时候已经修过一遍格子（真实地面.ts 文件头「修两遍」），这里再修格子不变，补上海底层和存档边上拿存档外补了列的。
    // 从第 1 级往上一级级修：父级读子级修过的地面。子级的地面只留上一级的（存档里的）和最近用过的（第 0 级、存档外的），一行行往下扫
    const truth = trueSurface(lib, table, grid.seaLevel - 1 - oy), recent = new Map<string, Surface>();
    let below = new Map<string, Surface>();
    const child = (id: SectionId) => {
      const key = sectionKey(id), known = below.get(key) ?? recent.get(key);
      if (known) return known;
      const s = truth.surfaceOf(copied(id));
      if (recent.size >= 6000) recent.delete(recent.keys().next().value!);
      recent.set(key, s);
      return s;
    };
    for (let L = 1; L <= coarsestLevel; L++) {
      const here = new Map<string, Surface>(), ids = [...originals.values()].filter((v) => v.base && v.row.id.L === L).map((v) => v.row.id).sort((a, b) => a.j - b.j || a.i - b.i);
      let changed = 0;
      for (const id of ids) {
        const key = sectionKey(id), raw = copied(id), mask = masks.get(key);
        const data = truth.fix(id, raw, child, mask ? (c) => !mask[c] : undefined);
        if (data !== raw) {
          fixedBytes.set(key, encodeSection(data, model));
          cache.set(key, data);
          changed++;
        }
        here.set(key, truth.surfaceOf(data));
      }
      below = here;
      recent.clear();
      console.log(`存档里的粗级照真实高度：L${L} 改了 ${changed}/${ids.length} 个区段`);
    }
  }
  const keep = await keepTable(used, keys, coarsestLevel, coarsestLevel),
    tiles = new Map<string, SectionId[]>();
  for (const key of keys) {
    const q = idFromKey(key),
      { ti, tj } = P.sectionInTile(q, coarsestLevel),
      f = P.tileFileName(ti, tj);
    if (!tiles.has(f)) tiles.set(f, []);
    tiles.get(f)!.push(q);
  }
  try {
    for (const [file, ids] of tiles) {
      const { ti, tj } = P.sectionInTile(ids[0]!, coarsestLevel),
        parts = stages.map(() => [] as { id: SectionId; bytes: Uint8Array }[]);
      for (const id of ids) {
        const key = sectionKey(id),
          original = originals.get(key);
        if (copy) {
          const data = copied(id), final = colorize ? colorize(data) : data;
          const unchanged = final === data && original?.base && !edges[key];
          parts[0]!.push({id, bytes: unchanged ? fixedBytes.get(key) ?? original.row.bytes : encodeSection(final, model)});
          if (!original) stages[0]!.simulated.push(key);
          continue;
        }
        let realBytes: Uint8Array | undefined, simBytes: Uint8Array | undefined;
        const sim = (mask?: Uint8Array) => lib.distant.distantSection(grid, origin, id, mask ? (c) => !!mask[c] : undefined, correction);
        if (original) {
          const d = original.row.取(),
            ctx = original.base ? baseContext : landmarkContext,
            v = lib.imported.importedSectionVoxels(d, ctx),
            mask = emptyColumns(v);
          if (mask && original.base) edges[key] = { bottom: v.origin[2] / v.cell, nz: v.nz, empty: maskText(mask) };
          if (levels.some((L) => id.L < L)) {
            let data = d;
            const palette = Array.from(d.palette);
            if (!original.base)
              for (let k = 0; k < palette.length; k += 2) {
                palette[k] = stateMap[palette[k]!]!;
                if (palette[k + 1] !== P.noBiome) palette[k + 1] = biomeMap[palette[k + 1]!]!;
              }
            if (mask) {
              const fill = sim(mask),
                sd = farSectionData(lib, table, grid, origin, id, fill);
              // 两边的调色板编号不能互换：给并列函数一份和编码调色板编号相同的体素块，颜色在最后按原群系解。
              const sv = P.sectionToVoxels(sd, { value: new Uint16Array(table.stateList.length), 色: () => [255, 255, 255] });
              const merged = mergeColumns(v, sv, mask);
              data = gridData(id, merged, [...palette, ...sd.palette.slice(2), table.internState('minecraft:stone'), P.noBiome]);
            } else if (!original.base) data = { ...d, palette: Uint16Array.from(palette) };
            // 模拟的列远景自己长了草、画了水，只补存档里的列
            if (colorize) data = colorize(data, mask ? (c) => !mask[c] : undefined);
            realBytes = data === d && original.base ? original.row.bytes : encodeSection(data, model);
          }
        }
        if (!original || levels.some((L) => id.L >= L)) simBytes = encodeSection(farSectionData(lib, table, grid, origin, id, sim()), model);
        stages.forEach((stage, n) => {
          const useSim = !original || id.L >= stage.L;
          if (useSim) stage.simulated.push(key);
          parts[n]!.push({ id, bytes: (useSim ? simBytes : realBytes)! });
        });
      }
      // 粗级海底照子级的包带海底层，块文件整包写格式 6；别的包照旧格式 5，字节不变
      for (const [n, stage] of stages.entries()) fs.writeFileSync(path.join(stage.folder, file), Buffer.concat(P.encodeTile(ti, tj, coarsestLevel, parts[n]!, seabedPack ? P.seabedFormatVersion : P.formatVersion)));
    }
    const records: Record<string, TerrainRecord> = {};
    for (const stage of stages) {
      const level = copy ? 'copy' : Number.isFinite(stage.L) ? String(stage.L) : 'outside';
      const index: RouteIndex = {
        keys: [...keys],
        simulated: stage.simulated,
        edges,
        waterLevel: grid.seaLevel - oy,
        outside: fallback(x0 - step, y0 - step),
        maxTop,
        simulateFromLevel: Number.isFinite(stage.L) ? stage.L : null,
        ...(far.coarseColor ? { waterLevelEverywhere: true } : {}),
      };
      fs.writeFileSync(path.join(stage.folder, routeIndexFile), gzipSync(JSON.stringify(index), { level: 9 }));
      fs.copyFileSync(path.join(dir(base), modelFileName), path.join(stage.folder, modelFileName));
      writePackDoc(lib, stage.folder, {
        dimension: info.dimension,
        origin,
        state: table.stateList,
        biome: table.biomeList,
        coarsestLevel,
        maps: { coarse: { cell, x0, y0, nx, ny, height } },
        extra: { routeIndex: routeIndexFile },
      });
      const full = release(pack, stage.folder),
        registered = await registerTerrainEntry(pack, full.version, {
          source: `${[base, ...(land ? [land] : []), far.pack].map((n) => `${n}@${registry[n]!.version}`).join('、')}；${copy ? '存档边外照抄' : `模拟起级 ${level}`}${far.coarseColor ? '；粗级补色' : ''}${far.coarseSeabed && seabedPack ? '；粗级海底照子级、真实高度' : ''}${surfacePack ? '；存档里的粗级地面、海底照子级真实高度' : ''}${copy && far.copyPool ? `；照抄样本池按 ${base}@${far.copyPool.save}、${far.pack}@${far.copyPool.far}` : ''}`,
          license: registry[base]!.license,
          visibility: '发布',
        });
      const { trimmed: _previousTrim, activePolicy: _policy, policies: _variants, ...entry } = registered;
      const trimmed = path.join(root, '裁级');
      fs.mkdirSync(trimmed);
      const keepSha256 = await writeTrimmed(full.目录, { pack, record: entry }, keep, trimmed, routeTrimMethod);
      const check = await compareTrimmed(full.目录, trimmed);
      if (check.problems.length) throw Error(check.problems.join('\n'));
      const t = release(pack, trimmed),
        manifest = await packManifest(t.目录);
      records[level] = { ...entry, trimmed: { version: t.version, from: full.version, method: routeTrimMethod, keepSha256, ...manifest } };
      console.log(`模拟起级 ${level}：完整 ${full.version} ${entry.size} B，正式 ${t.version} ${manifest.size} B，核对 ${check.checked} 个区段`);
    }
    return records;
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
};
