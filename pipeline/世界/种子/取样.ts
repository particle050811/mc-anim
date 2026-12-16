// 把专用服适配单独编入沙盒，只在取样期间加载。常规 mcai 和游戏实例不依赖 Voxy、SeedGen 或图形环境。
import fs from 'node:fs';
import path from 'node:path';
import { runCapture } from '../../环境/子进程.ts';
import { codeRoot } from '../../环境/路径.ts';
import { fetchJar } from '../../取材/取jar.ts';
import { checkBeforeStart } from '../服务端/核对.ts';
import { checkEnabledPacks } from '../服务端/建世界.ts';
import { javaProgram, Server } from '../服务端/服务端.ts';
import type { Sandbox } from '../服务端/沙盒.ts';
import type { SeedRegion } from './列段.ts';

const buildAdapter = (box: Sandbox, seedgen: string) => {
  const src = path.join(codeRoot(), 'sourcing', 'seedgen');
  const classes = path.join(box.root, 'classes');
  const jar = path.join(box.root, 'animseedgen.jar');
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
  const jars = paths.flatMap((pattern) => {
    const files = fs.globSync(pattern, { cwd: libs });
    if (files.length !== 1) throw new Error(`${libs} 下 ${pattern} 应有一份，找到 ${files.length} 份`);
    return path.join(libs, files[0]!);
  });
  fs.mkdirSync(classes);
  runCapture([javaProgram('javac'), '-proc:none', '--release', '17', '-encoding', 'UTF-8', '-cp', [...jars, seedgen].join(path.delimiter),
    '-d', classes, ...fs.globSync('*.java', { cwd: src }).map((f) => path.join(src, f))]);
  runCapture([javaProgram('jar'), 'cfm', jar, path.join(src, 'manifest.mf'), '-C', classes, '.', '-C', path.join(src, 'resources'), '.']);
  return jar;
};

export const sampleTerrain = async (box: Sandbox, loaderVersion: string, seed: string, regions: SeedRegion[], threads: number, log: (s: string) => void) => {
  const pre = checkBeforeStart(box.server, box.save);
  if (pre.issues.length) throw new Error(pre.issues.join('\n'));
  const jar = await fetchJar('voxyseedgen', { 说: log });
  const adapter = buildAdapter(box, jar);
  const dir = path.join(box.server, 'seedgen');
  fs.mkdirSync(dir);
  const tiles = regions.flatMap((r) => r.tiles.map(([x, z]) => `${x}\t${z}`));
  fs.writeFileSync(path.join(dir, 'tiles.tsv'), [`${seed}\t${Math.min(threads, tiles.length)}`, ...tiles].join('\n') + '\n');
  const server = await Server.start({
    目录: box.server, save: box.save, loaderVersion, tempMods: [jar, adapter],
    onLine: (line) => {
      if (line.includes('MCANIM_SEEDGEN_') || line.includes('Voxy SeedGen read the trees')) log(line);
    },
  });
  try {
    if (!await server.waits('MCANIM_SEEDGEN_START', 30)) throw server.error ?? new Error('SeedGen 取材模组未启动');
    const result = await server.waits(/MCANIM_SEEDGEN_(OK|ERROR)/, Infinity);
    if (!result?.includes('MCANIM_SEEDGEN_OK')) throw server.error ?? new Error(result ?? 'SeedGen 取样未完成，服务端已退出');
    const sea = result.match(/MCANIM_SEEDGEN_OK (-?\d+)/);
    if (!sea) throw new Error('取样完成但没有海平面');
    if (pre.overrides.length) await checkEnabledPacks(server, box.save, pre.overrides);
    return { dir, seaLevel: Number(sea[1]) };
  } finally {
    await server.停();
  }
};
