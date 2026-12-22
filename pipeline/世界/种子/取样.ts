// 把专用服适配单独编入沙盒，只在取样期间加载。常规 mcai 和游戏实例不依赖 Voxy、SeedGen 或图形环境。
// 适配器各占 sourcing/ 下一个目录（seedgen、flesh），日志用自己的前缀：MCANIM_<TAG>_START、_OK、_ERROR。
import fs from 'node:fs';
import path from 'node:path';
import { runCapture } from '../../环境/子进程.ts';
import { codeRoot } from '../../环境/路径.ts';
import { fetchJar } from '../../取材/取jar.ts';
import { checkBeforeStart } from '../服务端/核对.ts';
import { checkEnabledPacks } from '../服务端/建世界.ts';
import { javaProgram, Server } from '../服务端/服务端.ts';
import type { Sandbox } from '../服务端/沙盒.ts';
import type { Origin, SeedRegion } from './列段.ts';

/** 用沙盒里的 SRG 运行库编一个适配器。jars 是它另外要的模组（SeedGen、血肉重铸、别的适配器）。 */
export const buildAdapter = (box: Sandbox, name: string, jars: readonly string[]) => {
  const src = path.join(codeRoot(), 'sourcing', name);
  const classes = path.join(box.root, `classes-${name}`);
  const jar = path.join(box.root, `anim${name}.jar`);
  const libs = path.join(box.server, 'libraries');
  // 使用本台 Forge 安装器生成的 SRG 运行库，避免另装 Gradle、重混淆或改动取材 mod。
  const paths = [
    'net/minecraft/server/1.20.1-*/*-srg.jar',
    'net/minecraftforge/forge/1.20.1-*/*-universal.jar',
    'net/minecraftforge/javafmllanguage/*/*.jar',
    'net/minecraftforge/fmlcore/*/*.jar',
    'net/minecraftforge/eventbus/*/*.jar',
    'net/minecraftforge/mergetool/*/*-api.jar',
    'org/spongepowered/mixin/*/*.jar',
  ];
  const runtime = paths.map((pattern) => {
    const files = fs.globSync(pattern, { cwd: libs });
    if (files.length !== 1) throw new Error(`${libs} 下 ${pattern} 应有一份，找到 ${files.length} 份`);
    return path.join(libs, files[0]!);
  });
  // 游戏自带的公用库（fastutil、gson 等）整个放进类路径，适配器按需引用
  const shared = fs.globSync('{it,com,org}/**/*.jar', { cwd: libs }).map((f) => path.join(libs, f)).filter((f) => !runtime.includes(f));
  fs.mkdirSync(classes);
  runCapture([javaProgram('javac'), '-proc:none', '--release', '17', '-encoding', 'UTF-8', '-cp', [...runtime, ...shared, ...jars].join(path.delimiter),
    '-d', classes, ...fs.globSync('*.java', { cwd: src }).map((f) => path.join(src, f))]);
  const manifest = path.join(src, 'manifest.mf');
  runCapture([javaProgram('jar'), ...(fs.existsSync(manifest) ? ['cfm', jar, manifest] : ['cf', jar]), '-C', classes, '.', '-C', path.join(src, 'resources'), '.']);
  return jar;
};

/** 开服跑适配器，等每个前缀报 OK（返回各自那一行），再正常停服。哪个报 ERROR 就抛出来。 */
export const runAdapters = async (box: Sandbox, o: { loaderVersion: string; jars: string[]; tags: string[]; heap?: string; log: (s: string) => void }) => {
  const isNew = !fs.existsSync(path.join(box.save, 'level.dat'));
  const pre = checkBeforeStart(box.server, box.save);
  if (pre.issues.length) throw new Error(pre.issues.join('\n'));
  const server = await Server.start({
    目录: box.server, save: box.save, allowNewWorld: isNew, loaderVersion: o.loaderVersion, tempMods: o.jars, heap: o.heap ?? '6G',
    onLine: (line) => {
      if (/MCANIM_|Voxy SeedGen read the trees/.test(line)) o.log(line);
    },
  });
  try {
    const results = Promise.all(o.tags.map(async (tag) => {
      if (!await server.waits(`MCANIM_${tag}_START`, 60)) throw server.error ?? new Error(`${tag} 取材模组未启动`);
      const line = await server.waits(new RegExp(`MCANIM_${tag}_(OK|ERROR)`), Infinity);
      if (!line?.includes(`MCANIM_${tag}_OK`)) throw server.error ?? new Error(line ?? `${tag} 取样未完成，服务端已退出`);
      return line.slice(line.indexOf(`MCANIM_${tag}_OK`)).split(' ').slice(1);
    }));
    const done = await results;
    if (pre.overrides.length) await checkEnabledPacks(server, box.save, pre.overrides);
    return done;
  } finally {
    await server.停();
  }
};

/** SeedGen 要取的块表（sourcing/seedgen/SeedExport.java 的 tiles.tsv） */
export const tilesJob = (seed: string, tiles: readonly Origin[], threads: number) =>
  [`${seed}\t${Math.min(threads, tiles.length)}`, ...tiles.map(([x, z]) => `${x}\t${z}`)].join('\n') + '\n';

export const sampleTerrain = async (box: Sandbox, loaderVersion: string, seed: string, regions: SeedRegion[], threads: number, log: (s: string) => void) => {
  const seedgen = await fetchJar('voxyseedgen', { 说: log });
  const dir = path.join(box.server, 'seedgen');
  fs.mkdirSync(dir);
  fs.writeFileSync(path.join(dir, 'tiles.tsv'), tilesJob(seed, regions.flatMap((r) => r.tiles), threads));
  const [done] = await runAdapters(box, { loaderVersion, jars: [seedgen, buildAdapter(box, 'seedgen', [seedgen])], tags: ['SEEDGEN'], log });
  return { dir, seaLevel: Number(done![0]) };
};
