// anim world grow：一个世界声明的 [flesh] → 肉山包、封山包。步骤各存各的结果（<数据根>/run/血肉/<世界>/<步骤>-<键>/），
// 键 = 这一步的声明 + 取材模组源码，断了重跑只补没做完的，改一处只重做那一处：
//   远景   SeedGen 取大范围地表
//   各处   真实区块生成完、原样存一份，温床种下去真长，长完再存一份
//   封雪   长成的肉山盖上雪（封雪.ts，不开服）
// 最后近处的块盖在远处的块上，直接烘成区段包。原服务端、原存档不动，都在沙盒里跑。
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { config, dataPath } from '../../环境/配置.ts';
import { codeRoot } from '../../环境/路径.ts';
import { fetchJar } from '../../取材/取jar.ts';
import type { WorldDecl } from '../声明.ts';
import { loadNoise } from '../体素库.ts';
import { registerTerrain, registerTerrainEntry } from '../版本.ts';
import { makeFreshSeedSandbox, type Sandbox } from '../服务端/沙盒.ts';
import { bakeTiles } from '../种子/流程.ts';
import { buildAdapter, runAdapters, sampleTerrain } from '../种子/取样.ts';
import { seedRegions } from '../种子/范围.ts';
import { fleshJob, type FleshDecl, type Site } from './声明.ts';
import { buryColumns } from './封雪.ts';
import { slicesDown } from './截面.ts';
import { clearBox, readColumns, writeColumns } from './瓦片.ts';

export type GrowOptions = { world: WorldDecl; threads: number; heap: string; steps: 'grow' | 'all'; register: boolean; log: (s: string) => void };

const sourceText = (dir: string) => fs.globSync('**/*.{java,json,toml}', { cwd: path.join(codeRoot(), 'sourcing', dir) }).sort().map((f) => fs.readFileSync(path.join(codeRoot(), 'sourcing', dir, f), 'utf8')).join('\n');
const keyOf = (...parts: unknown[]) => createHash('sha256').update(JSON.stringify(parts)).digest('hex').slice(0, 12);

/** 各步结果放哪 */
export const growPlan = (w: WorldDecl) => {
  const f = w.flesh;
  if (!f || !w.seed) throw new Error(`${w.file} 没写 [flesh] 或 seed`);
  if (w.dimension !== 'minecraft:overworld' || w.generateStructures || !w.Forge?.startsWith('1.20.1-47.')) throw new Error('grow 只支持 Forge 1.20.1、关了结构的主世界');
  const root = dataPath('run', '血肉', w.displayName);
  const world = [w.seed, w.worldType, w.Forge, w.server];
  const sites = f.sites.map((site) => ({ site, dir: path.join(root, `${site.name}-${keyOf(world, fleshJob(site, 0), sourceText('flesh'))}`) }));
  const far = path.join(root, `远景-${keyOf(world, f.far, sourceText('seedgen'))}`);
  const snow = f.snow && path.join(root, `封雪-${keyOf(sites.find((s) => s.site.name === f.snow!.site)!.dir, f.snow, fs.readFileSync(path.join(import.meta.dirname, '封雪.ts'), 'utf8'))}`);
  return { flesh: f, seed: w.seed, root, far, sites, snow };
};
const finished = (dir: string) => fs.existsSync(path.join(dir, '完成.json'));
/** 先写进暂存夹再改名，断在半路不会留下看着像做完的结果 */
const commit = (from: string, dir: string, note: object) => {
  fs.writeFileSync(path.join(from, '完成.json'), JSON.stringify(note, null, 2) + '\n');
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(path.dirname(dir), { recursive: true });
  fs.renameSync(from, dir);
};

/** 长好的各座肉山从山顶往下一层层截开：头坐哪层、山有多粗照它定 */
export const mountainSlices = (w: WorldDecl, step: number, layers: number) =>
  growPlan(w).sites.filter(({ site, dir }) => site.cradles.length && finished(dir)).map(({ site, dir }) => ({ site: site.name, slices: slicesDown(readColumns(path.join(dir, 'grown'), site.near), site.cradles[0]!, step, layers) }));

const freshBox = (w: WorldDecl) => makeFreshSeedSandbox(path.join(config('游戏'), w.server), { seed: w.seed!, worldType: w.worldType });

