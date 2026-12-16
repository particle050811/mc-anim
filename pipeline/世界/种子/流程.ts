// 种子地形只做主世界镜头的独立区段包。原存档提供世界设置，不借用其已生成地形、编辑层或正式包名。
import fs from 'node:fs';
import path from 'node:path';
import { config } from '../../环境/配置.ts';
import { loadFarVoxelLib } from '../体素库.ts';
import { worldSeed } from '../存档.ts';
import { makeSeedSandbox } from '../服务端/沙盒.ts';
import { bake } from '../烘焙/烘焙.ts';
import { newStaging, readTerrainTable, registerTerrain, registerTerrainEntry, release } from '../版本.ts';
import { saveDir, type WorldDecl } from '../声明.ts';
import { fixSaveSurface } from '../远景/真实地面.ts';
import { readSeedRegion, type SeedRegion } from './列段.ts';
import { sampleTerrain } from './取样.ts';

const sourcePrefix = 'Voxy SeedGen 0.3.1，';
export const validateSeedPack = (w: WorldDecl, pack: string) => {
  if (w.dimension !== 'minecraft:overworld' || w.saveFormat.kind !== 'mca' || !w.Forge?.startsWith('1.20.1-47.') || !w.pack.length)
    throw new Error('seedgen 需要有烘焙原点的 Forge 1.20.1 主世界。其他维度继续用原存档烘焙');
  if (!/^[\p{L}\d_-]+$/u.test(pack)) throw new Error('--pack 只能用文字、数字、下划线和短横线');
  const old = readTerrainTable().pack[pack];
  if (w.pack.some((p) => p.name === pack) || (old && !old.source.startsWith(sourcePrefix)))
    throw new Error(`${pack} 已用于其他地形，请给种子样区另起包名`);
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
  const staging = newStaging(pack);
  try {
    const box = makeSeedSandbox(path.join(config('游戏'), w.server), save);
    log(`取材沙盒 ${box.root}，种子 ${seed}。成功后清理沙盒，失败保留现场`);
    const { dir, seaLevel } = await sampleTerrain(box, w.Forge!, seed, regions, threads, log);
    const ready = performance.now();
    log(`开服、取样、停服共 ${((ready - start) / 1000).toFixed(2)} 秒`);
    const lib = await loadFarVoxelLib();
    const origin = w.pack[0]!.origin;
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
      // 主世界海岸沿用真实底包的粗级地面修正，取当前世界的水位，不依赖预烘的远景包。
      beforeFinish: w.farView?.coarseSurface ? (out, table, level) => {
        fixSaveSurface(lib, table, out, level, seaLevel - 1 - origin[1], log);
      } : undefined,
    });
    log(`烘焙 ${((performance.now() - ready) / 1000).toFixed(2)} 秒，${result.pack.state.length} 种状态、${result.pack.biome.length} 种群系，缺状态 ${result.missingStates.size}、缺群系 ${result.missingBiomes.size}（见 缺失.tsv）`);
    const made = release(pack, staging.dir);
    if (o.register) {
      validateSeedPack(w, pack);
      const source = `${sourcePrefix}${w.displayName} 种子 ${seed}，anim world seedgen ${w.displayName} --pack ${pack} ${o.corners.map((c) => '--corners ' + c).join(' ')} --apply --register`;
      registerTerrain(pack, await registerTerrainEntry(pack, made.version, { source, license: 'LicenseRef-Minecraft-Derived', visibility: '私有' }));
    }
    fs.rmSync(box.root, { recursive: true, force: true });
    log(`${pack} ${made.version}（${made.目录}），${o.register ? '已登记' : '未登记'}`);
    return made;
  } finally {
    staging.放();
  }
};
