// anim world bake 的流程：世界声明 → 读存档（列段缓存）→ 套编辑 → 烘焙 → 发布版本 → 登记。命令.ts 外面套资源闸。
import fs from 'node:fs';
import path from 'node:path';
import { dataPath } from '../../环境/配置.ts';
import { codeRoot } from '../../环境/路径.ts';
import { readEdits, type EditSet } from '../编辑/编辑文件.ts';
import { EditApplier } from '../编辑/套用.ts';
import { RegionSource } from '../区域源.ts';
import { worldSeed } from '../存档.ts';
import { saveFormat } from '../存档格式.ts';
import { regionDir, saveDir, pickPack, editFile, type PackDecl, type WorldDecl } from '../声明.ts';
import { loadFarVoxelLib, loadVoxelLib } from '../体素库.ts';
import { nodeDataSource } from '../node数据源.ts';
import { fixSaveSurface } from '../远景/真实地面.ts';
import { release, newStaging, registerTerrain, registerTerrainEntry, readTerrainTable, type TerrainRecord } from '../版本.ts';
import { bake, type BeforeFinish } from './烘焙.ts';
import { defaultThreads } from './转码.ts';
import { defaultCoarsestLevel } from './写区段.ts';
import type { CoarseHeightMap } from '../../../engine/voxel/区段包.ts';

export const columnSegmentCacheDir = () => dataPath('cache', '列段');
export { defaultThreads };

export type BakeOptions = { pack?: string; save?: string; skipEdits?: boolean; noRegister?: boolean; threads?: number; log: (s: string) => void };
export type PackResult = { pack: string; version: string; 目录: string; priorVersion?: string; entry: TerrainRecord; registered: boolean; editStepCount: number; editWarnings: string[]; missingStateCount: number; missingBiomeCount: number };

/** 包在存档里要读的区域文件 */
const packRegions = (regionSource: RegionSource, b: PackDecl): [number, number][] => regionSource.regionFiles().filter(([rx, rz]) => !b.region || (rx >= b.region.RX[0] && rx <= b.region.RX[1] && rz >= b.region.RZ[0] && rz <= b.region.RZ[1]));

/** 世界的编辑层（没有编辑文件返回 null）；方块状态按方块表校验 */
export const loadEdits = async (w: WorldDecl): Promise<EditSet | null> => {
  const f = editFile(w.displayName);
  if (!fs.existsSync(f)) return null;
  const voxelLib = await loadVoxelLib();
  return readEdits(f, voxelLib.knowledge);
};

