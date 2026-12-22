// 种子地形只做主世界镜头的独立区段包。原存档提供世界设置，不借用其已生成地形、编辑层或正式包名。
import fs from 'node:fs';
import path from 'node:path';
import { config } from '../../环境/配置.ts';
import { loadFarVoxelLib, useBlockTableOf } from '../体素库.ts';
import { worldSeed } from '../存档.ts';
import { makeFreshSeedSandbox, makeSeedSandbox } from '../服务端/沙盒.ts';
import { fetchJar } from '../../取材/取jar.ts';
import { bake } from '../烘焙/烘焙.ts';
import { newStaging, readTerrainTable, registerTerrain, registerTerrainEntry, release } from '../版本.ts';
import { saveDir, type WorldDecl } from '../声明.ts';
import { fixSaveSurface } from '../远景/真实地面.ts';
import { readSeedRegion, type SeedRegion } from './列段.ts';
import { buildAdapter, runAdapters, sampleTerrain } from './取样.ts';
import { biomeShares, drawScout, readScoutGrid, scoutBox, scoutTable, scoutTiles, valleySites } from './勘察.ts';

const sourcePrefix = 'Voxy SeedGen 0.3.1，';
export const validateSeedPack = (w: WorldDecl, pack: string) => {
  if (w.dimension !== 'minecraft:overworld' || w.saveFormat.kind !== 'mca' || !w.Forge?.startsWith('1.20.1-47.') || !w.pack.length)
    throw new Error('seedgen 需要有烘焙原点的 Forge 1.20.1 主世界。其他维度继续用原存档烘焙');
  if (!/^[\p{L}\d_-]+$/u.test(pack)) throw new Error('--pack 只能用文字、数字、下划线和短横线');
  const old = readTerrainTable().pack[pack];
  if (w.pack.some((p) => p.name === pack) || (old && !old.source.startsWith(sourcePrefix)))
    throw new Error(`${pack} 已用于其他地形，请给种子样区另起包名`);
};

/** 勘察：每个种子、每组两角出一张俯视图、一份表和雪山谷候选，写进 outDir。不要存档，声明的世界没建过也行。 */
export const scoutSeedWorld = async (o: { world: WorldDecl; seeds: string[]; corners: string[]; stride: number; threads: number; outDir: string; log: (s: string) => void }) => {
  const { world: w, stride, log } = o;
  if (w.dimension !== 'minecraft:overworld' || !w.Forge?.startsWith('1.20.1-47.')) throw new Error('勘察要 Forge 1.20.1 的主世界声明');
  const boxes = o.corners.map((c) => scoutBox(c, stride));
  const box = makeFreshSeedSandbox(path.join(config('游戏'), w.server), { seed: o.seeds[0]!, worldType: w.worldType });
  const seedgen = await fetchJar('voxyseedgen', { 说: log });
  const dir = path.join(box.server, 'seedgen');
  fs.mkdirSync(dir);
  const rows = o.seeds.flatMap((seed) => [...new Set(boxes.flatMap((b) => scoutTiles(b, stride)).map(([x, z]) => `${seed}\t${x}\t${z}`))]);
  fs.writeFileSync(path.join(dir, 'scout.tsv'), [`${o.threads}\t${stride}`, ...rows].join('\n') + '\n');
  await runAdapters(box, { loaderVersion: w.Forge, jars: [seedgen, buildAdapter(box, 'seedgen', [seedgen])], tags: ['SEEDGEN'], log });
  const files: string[] = [];
  for (const seed of o.seeds)
    for (const b of boxes) {
      const grid = readScoutGrid(dir, seed, b, stride), sites = valleySites(grid);
      const base = path.join(o.outDir, `勘察-${seed}-${b.x0}_${b.z0}-步长${stride}`);
      fs.writeFileSync(`${base}.png`, drawScout(grid, sites));
      fs.writeFileSync(`${base}.tsv`, scoutTable(grid));
      files.push(`${base}.png`, `${base}.tsv`);
      log(`种子 ${seed}，${grid.nx}×${grid.nz} 点，y ${grid.height.reduce((a, v) => Math.min(a, v), 999)}～${grid.height.reduce((a, v) => Math.max(a, v), -999)}，${biomeShares(grid).slice(0, 6).map(([n, s]) => `${n.replace('minecraft:', '')} ${(s * 100).toFixed(0)}%`).join('、')}`);
      for (const s of sites) log(`  谷底 (${s.x}, ${s.z}) y ${s.y} ${s.biome}：${s.walls} 个方向有墙，${s.opening} 个方向开口，最高峰 y ${s.peak}，分 ${s.score}`);
    }
  fs.rmSync(box.root, { recursive: true, force: true });
  return files;
};

