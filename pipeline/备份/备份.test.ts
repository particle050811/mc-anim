// rsync 用本机真的（/usr/bin/rsync）；盘用临时目录，只有「插着、exFAT、剩多少」是假的（临时目录不是挂载点），盘没插、不是挂载点走真的 probeDisk。不碰真的外置盘。
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  applyBackup,
  backupDirName,
  javaUsersOf,
  listJavaProcesses,
  mirrorDirName,
  parseBlocks,
  parseMountLine,
  planBackup,
  probeDisk,
  recordFileName,
  rsyncProgram,
  tallyRsyncOutput,
  type DiskState,
  type PlanDeps,
} from './备份.ts';

const hasRsync = fs.existsSync(rsyncProgram);
let tmp: string;
let dataRoot: string;
let disk: string;

const write = (rel: string, text: string, mtimeSec?: number) => {
  const f = path.join(dataRoot, rel);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, text);
  if (mtimeSec !== undefined) fs.utimesSync(f, mtimeSec, mtimeSec);
  return f;
};
const mirror = (rel: string) => path.join(disk, backupDirName, mirrorDirName, rel);
const mountedDisk = (o: Partial<Extract<DiskState, { mounted: true }>> = {}): PlanDeps['probeDisk'] => () => ({ mounted: true, fsType: 'exfat', freeBytes: 1e12, clusterBytes: 4096, ...o });
const deps = (o: Partial<PlanDeps> = {}): PlanDeps => ({ probeDisk: mountedDisk(), listJava: () => [], ...o });
const blocks = ['game', '认可参考', 'run/logs'];
const quiet = { machine: '测试机', commit: 'abc12345', log: () => {} };
/** 目录下全部条目（相对、正斜杠），符号链接也算 */
const listAll = (dir: string): string[] => (fs.existsSync(dir) ? (fs.readdirSync(dir, { recursive: true }) as string[]).map((p) => p.split(path.sep).join('/')).sort() : []);

beforeEach(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'anim-备份-'));
  dataRoot = path.join(tmp, '数据根');
  disk = path.join(tmp, '盘');
  fs.mkdirSync(dataRoot);
  fs.mkdirSync(disk);
});
afterEach(() => fs.rmSync(tmp, { recursive: true, force: true }));