export const bakeWorld = async (w: WorldDecl, o: BakeOptions): Promise<PackResult[]> => {
  const worldSaveDir = saveDir(w, o.save);
  const seed = worldSeed(worldSaveDir);
  if (w.seed !== undefined && w.seed !== seed) o.log(`注意：存档 level.dat 的种子是 ${seed}，声明写的是 ${w.seed}`);
  const voxelLib = await loadVoxelLib();
  const edits = o.skipEdits ? null : await loadEdits(w);
  const results: PackResult[] = [];
  for (const b of pickPack(w, o.pack)) {
    const editSet = edits && b.applyEdits ? edits : null;
    // 编辑里 clone、摆结构要读别处的方块：读原样的区域（不套编辑），套用时按步骤先后自己算
    const format = saveFormat(w.saveFormat);
    const editApplier = editSet ? new EditApplier(editSet, new RegionSource(regionDir(w, o.save), seed, columnSegmentCacheDir(), null, format)) : null;
    // 烘焙逐行扫同一块，缓存一排区域和两侧邻圈即可。编辑读取别处原样方块仍用普通查询缓存。
    const rowRegions = Math.ceil(voxelLib.sectionPack.tileSizeOf(defaultCoarsestLevel) / 512) + 2;
    const regionSource = new RegionSource(regionDir(w, o.save), seed, columnSegmentCacheDir(), editApplier ? (r) => editApplier.applyEdits(r) : null, format, rowRegions);
    const regionFiles = packRegions(regionSource, b);
    if (!regionFiles.length) throw new Error(`包 ${b.name}：${regionSource.regionDir} 里没有范围内的区域文件`);
    const threads = o.threads ?? defaultThreads();
    const regions = await regionSource.preRead(regionFiles, threads, o.log);
    if (!regions.length) throw new Error(`包 ${b.name}：范围内 ${regionFiles.length} 个区域文件里没有生成完的区块`);
    if (editSet) o.log(`套编辑 ${path.relative(codeRoot(), editSet.file)}：${editSet.step.length} 条命令`);
    const staging = newStaging(b.name);
    let version: string, dir: string;
    let r: Awaited<ReturnType<typeof bake>>;
    try {
      const t0 = performance.now();
      // 可见变换总是做（用户 11-15 定「这个要用」）：保真范围外埋住的格换填充方块，见 烘焙/可见.ts
      const visible = { fillBlock: w.visible.fillBlock, faithful: w.visible.faithful.map((x) => x.boxes) };
      const beforeFinish = await saveSurfaceFix(w, b, o.log);
      r = await bake({ regions, getRegion: (rx, rz) => regionSource.region(rx, rz), dimension: w.packDimension, origin: b.origin, fullHeight: w.fullHeight, keepBottom: w.keepBottom, glowFirst: w.glowFirst, output: staging.dir, lib: voxelLib, log: o.log, visible, threads, ...(beforeFinish ? { beforeFinish } : {}) });
      o.log(`烘焙完，${((performance.now() - t0) / 1000).toFixed(1)} 秒；${r.blockFileCount} 个块文件，${r.pack.state.length} 种状态、${r.pack.biome.length} 种群系、${r.entryCount} 种条目；缺状态 ${r.missingStates.size} 种、群系 ${r.missingBiomes.size} 种（见 缺失.tsv）`);
      ({ version: version, 目录: dir } = release(b.name, staging.dir));
    } finally {
      staging.放();
    }
    const existing = readTerrainTable().pack[b.name];
    const source = `${b.source ?? `${w.server} ${w.save} 存档，anim world bake ${w.displayName} 烘焙`}${editSet ? `，套编辑 ${path.relative(codeRoot(), editSet.file).split(path.sep).join('/')}（${editSet.step.length} 条命令，sha256 ${editSet.sha256.slice(0, 12)}）` : ''}`;
    const entry = await registerTerrainEntry(b.name, version, { source: source, license: b.license ?? 'LicenseRef-Minecraft-Derived', visibility: b.visibility ?? '发布' });
    const same = existing?.version === version;
    const shouldRegister = !same && !o.noRegister && b.entries;
    if (shouldRegister) registerTerrain(b.name, entry);
    o.log(
      `地形包 ${b.name}：版本 ${version}（${dir}）` +
        (same ? '，和 assets/地形版本.json 登记的一样' : shouldRegister ? `，已登记进 assets/地形版本.json（原来是 ${existing?.version ?? '没有'}），要随代码提交；用这个包的段都会过期` : `，没登记（${b.entries ? '--no-register' : '声明里 登记 = false'}；登记的是 ${existing?.version ?? '没有'}）`),
    );
    for (const x of editApplier?.warnings ?? []) o.log(`  编辑：${x}`);
    warnFrozenCoarseHeight(b.name, r.pack.maps.coarse, voxelLib, o.log);
    results.push({ pack: b.name, version: version, 目录: dir, priorVersion: existing?.version, entry, registered: same || shouldRegister, editStepCount: editSet?.step.length ?? 0, editWarnings: [...(editApplier?.warnings ?? [])], missingStateCount: r.missingStates.size, missingBiomeCount: r.missingBiomes.size });
  }
  return results;
};

// 世界声明 farView.coarseSurface：底包的原料存档包（第一个包）在可见变换前就把粗级地面修好（远景/真实地面.ts 文件头「修两遍」）。最上面那块水的场景 z 照底包，按远景网格的海面算
const saveSurfaceFix = async (w: WorldDecl, b: PackDecl, log: (s: string) => void): Promise<BeforeFinish | undefined> => {
  const far = w.farView;
  if (!far?.coarseSurface || b.name !== w.pack[0]!.name) return;
  const lib = await loadFarVoxelLib(), version = readTerrainTable().pack[far.pack]?.version;
  if (!version) throw new Error(`远景网格 ${far.pack} 没登记（世界声明 farView.pack）`);
  const grid = await lib.distant.readDistantGrid(nodeDataSource(), `terrain/${far.pack}/${version}`, far.pack);
  return (dir, table, coarsestLevel) => {
    const t0 = performance.now(), n = fixSaveSurface(lib, table, dir, coarsestLevel, grid.seaLevel - 1 - b.origin[1], log);
    log(`  粗级地面修了 ${n} 个区段，${((performance.now() - t0) / 1000).toFixed(1)} 秒`);
  };
};

// 编排用的是冻结的粗高度（engine/voxel/冻结粗高度.ts、assets/冻结粗高度/）：这个包冻结过、粗高度又变了，提醒一下
const warnFrozenCoarseHeight = (pack: string, coarse: CoarseHeightMap, voxelLib: Awaited<ReturnType<typeof loadVoxelLib>>, log: (s: string) => void) => {
  const f = path.join(codeRoot(), 'assets', '冻结粗高度', `${pack}.json`);
  if (!fs.existsSync(f)) return;
  const frozenFingerprint = JSON.parse(fs.readFileSync(f, 'utf8')).fingerprint as string;
  const currentFingerprint = voxelLib.sectionPack.coarseHeightFingerprint(coarse);
  if (frozenFingerprint !== currentFingerprint) log(`  粗高度变了（冻结的 ${frozenFingerprint} → ${currentFingerprint}），编排还按冻结的那份排；要跟上新地形得重新冻结（anim world freeze --write）并核对航线`);
};
