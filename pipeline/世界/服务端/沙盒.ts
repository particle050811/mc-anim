// 沙盒：把服务端程序和一个世界克隆到 <数据根>/run/沙盒/<UTC 月日-时分>-<世界>/ 再开服，原存档、原服务端目录一个字节都不动。
// 试预生成、试编辑重放、试新数据包用。Mac（APFS）上用 cp -c 克隆，不占第二份空间；别的系统是普通拷贝，大世界会慢。
// 服务端目录里的世界（带 level.dat 的子目录）、日志、崩溃报告不拷。
import fs from 'node:fs';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';
import { readNbt, type Compound } from '../nbt.ts';
import { regionFileName } from '../存档.ts';
import { dataPath, isMac } from '../../环境/配置.ts';
import { runCapture } from '../../环境/子进程.ts';
import { utcMonthDayTime } from '../../运行记录/记录.ts';
import { rewriteProps } from './建世界.ts';

const NO_COPY = new Set(['logs', 'crash-reports', 'debug', '.anim-服务端.pid', '.anim-临时模组.json']);

const cloneTree = (sourcePath: string, destPath: string) => {
  if (isMac) runCapture(['cp', '-cR', sourcePath, destPath]);
  else fs.cpSync(sourcePath, destPath, { recursive: true, preserveTimestamps: true });
};

export type Sandbox = { root: string; server: string; save: string };

const newSandboxDir = (displayName: string, root: string) => {
  const dir = path.join(root, `${utcMonthDayTime(Date.now())}-${displayName}`);
  if (fs.existsSync(dir)) throw new Error(`${dir} 已经有了（同一分钟建了两次？）`);
  return dir;
};

/** 服务端程序和配置克隆到 到（不带里面的世界、日志） */
const cloneServer = (serverDir: string, destPath: string) => {
  fs.mkdirSync(destPath, { recursive: true });
  for (const e of fs.readdirSync(serverDir, { withFileTypes: true })) {
    if (NO_COPY.has(e.name)) continue;
    const f = path.join(serverDir, e.name);
    if (e.isDirectory() && fs.existsSync(path.join(f, 'level.dat'))) continue;
    cloneTree(f, path.join(destPath, e.name));
  }
};

/** 建新世界用的沙盒：只克隆服务端，存档路径给出来但还不存在（anim world new --sandbox 在里面建） */
export const makeNewWorldSandbox = (serverDir: string, saveName: string, displayName: string, root = dataPath('run', '沙盒')): Sandbox => {
  const dir = newSandboxDir(displayName, root);
  cloneServer(serverDir, path.join(dir, '服务端'));
  return { root: dir, server: path.join(dir, '服务端'), save: path.join(dir, saveName) };
};

/** SeedGen 只用世界设置。带上出生点周围已有的区块以免 Forge 重生成出生区；
 *  不在没有 APFS 的机器上复制整条航线的存档。启动时只监听本机，不沿用原服的远程管理设置。 */
export const makeSeedSandbox = (serverDir: string, saveDir: string, root?: string): Sandbox => {
  const box = makeNewWorldSandbox(serverDir, 'world', 'SeedGen', root);
  fs.mkdirSync(box.save);
  for (const name of ['level.dat', 'datapacks', 'serverconfig']) {
    const src = path.join(saveDir, name);
    if (fs.existsSync(src)) cloneTree(src, path.join(box.save, name));
  }
  const data = readNbt(gunzipSync(fs.readFileSync(path.join(box.save, 'level.dat')))).Data as Compound;
  const x = data.SpawnX as number, z = data.SpawnZ as number;
  fs.mkdirSync(path.join(box.save, 'region'));
  for (let rx = (x - 192) >> 9; rx <= (x + 192) >> 9; rx++)
    for (let rz = (z - 192) >> 9; rz <= (z + 192) >> 9; rz++) {
      const name = regionFileName(rx, rz);
      const src = path.join(saveDir, 'region', name);
      if (fs.existsSync(src)) cloneTree(src, path.join(box.save, 'region', name));
    }
  fs.writeFileSync(path.join(box.server, 'server.properties'), samplerProps);
  return box;
};

// 只监听本机。适配器一个刻里干的活多，默认 60 秒的看门狗会把服务端杀了，关掉。
const samplerProps = 'server-ip=127.0.0.1\nview-distance=3\nsimulation-distance=3\nmax-tick-time=-1\nspawn-monsters=false\n';

/** 声明了种子、还没有存档的世界：沙盒里只克隆服务端，世界由第一次开服现建（出生点一圈区块照常生成） */
export const makeFreshSeedSandbox = (serverDir: string, w: { seed: string; worldType: string }, root?: string): Sandbox => {
  const box = makeNewWorldSandbox(serverDir, 'world', 'SeedGen', root);
  fs.writeFileSync(path.join(box.server, 'server.properties'), rewriteProps(samplerProps, { seed: w.seed, worldType: w.worldType, generateStructures: false }));
  return box;
};

export const makeSandbox = (serverDir: string, saveDir: string, displayName: string, root = dataPath('run', '沙盒')): Sandbox => {
  const dir = newSandboxDir(displayName, root);
  const server = path.join(dir, '服务端');
  cloneServer(serverDir, server);
  const world = path.join(dir, path.basename(saveDir));
  cloneTree(saveDir, world);
  fs.rmSync(path.join(world, 'session.lock'), { force: true });
  return { root: dir, server: server, save: world };
};