describe.skipIf(!hasRsync)('anim backup（真 rsync）', () => {
  it('预演：报本机大小和要传多少，不写盘', async () => {
    write('game/取材服务端/world/level.dat', 'level');
    write('认可参考/应力转动/a.mkv', 'x'.repeat(5000));
    write('run/logs/耗时.tsv', 't');
    write('交付/成片.mp4', '不备份');
    const plan = await planBackup({ dataRoot, disk, blocks }, deps());
    expect(plan.blockers).toEqual([]);
    expect(plan.blocks.map((b) => [b.block, b.localFiles, b.localBytes, b.pending?.files, b.pending?.newFiles, b.pending?.bytes])).toEqual([
      ['game', 1, 5, 1, 1, 5],
      ['认可参考', 1, 5000, 1, 1, 5000],
      ['run/logs', 1, 1, 1, 1, 1],
    ]);
    // 每个文件按簇取整再加一簇给 ._ 文件：(4096+4096)×2 + (8192+4096)
    expect(plan.blocks.reduce((s, b) => s + b.pending!.diskBytes, 0)).toBe(28672);
    expect(listAll(disk)).toEqual([]);
  });

  it('--apply 完清掉备份目录里 Mac 写的 ._ 文件：要 AppleDouble 魔数、本机没有同名文件，备份目录外的不碰', async () => {
    const appleDouble = Buffer.concat([Buffer.from([0x00, 0x05, 0x16, 0x07]), Buffer.alloc(60)]);
    write('game/a.txt', '数据');
    fs.mkdirSync(path.join(dataRoot, 'game'), { recursive: true });
    fs.writeFileSync(path.join(dataRoot, 'game', '._真数据'), appleDouble);
    await applyBackup(await planBackup({ dataRoot, disk, blocks }, deps()), quiet);
    const root = path.join(disk, backupDirName);
    fs.writeFileSync(mirror('game/._a.txt'), appleDouble);
    fs.writeFileSync(mirror('game/._不是AppleDouble'), '普通文本');
    fs.writeFileSync(path.join(root, `._${recordFileName}`), appleDouble);
    fs.writeFileSync(path.join(disk, '._盘上别处'), appleDouble);
    const r = await applyBackup(await planBackup({ dataRoot, disk, blocks }, deps()), quiet);
    expect(r.cleaned).toEqual({ files: 2, bytes: 128 });
    expect(fs.existsSync(mirror('game/._a.txt'))).toBe(false);
    expect(fs.existsSync(path.join(root, `._${recordFileName}`))).toBe(false);
    expect(fs.existsSync(mirror('game/._真数据'))).toBe(true);
    expect(fs.existsSync(mirror('game/._不是AppleDouble'))).toBe(true);
    expect(fs.existsSync(path.join(disk, '._盘上别处'))).toBe(true);
  });

  it('--apply：逐块同步、保留修改时间，只增不删；盘上记录每次追加一行', async () => {
    write('game/世界/level.dat', '旧', 1_700_000_000);
    write('run/logs/耗时.tsv', '一行', 1_700_000_100);
    const first = await applyBackup(await planBackup({ dataRoot, disk, blocks }, deps()), quiet);
    expect(first.ok).toBe(true);
    expect(first.results.map((r) => [r.block, r.files])).toEqual([['game', 1], ['run/logs', 1]]);
    expect(fs.readFileSync(mirror('game/世界/level.dat'), 'utf8')).toBe('旧');
    expect(Math.abs(fs.statSync(mirror('game/世界/level.dat')).mtimeMs / 1000 - 1_700_000_000)).toBeLessThanOrEqual(1);

    // 本机删一个、改一个、加一个
    fs.rmSync(path.join(dataRoot, 'run/logs/耗时.tsv'));
    write('game/世界/level.dat', '新的存档', 1_700_000_500);
    write('run/logs/调度.jsonl', '{}');
    const again = await planBackup({ dataRoot, disk, blocks }, deps());
    expect(again.blocks.map((b) => [b.block, b.pending?.files, b.pending?.newFiles])).toEqual([['game', 1, 0], ['认可参考', undefined, undefined], ['run/logs', 1, 1]]);
    expect(again.lastRecord).toContain('| 测试机 | abc12345 |');
    const second = await applyBackup(again, quiet);
    expect(second.ok).toBe(true);
    expect(fs.readFileSync(mirror('game/世界/level.dat'), 'utf8')).toBe('新的存档');
    expect(fs.readFileSync(mirror('run/logs/耗时.tsv'), 'utf8')).toBe('一行');
    expect(fs.existsSync(mirror('run/logs/调度.jsonl'))).toBe(true);

    const third = await planBackup({ dataRoot, disk, blocks }, deps());
    expect(third.blocks.filter((b) => b.exists).map((b) => b.pending!.files)).toEqual([0, 0]);

    const rows = fs.readFileSync(path.join(disk, backupDirName, recordFileName), 'utf8').split('\n').filter((l) => /^\| \d{4}-/.test(l));
    expect(rows).toHaveLength(2);
    expect(rows[1]).toMatch(/^\| \d{4}-\d\d-\d\dT[\d:]+Z \| 测试机 \| abc12345 \| [\d.]+ 秒 \| 成功 \| game 12 B、1 个，传 1 个、12 B、[\d.]+ 秒；run\/logs .*传 1 个/);
  });

  it('符号链接不同步、列出来（断链标出）', async () => {
    write('archive/旧检出/data/x.txt', 'x');
    fs.symlinkSync('/不在的地方/terrain', path.join(dataRoot, 'archive/旧检出/data/terrain'));
    fs.symlinkSync('x.txt', path.join(dataRoot, 'archive/旧检出/data/好链'));
    fs.symlinkSync('data', path.join(dataRoot, 'archive/旧检出/目录链'));
    const plan = await planBackup({ dataRoot, disk, blocks: ['archive'] }, deps());
    expect(plan.blockers).toEqual([]);
    expect(plan.blocks[0]!.skipped).toEqual([
      { path: 'archive/旧检出/data/terrain', note: '→ /不在的地方/terrain（断链）' },
      { path: 'archive/旧检出/data/好链', note: '→ x.txt' },
      { path: 'archive/旧检出/目录链', note: '→ data' },
    ]);
    expect(plan.checks.find((c) => c.text.includes('符号链接'))?.level).toBe('!');
    await applyBackup(plan, quiet);
    expect(listAll(mirror('archive'))).toEqual(['旧检出', '旧检出/data', '旧检出/data/x.txt']);
  });

  it('exFAT 存不了的名字查得出来（文件和目录），只提示不挡', async () => {
    write('认可参考/a:b.txt', '1');
    write('认可参考/问?号/c.txt', '2');
    write('认可参考/正常.txt', '3');
    const plan = await planBackup({ dataRoot, disk, blocks: ['认可参考'] }, deps());
    expect(plan.blocks[0]!.badNames).toEqual(['认可参考/a:b.txt', '认可参考/问?号']);
    expect(plan.checks.find((c) => c.text.includes('exFAT 存不了'))).toMatchObject({ level: '!', details: ['认可参考/a:b.txt', '认可参考/问?号'] });
    expect(plan.blockers).toEqual([]);
  });

  it('空间不够算 ✗', async () => {
    write('game/大.bin', 'x'.repeat(10_000));
    const plan = await planBackup({ dataRoot, disk, blocks: ['game'] }, deps({ probeDisk: mountedDisk({ freeBytes: 1000 }) }));
    expect(plan.blockers).toEqual([expect.stringMatching(/^空间不够：盘上剩 1 KB，这次约要 16 KB/)]);
    await expect(applyBackup(plan, quiet)).rejects.toThrow(/不同步/);
    expect(listAll(disk)).toEqual([]);
  });
});