const growSite = async (o: GrowOptions, site: Site, dir: string) => {
  const box: Sandbox = freshBox(o.world);
  // 温床的能量不限量，不用喂祭品；默认配置只在新世界第一次开服时读
  fs.mkdirSync(path.join(box.server, 'defaultconfigs'), { recursive: true });
  fs.writeFileSync(path.join(box.server, 'defaultconfigs', 'biomancy-server.toml'), '["flesh-growth"]\nprimalEnergySupplyOfCradle = "UNLIMITED"\n');
  const seedgen = await fetchJar('voxyseedgen', { 说: o.log });
  const adapter = buildAdapter(box, 'seedgen', [seedgen]);
  const mods = fs.globSync('*.jar', { cwd: path.join(box.server, 'mods') }).map((f) => path.join(box.server, 'mods', f));
  const work = path.join(box.server, 'flesh');
  fs.mkdirSync(work);
  fs.writeFileSync(path.join(work, 'job.json'), JSON.stringify(fleshJob(site, Math.min(4, o.threads))));
  await runAdapters(box, { loaderVersion: o.world.Forge!, jars: [seedgen, adapter, buildAdapter(box, 'flesh', [seedgen, adapter, ...mods])], tags: ['FLESH'], heap: o.heap, log: o.log });
  commit(work, dir, { site, seed: o.world.seed });
  fs.rmSync(box.root, { recursive: true, force: true });
};

const buryStep = async (f: FleshDecl, seed: string, source: string, dir: string, log: (s: string) => void) => {
  const snow = f.snow!, near = f.sites.find((s) => s.name === snow.site)!.near;
  const { simplex2 } = await loadNoise();
  const buried = buryColumns(readColumns(path.join(source, 'before'), near), readColumns(path.join(source, 'grown'), near), { crown: snow.crown, depth: snow.depth, seed: snow.seed, noise: simplex2 });
  const staged = `${dir}.写`;
  fs.rmSync(staged, { recursive: true, force: true });
  writeColumns(path.join(staged, 'tiles'), buried, seed);
  commit(staged, dir, { snow, source });
  log(`封雪算完：${dir}`);
};

/** 远处的块打底，近处的块盖上去（硬链接，不多占空间） */
const layered = (dest: string, layers: readonly string[]) => {
  fs.rmSync(dest, { recursive: true, force: true });
  fs.mkdirSync(dest, { recursive: true });
  for (const dir of layers)
    for (const f of fs.globSync('*.nbt', { cwd: dir })) {
      fs.rmSync(path.join(dest, f), { force: true });
      fs.linkSync(path.join(dir, f), path.join(dest, f));
    }
  return dest;
};

export const growWorld = async (o: GrowOptions) => {
  const { world: w, log } = o, plan = growPlan(w), f = plan.flesh;
  for (const { site, dir } of plan.sites) {
    if (finished(dir)) log(`「${site.name}」已经长好：${dir}`);
    else await growSite(o, site, dir);
  }
  if (o.steps === 'grow') return [];
  if (!finished(plan.far)) {
    const box = freshBox(w);
    const { dir, seaLevel } = await sampleTerrain(box, w.Forge!, plan.seed, seedRegions([f.far.join(',')]), o.threads, log);
    commit(dir, plan.far, { far: f.far, seaLevel });
    fs.rmSync(box.root, { recursive: true, force: true });
  }
  const seaLevel = (JSON.parse(fs.readFileSync(path.join(plan.far, '完成.json'), 'utf8')) as { seaLevel: number }).seaLevel;
  if (plan.snow && !finished(plan.snow)) await buryStep(f, plan.seed, plan.sites.find((s) => s.site.name === f.snow!.site)!.dir, plan.snow, log);

  // 封山包里别处的血肉也没了：那几处用长之前的地形
  const packs = [
    { name: f.pack, layers: [plan.far, ...plan.sites.map((s) => path.join(s.dir, 'grown'))] },
    ...(f.snow ? [{ name: f.snow.pack, layers: [plan.far, ...plan.sites.map((s) => (s.site.name === f.snow!.site ? path.join(plan.snow!, 'tiles') : path.join(s.dir, 'before')))] }] : []),
  ];
  const made = [];
  for (const p of packs) {
    const decl = w.pack.find((b) => b.name === p.name)!;
    const tiles = layered(path.join(plan.root, `合并-${p.name}`), p.layers);
    for (const box of f.clear) log(`清掉 ${box.from.join(',')}～${box.to.join(',')}：${clearBox(tiles, box, plan.seed)} 格`);
    const r = await bakeTiles({ world: w, pack: p.name, origin: decl.origin, dir: tiles, seed: plan.seed, regions: seedRegions([f.far.join(',')]), threads: o.threads, surfaceWaterY: seaLevel, log });
    fs.rmSync(tiles, { recursive: true, force: true });
    if (o.register) registerTerrain(p.name, await registerTerrainEntry(p.name, r.version, { source: decl.source ?? `anim world grow ${w.displayName}`, license: decl.license ?? 'LicenseRef-Minecraft-Derived', visibility: decl.visibility ?? '发布' }));
    log(`${p.name} ${r.version}（${r.目录}），${o.register ? '已登记' : '未登记'}`);
    made.push({ pack: p.name, ...r });
  }
  return made;
};
