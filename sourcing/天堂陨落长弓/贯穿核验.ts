// ./anim --work 天堂陨落长弓 probe <本文件> [地壳.ts 所在目录]
// 每列核对原始存档的非空气格与 L0 体素位置，再用引擎正式挖框函数检查有无洞内残留和洞外误删。
// 下界的取材编辑层只把两种模组岩层换成下界岩，不改变格子占用，因此这里读原始存档。
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { strict as assert } from 'node:assert';

const root = process.env.ANIM_CODE_ROOT!;
const scene = path.join(process.env.ANIM_WORK_ROOT!, '场', '1-天陨');
const { cuts, scars } = await import(pathToFileURL(path.resolve(process.argv[2] ?? scene, '地壳.ts')).href);
const { terrainIds } = await import(path.join(scene, '地形包.ts'));
const { readDecl, regionDir, saveDir } = await import(path.join(root, 'pipeline/世界/声明.ts'));
const { readTerrainTable, versionDir } = await import(path.join(root, 'pipeline/世界/版本.ts'));
const { loadImportedVoxelLib } = await import(path.join(root, 'pipeline/世界/体素库.ts'));
const { walkSections } = await import(path.join(root, 'pipeline/世界/烘焙/读区段.ts'));
const { RegionSource } = await import(path.join(root, 'pipeline/世界/区域源.ts'));
const { columnSegmentCacheDir } = await import(path.join(root, 'pipeline/世界/烘焙/流程.ts'));
const { SaveBlockSource } = await import(path.join(root, 'pipeline/世界/查询/源.ts'));
const { worldSeed } = await import(path.join(root, 'pipeline/世界/存档.ts'));
const lib = await loadImportedVoxelLib(), versions = readTerrainTable().pack;

type Box = { from: number[]; to: number[] };
type Slice = { state: string; bottom: number; topY: number };
for (const realm of ['nether', 'end', 'sky', 'earth'] as const) {
  const pack = terrainIds(realm)[0], version = versions[pack].version, dir = versionDir(pack, version);
  const info = JSON.parse(fs.readFileSync(path.join(dir, '包.json'), 'utf8'));
  const [ox, oy, oz] = info.origin;
  const [floor, ceiling] = realm === 'end' || realm === 'nether' ? [0, 255] : [-64, 319];
  const declaration = readDecl(pack), raw = new SaveBlockSource(
    new RegionSource(regionDir(declaration), worldSeed(saveDir(declaration)), columnSegmentCacheDir()), pack);
  const boxes: Box[] = cuts(realm);
  const sections = new Map<string, Uint8Array>();
  let columns = 0, nonEmpty = 0, rawCount = 0, rawLava = 0, rawBedrock = 0;
  let removed = 0, invisible = 0, remains = 0, extra = 0, mismatched = 0;
  const chunks = new Set<string>();
  const cutBoxes = boxes.map(({ from: [gx, lo, gz], to: [tx, hi, tz] }) => {
    assert.equal(lo, floor);
    assert.equal(hi, ceiling);
    assert(info.visible.faithful.some(([a, b, c, d]: number[]) => a <= gx && b <= gz && c >= tx && d >= tz), '超出保真区');
    const x0 = gx - ox, y0 = oz - 1 - tz, x1 = tx + 1 - ox, y1 = oz - gz;
    for (let i = x0 >> 6; i <= (x1 - 1) >> 6; i++) for (let j = y0 >> 6; j <= (y1 - 1) >> 6; j++) {
      const key = i + ',' + j, mask = sections.get(key) ?? new Uint8Array(4096);
      for (let y = Math.max(0, y0 - j * 64); y < Math.min(64, y1 - j * 64); y++)
        for (let x = Math.max(0, x0 - i * 64); x < Math.min(64, x1 - i * 64); x++) {
          if (mask[64 * y + x]) throw new Error('挖框重合');
          mask[64 * y + x] = 1;
          columns++;
        }
      sections.set(key, mask);
    }
    return { boxes: [x0, y0, lo - oy, x1, y1, hi + 1 - oy], 留: null };
  });
  const count = sections.size;
  const tables = lib.sectionPack.buildPackTables(info);
  const ctx = { info, tables, cutBoxes, flattenAreas: [], variesByPos: info.biome.map(() => false) };
  const ground = new Uint8Array(ceiling - floor + 1);
  for (const section of walkSections(lib, dir)) {
    const { L, i, j } = section.id, key = i + ',' + j;
    if (L !== 0 || !sections.has(key)) continue;
    const mask = sections.get(key)!;
    sections.delete(key);
    const data = section.取();
    assert.equal(data.kBottom + oy, floor, '区段没有保存到维度底层');
    const src = lib.sectionPack.sectionToVoxels(data, tables);
    const dst = lib.imported.importedSectionVoxels(data, ctx);
    for (let c = 0; c < 4096; c++) {
      const u = c & 63, v = c >> 6;
      const x = ox + i * 64 + u, z = oz - (j * 64 + v) - 1, selected = mask[c];
      let n = 0;
      if (selected) {
        const s = raw.列(x, z);
        if (!s) throw new Error('存档缺列 ' + [x, z].join(','));
        ground.fill(0);
        for (const t of s.segment as Slice[]) if (t.state && t.state !== 'minecraft:air') {
          if (t.bottom < floor || t.topY > ceiling) throw new Error('非空气格超出维度高度');
          const length = t.topY - t.bottom + 1;
          n += length;
          ground.fill(1, t.bottom - floor, t.topY - floor + 1);
          if (t.state === 'minecraft:bedrock') rawBedrock += length;
          if (t.state.startsWith('minecraft:lava[')) rawLava += length;
        }
        if (n) {
          chunks.add((x >> 4) + ',' + (z >> 4));
          nonEmpty++;
          rawCount += n;
        }
      }
      let hits = 0;
      for (let k = 0, index = (v + 1) * 66 + u + 1; k < data.nz; k++, index += 66 * 66) {
        const from = src.vox[index], to = dst.vox[index];
        if (!selected) {
          if (from !== to) extra++;
          continue;
        }
        if (to) remains++;
        if ((from ? 1 : 0) !== ground[k]) mismatched++;
        if (from && !to) {
          if (!src.palette[from].v) invisible++;
          hits++;
          removed++;
        }
      }
      if (n !== hits) mismatched++;
    }
  }
  console.log(JSON.stringify({ realm, pack, version, strikes: scars(realm).length, boxes: boxes.length, sections: count,
    columns, nonEmpty, chunks: chunks.size, rawCount, rawBedrock, rawLava, removed, invisible,
    remainingVoxels: remains, changedOutside: extra, mismatched, missingSections: sections.size }));
  assert.equal(sections.size + remains + extra + mismatched, 0);
  assert.equal(rawCount, removed);
}