describe('盘', () => {
  it('盘没插：报清楚，不算要传多少，--apply 拒绝、什么都不建', async () => {
    write('game/level.dat', 'x');
    const missing = path.join(tmp, '没插的盘');
    const plan = await planBackup({ dataRoot, disk: missing, blocks: ['game'] }, deps({ probeDisk }));
    expect(plan.blockers).toEqual([expect.stringContaining(`盘不能用：${missing} 不在：盘没插`)]);
    expect(plan.blocks[0]!.pending).toBeUndefined();
    expect(plan.blocks[0]!.localFiles).toBe(1);
    await expect(applyBackup(plan, quiet)).rejects.toThrow(/盘没插/);
    expect(fs.existsSync(missing)).toBe(false);
  });

  it('目录在、可不是挂载点（盘拔了留下的空目录）也不能用', () => {
    expect(probeDisk(disk)).toEqual({ mounted: false, why: expect.stringContaining('不是一块盘的挂载点') });
  });

  it.skipIf(process.platform === 'win32')('根目录是挂载点：认得出文件系统、剩余空间、簇大小', () => {
    const s = probeDisk('/');
    expect(s.mounted).toBe(true);
    if (s.mounted) {
      expect(s.fsType).toBeTruthy();
      expect(s.clusterBytes).toBeGreaterThan(0);
    }
  });

  it('读 mount 的一行（Mac、Linux，挂载点带空格）', () => {
    expect(parseMountLine('/dev/disk4s2 on /Volumes/永冬之壁 (exfat, local, nodev, nosuid, noowners, noatime, fskit)')).toEqual({ mountPoint: '/Volumes/永冬之壁', fsType: 'exfat' });
    expect(parseMountLine('/dev/disk5s1 on /Volumes/My Disk (exfat, local)')).toEqual({ mountPoint: '/Volumes/My Disk', fsType: 'exfat' });
    expect(parseMountLine('/dev/sdb1 on /media/me/永冬 之壁 type exfat (rw,nosuid)')).toEqual({ mountPoint: '/media/me/永冬 之壁', fsType: 'exfat' });
    expect(parseMountLine('')).toBeNull();
  });
});