/** 一个目录的方块列（64×64 一个 NBT）→ 新版本的区段包。regions 点名要哪些块，缺的地方当没数据。 */
export const bakeTiles = async (o: { world: WorldDecl; pack: string; origin: readonly [number, number, number]; dir: string; seed: string; regions: SeedRegion[]; threads: number; surfaceWaterY?: number; log: (s: string) => void }) => {
  const { world: w, pack, origin, dir, seed, regions, threads, log } = o;
  const staging = newStaging(pack);
  try {
    const start = performance.now();
    useBlockTableOf(w.tableOf);
    const lib = await loadFarVoxelLib();
    const byRegion = new Map(regions.map((r) => [`${r.rx},${r.rz}`, r]));
    // 和存档源一样只留一排区域及相邻圈，按需解压；生成顺序和线程数都不影响烘焙遍历顺序。
    const cache = new Map<string, ReturnType<typeof readSeedRegion>>();
    const result = await bake({
      regions: regions.map(({ rx, rz }) => [rx, rz]),
      getRegion(rx, rz) {
        const key = `${rx},${rz}`;
        const r = byRegion.get(key);
        if (!r) return null;
        const columns = cache.get(key) ?? readSeedRegion(dir, seed, r);
        cache.delete(key);
        cache.set(key, columns);
        if (cache.size > 10) cache.delete(cache.keys().next().value!);
        return columns;
      },
      dimension: w.packDimension, origin, output: staging.dir, lib, threads, log,
      visible: { fillBlock: w.visible.fillBlock, faithful: [] },
      glowFirst: w.glowFirst,
      // 粗级地面照真实高度修（远景/真实地面.ts），水位取当前世界的
      beforeFinish: o.surfaceWaterY === undefined ? undefined : (out, table, level) => {
        fixSaveSurface(lib, table, out, level, o.surfaceWaterY! - 1 - origin[1], log);
      },
    });
    log(`${pack} 烘焙 ${((performance.now() - start) / 1000).toFixed(2)} 秒，${result.pack.state.length} 种状态、${result.pack.biome.length} 种群系，缺状态 ${result.missingStates.size}、缺群系 ${result.missingBiomes.size}（见 缺失.tsv）`);
    return release(pack, staging.dir);
  } finally {
    staging.放();
  }
};

type Job = {
  world: WorldDecl; pack: string; corners: string[]; regions: SeedRegion[];
  save?: string; threads: number; register: boolean; log: (s: string) => void;
};

export const bakeSeedWorld = async (o: Job) => {
  const { world: w, pack, regions, threads, log } = o;
  const save = saveDir(w, o.save);
  const seed = worldSeed(save);
  if (w.seed !== undefined && seed !== w.seed) throw new Error(`${save} 种子是 ${seed}，声明写的是 ${w.seed}`);
  const start = performance.now();
  const box = makeSeedSandbox(path.join(config('游戏'), w.server), save);
  log(`取材沙盒 ${box.root}，种子 ${seed}。成功后清理沙盒，失败保留现场`);
  const { dir, seaLevel } = await sampleTerrain(box, w.Forge!, seed, regions, threads, log);
  log(`开服、取样、停服共 ${((performance.now() - start) / 1000).toFixed(2)} 秒`);
  const made = await bakeTiles({ world: w, pack, origin: w.pack[0]!.origin, dir, seed, regions, threads, surfaceWaterY: w.farView?.coarseSurface ? seaLevel : undefined, log });
  if (o.register) {
    validateSeedPack(w, pack);
    const source = `${sourcePrefix}${w.displayName} 种子 ${seed}，anim world seedgen ${w.displayName} --pack ${pack} ${o.corners.map((c) => '--corners ' + c).join(' ')} --apply --register`;
    registerTerrain(pack, await registerTerrainEntry(pack, made.version, { source, license: 'LicenseRef-Minecraft-Derived', visibility: '私有' }));
  }
  fs.rmSync(box.root, { recursive: true, force: true });
  log(`${pack} ${made.version}（${made.目录}），${o.register ? '已登记' : '未登记'}`);
  return made;
};