describe('java 进程', () => {
  it('当前目录在块里、或命令行里有块的路径才算（game2 不算 game）', () => {
    const b = [{ block: 'game', source: '/数据根/game' }];
    expect(
      javaUsersOf(
        [
          { pid: 1, exe: '/jdk/bin/java', args: 'java @libraries/net/minecraftforge/forge/47.4.0/unix_args.txt nogui', cwd: '/数据根/game/取材服务端' },
          { pid: 2, exe: '/jdk/bin/java', args: 'java -Djava.library.path=/数据根/game/实例/取材客户端/natives -cp x', cwd: '/' },
          { pid: 3, exe: '/jdk/bin/java', args: 'java -jar /数据根/game2/x.jar', cwd: '/数据根/game2' },
          { pid: 4, exe: '/jdk/bin/java', args: 'java -jar lsp.jar', cwd: null },
        ],
        b,
      ).map((u) => [u.pid, u.via]),
    ).toEqual([
      [1, '当前目录 /数据根/game/取材服务端'],
      [2, '命令行里有它的路径'],
    ]);
  });

  it.skipIf(process.platform === 'win32')('真的进程：叫 java、当前目录在 game/ 里，预演报 ✗', async () => {
    const serverDir = path.join(dataRoot, 'game', '取材服务端');
    fs.mkdirSync(serverDir, { recursive: true });
    const fakeJava = path.join(tmp, 'bin', 'java');
    fs.mkdirSync(path.dirname(fakeJava));
    fs.symlinkSync(process.execPath, fakeJava);
    const child = spawn(fakeJava, ['-e', 'setTimeout(() => {}, 20000)'], { cwd: serverDir, stdio: 'ignore' });
    try {
      await new Promise((r) => setTimeout(r, 300));
      const found = listJavaProcesses().find((p) => p.pid === child.pid);
      expect(found?.cwd && fs.realpathSync(found.cwd)).toBe(fs.realpathSync(serverDir));
      const plan = await planBackup({ dataRoot, disk: path.join(tmp, '没插'), blocks: ['game'] }, { probeDisk, listJava: listJavaProcesses });
      expect(plan.javaUsers.map((u) => [u.pid, u.block])).toEqual([[child.pid, 'game']]);
      expect(plan.blockers).toContainEqual(expect.stringMatching(/1 个 java 进程在用要备份的块/));
    } finally {
      child.kill();
    }
  });
});

describe('配置和输出', () => {
  it('backup_blocks：逗号、顿号分隔，拒绝绝对路径、..、重复、套在一起的', () => {
    expect(parseBlocks('game,认可参考,发布,archive,run/logs')).toEqual(['game', '认可参考', '发布', 'archive', 'run/logs']);
    expect(parseBlocks(' game、run/logs/ ')).toEqual(['game', 'run/logs']);
    expect(() => parseBlocks('/abs')).toThrow(/相对数据根/);
    expect(() => parseBlocks('game/../交付')).toThrow(/相对数据根/);
    expect(() => parseBlocks('game,game')).toThrow(/写了两遍/);
    expect(() => parseBlocks('run,run/logs')).toThrow(/run\/logs 在 run 里面/);
  });

  it('读 rsync 输出：只数普通文件；openrsync 和 GNU rsync 的 --stats 都认', () => {
    const t = tallyRsyncOutput(['cd+++++++|192|logs/', '>f+++++++|6|logs/a b|c.tsv', '>f.st....|100|logs/耗时.tsv', '.d..t....|128|logs/调度/', 'Number of files transferred: 2', 'Total transferred file size: 106 B']);
    expect(t).toMatchObject({ files: 2, bytes: 106, statsFiles: 2, statsBytes: 106 });
    expect(t.names.map((n) => n.name)).toEqual(['logs/a b|c.tsv', 'logs/耗时.tsv']);
    expect(tallyRsyncOutput(['Number of regular files transferred: 1,234', 'Total transferred file size: 26,331,673,407 bytes'])).toMatchObject({ statsFiles: 1234, statsBytes: 26331673407 });
  });
});
