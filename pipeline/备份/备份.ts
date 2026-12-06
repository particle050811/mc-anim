// anim backup：把数据根里丢了拿不回来的几块同步到外置盘。用户 12-06 定：插上盘时手动跑，默认预演，--apply 才写盘，不自动跑。
// 备份哪几块（配置 backup_blocks）照基建梳理 7.2 节「单点」（主检出 预览/1205-1704-基建梳理/00-说明.md）：game/（取材服务端、存档，重建光预生成就要好几个小时）、
// 认可参考/（没了 verify 只能退回比块均值）、发布/（亚波伦几版 Release 上没有）、archive/（部分拿不回来）、run/logs/（估时、复盘靠它）；
// 交付/、cache/、terrain/、store/ 能重渲、重烘或 Release 上有，不备份。
// 做法照 12-06 主 Agent 第一次手动同步：盘上 <盘>/mc-anim-备份/数据根/ 下保持数据根里的原路径，每块跑一次 rsync -rt --modify-window=1。
// 盘是 exFAT：没有符号链接、硬链接、克隆、Unix 权限，修改时间精度 10 毫秒（所以 --modify-window=1）。不带 -l，符号链接跳过（archive/ 里有指向已删 Codex worktree 的断链）；
// 不带 -pgo。只增不删：不加 --delete，本机删了的盘上照留。
// 例外是 Mac 往 exFAT 写文件时另写的 ._ 文件（AppleDouble，存扩展属性，每个占一簇，12-06 盘上 3.9 万个、5 GB）：不是备份的数据，
// 用户 12-06 定只清备份目录里的、同步完顺手清（cleanAppleDouble）。
import fs from 'node:fs';
import path from 'node:path';
import { isInside, sizeText } from '../环境/worktree盘点.ts';
import { isMac, isWindows } from '../环境/配置.ts';
import { keepAwake, runCmd, tryRun } from '../环境/子进程.ts';
import { utcTime } from '../运行记录/记录.ts';

/** macOS 自带的 openrsync（兼容 2.6.9）；Linux 上一般是 GNU rsync，参数一样认 */
export const rsyncProgram = '/usr/bin/rsync';
export const backupDirName = 'mc-anim-备份';
export const mirrorDirName = '数据根';
export const recordFileName = '00-备份记录.md';

/** exFAT 不许出现在名字里的字符。Mac 的 exFAT 驱动会把它们换成私用区字符照样存下、Mac 上读回来是原名（12-06 拿 exFAT 磁盘映像试过），拿到 Windows 上名字就变了 */
export const exfatBadChar = /[:*?"<>|\\\u0000-\u001f]/;

// 预计耗时：照 12-06 第一次同步（game 22620 个 26.3 GB 396 秒，archive 10876 个 2.0 GB 127 秒）两块解出来的，和别的块差一两倍，只当量级看
const measuredBytesPerSec = 170e6;
const measuredSecPerFile = 0.01;
/** rsync 比一遍两边的文件表：game 24406 项不传东西 2.6 秒 */
const measuredScanSecPerEntry = 1e-4;

export type DiskState = { mounted: true; fsType: string | null; freeBytes: number; clusterBytes: number } | { mounted: false; why: string };

export type SkippedEntry = { path: string; note: string };

export type PendingTransfer = { files: number; newFiles: number; bytes: number; diskBytes: number };

export type BlockPlan = {
  block: string;
  source: string;
  /** 盘上这一块的位置；rsync 的目标是它的上一级（不带尾斜杠的源同步到父目录下同名目录） */
  target: string;
  exists: boolean;
  localBytes: number;
  localFiles: number;
  /** rsync 不传的：符号链接、套接字、管道 */
  skipped: SkippedEntry[];
  /** 相对数据根 */
  badNames: string[];
  /** rsync -n 算出要传的；盘不能用时没有 */
  pending?: PendingTransfer;
};

export type JavaUser = { pid: number; block: string; via: string; command: string };

export type CheckLine = { level: '✓' | '!' | '✗'; text: string; details?: string[] };

export type BackupPlan = {
  dataRoot: string;
  disk: string;
  backupRoot: string;
  mirrorRoot: string;
  diskState: DiskState;
  blocks: BlockPlan[];
  javaUsers: JavaUser[];
  checks: CheckLine[];
  /** 有就不同步 */
  blockers: string[];
  lastRecord: string | null;
  estimateSec: number | null;
};

export type ProcessRow = { pid: number; exe: string; args: string; cwd: string | null };

export type PlanDeps = { probeDisk: (disk: string) => DiskState; listJava: () => ProcessRow[] };

// ---------- 配置 ----------

/** backup_blocks 的值：逗号或顿号分隔的相对数据根的路径 */
export const parseBlocks = (text: string): string[] => {
  const blocks = text.split(/[,，、]/).map((s) => s.trim().replace(/\/+$/, '')).filter(Boolean);
  for (const b of blocks) {
    if (path.isAbsolute(b) || b.split(/[\\/]/).some((p) => p === '..' || p === '.' || p === '')) throw new Error(`备份块「${b}」要写相对数据根的路径（如 game、run/logs），不能是绝对路径、不能带 . 或 ..`);
  }
  const dup = blocks.find((b, i) => blocks.indexOf(b) !== i);
  if (dup) throw new Error(`备份块「${dup}」写了两遍`);
  const nested = blocks.flatMap((a) => blocks.filter((b) => a !== b && (b + '/').startsWith(a + '/')).map((b) => `${b} 在 ${a} 里面`));
  if (nested.length) throw new Error(`备份块套在一起会传两遍：${nested.join('；')}`);
  return blocks;
};

// ---------- 盘 ----------

/** mount 的一行：Mac「/dev/disk4s2 on /Volumes/永冬之壁 (exfat, local, …)」，Linux「/dev/sdb1 on /mnt/x type exfat (rw,…)」 */
export const parseMountLine = (line: string): { mountPoint: string; fsType: string } | null => {
  const linux = /^.+? on (.+) type (\S+) \(/.exec(line);
  if (linux) return { mountPoint: linux[1]!, fsType: linux[2]! };
  const mac = /^.+? on (.+) \(([^,)]+)/.exec(line);
  return mac ? { mountPoint: mac[1]!, fsType: mac[2]! } : null;
};

const realOrSelf = (p: string) => {
  try {
    return fs.realpathSync(p);
  } catch {
    return p;
  }
};

/** 盘插没插（挂载表里有这个挂载点：盘拔了 /Volumes 下偶尔留个空目录，往里写就写到了本机盘上）、文件系统、剩余空间和簇大小 */
export const probeDisk = (disk: string): DiskState => {
  if (!fs.existsSync(disk)) return { mounted: false, why: `${disk} 不在：盘没插，或挂载点不叫这个（配置 backup_disk，anim env 看）` };
  const mounts = tryRun(['mount']);
  if (mounts.exitCode !== 0) return { mounted: false, why: `跑 mount 查挂载表失败：${mounts.stderr.trim().split('\n')[0]}` };
  const real = realOrSelf(disk);
  const hit = mounts.stdout.split('\n').map(parseMountLine).find((m) => m && realOrSelf(m.mountPoint) === real);
  if (!hit) return { mounted: false, why: `${disk} 在，可挂载表里没有它：不是一块盘的挂载点（盘拔了留下的空目录？），往里写会写到本机盘上` };
  const s = fs.statfsSync(disk);
  return { mounted: true, fsType: hit.fsType, freeBytes: s.bavail * s.bsize, clusterBytes: s.bsize };
};

// ---------- 本机这一块 ----------

/** 走一遍源目录：普通文件的个数和大小、rsync 会跳过的、exFAT 存不了的名字（文件和目录都查） */
export const scanBlock = (dataRoot: string, block: string): Pick<BlockPlan, 'exists' | 'localBytes' | 'localFiles' | 'skipped' | 'badNames'> => {
  const source = path.join(dataRoot, block);
  const r = { exists: false, localBytes: 0, localFiles: 0, skipped: [] as SkippedEntry[], badNames: [] as string[] };
  let top: fs.Stats;
  try {
    top = fs.lstatSync(source);
  } catch {
    return r;
  }
  r.exists = true;
  const rel = (abs: string) => path.relative(dataRoot, abs).split(path.sep).join('/');
  if (!top.isDirectory()) {
    if (top.isFile()) {
      r.localFiles = 1;
      r.localBytes = top.size;
    } else r.skipped.push({ path: rel(source), note: '不是普通文件' });
    return r;
  }
  const stack = [source];
  while (stack.length) {
    const dir = stack.pop()!;
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const abs = path.join(dir, e.name);
      if (exfatBadChar.test(e.name)) r.badNames.push(rel(abs));
      if (e.isDirectory()) stack.push(abs);
      else if (e.isFile()) {
        r.localFiles++;
        r.localBytes += fs.lstatSync(abs).size;
      } else if (e.isSymbolicLink()) {
        const to = fs.readlinkSync(abs);
        r.skipped.push({ path: rel(abs), note: `→ ${to}${fs.existsSync(abs) ? '' : '（断链）'}` });
      } else r.skipped.push({ path: rel(abs), note: '（套接字、管道这类特殊文件）' });
    }
  }
  r.skipped.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  r.badNames.sort();
  return r;
};

// ---------- 进程 ----------

/** 本机的 java 进程：可执行文件、命令行、当前目录。ps 不用 pgrep -f（钩子拦）；当前目录 Mac 用 lsof、Linux 读 /proc */
export const listJavaProcesses = (): ProcessRow[] => {
  if (isWindows) return [];
  const comm = tryRun(['ps', '-axww', '-o', 'pid=,comm=']);
  const rows = new Map<number, ProcessRow>();
  for (const line of comm.stdout.split('\n')) {
    const m = /^\s*(\d+) (.+)$/.exec(line);
    if (m && path.basename(m[2]!.trim()) === 'java') rows.set(Number(m[1]), { pid: Number(m[1]), exe: m[2]!.trim(), args: '', cwd: null });
  }
  if (!rows.size) return [];
  const pids = [...rows.keys()].join(',');
  for (const line of tryRun(['ps', '-ww', '-o', 'pid=,args=', '-p', pids]).stdout.split('\n')) {
    const m = /^\s*(\d+) (.*)$/.exec(line);
    const row = m && rows.get(Number(m[1]));
    if (row) row.args = m[2]!;
  }
  if (isMac) {
    // -F 输出一行一个字段：p<pid>、f<fd>、n<路径>
    let pid = 0;
    for (const line of tryRun(['lsof', '-a', '-d', 'cwd', '-p', pids, '-Fn']).stdout.split('\n')) {
      if (line.startsWith('p')) pid = Number(line.slice(1));
      else if (line.startsWith('n') && rows.has(pid)) rows.get(pid)!.cwd = line.slice(1);
    }
  } else {
    for (const row of rows.values()) {
      try {
        row.cwd = fs.readlinkSync(`/proc/${row.pid}/cwd`);
      } catch {
        // 进程刚退出或看不了别人的
      }
    }
  }
  return [...rows.values()];
};

const mentions = (args: string, dir: string) => {
  const at = args.indexOf(dir);
  if (at < 0) return false;
  const next = args[at + dir.length];
  return next === undefined || next === '/' || next === path.sep || /[\s"'=:]/.test(next);
};

/** 命令行里写着、或当前目录在要备份的块里的 java 进程：取材服务端（当前目录是服务端目录，命令行只有相对路径）、Prism 起的客户端（命令行里有 实例/<名>/natives） */
export const javaUsersOf = (rows: readonly ProcessRow[], blocks: readonly Pick<BlockPlan, 'block' | 'source'>[]): JavaUser[] =>
  rows.flatMap((p) => {
    for (const b of blocks) {
      if (p.cwd && isInside(p.cwd, b.source)) return [{ pid: p.pid, block: b.block, via: `当前目录 ${p.cwd}`, command: p.args || p.exe }];
      if (mentions(p.args, b.source) || mentions(p.args, realOrSelf(b.source))) return [{ pid: p.pid, block: b.block, via: '命令行里有它的路径', command: p.args }];
    }
    return [];
  });

// ---------- rsync ----------

/** 照 12-06 手动同步的参数；-8 和 --out-format 是为了逐个文件读出名字和大小（不加 -8 中文名会转义成 \#ddd） */
export const rsyncArgs = (source: string, targetParent: string, dryRun: boolean) => [
  rsyncProgram,
  dryRun ? '-rtn' : '-rt',
  '--modify-window=1',
  '--stats',
  '-8',
  '--out-format=%i|%l|%n',
  source,
  targetParent.endsWith('/') ? targetParent : `${targetParent}/`,
];

export type RsyncTally = { files: number; bytes: number; names: { name: string; size: number }[]; statsFiles?: number; statsBytes?: number };

/** 读 rsync 的输出：%i|%l|%n 一行一项，只数普通文件（目录的 cd+++、.d..t 不算）；--stats 的数（openrsync「Total transferred file size: 1 B」，GNU 带千分位逗号） */
export const tallyRsyncOutput = (lines: readonly string[]): RsyncTally => {
  const r: RsyncTally = { files: 0, bytes: 0, names: [] };
  for (const line of lines) {
    const m = /^([<>]f[^|]*)\|(\d+)\|(.+)$/.exec(line);
    if (m) {
      r.files++;
      r.bytes += Number(m[2]);
      r.names.push({ name: m[3]!, size: Number(m[2]) });
      continue;
    }
    const files = /^Number of (?:regular )?files transferred: ([\d,]+)/.exec(line);
    if (files) r.statsFiles = Number(files[1]!.replace(/,/g, ''));
    const bytes = /^Total transferred file size: ([\d,]+)/.exec(line);
    if (bytes) r.statsBytes = Number(bytes[1]!.replace(/,/g, ''));
  }
  return r;
};

const roundUp = (n: number, unit: number) => Math.ceil(n / unit) * unit;

/** rsync -n 一块：要传几个、多少，新的有几个（盘上还没有），盘上要占多少 */
const dryRunBlock = async (b: BlockPlan, cluster: number): Promise<PendingTransfer> => {
  const lines: string[] = [];
  await runCmd(rsyncArgs(b.source, path.dirname(b.target), true), { quiet: true, onStdoutLine: (l) => lines.push(l) });
  const t = tallyRsyncOutput(lines);
  const parent = path.dirname(b.target);
  const newFiles = t.names.filter((n) => !fs.existsSync(path.join(parent, n.name))).length;
  // 每个文件至少占一簇；这台 Mac 写进 exFAT 的每个文件还都带一个 4 KB 的 ._ 文件（系统给新文件加的 com.apple.provenance 扩展属性，exFAT 存不了只能另写一个文件），再占一簇
  const diskBytes = t.names.reduce((s, n) => s + roundUp(n.size, cluster) + cluster, 0);
  return { files: t.files, newFiles, bytes: t.statsBytes ?? t.bytes, diskBytes };
};

// ---------- 记录 ----------

const recordHeader = [
  '# mc-anim 数据根备份记录',
  '',
  '`anim backup --apply` 每次同步完在表末追加一行。`数据根/` 下照本机数据根的原路径放；只增不删，本机删了的这里照留；符号链接不同步（exFAT 存不了）。',
  '「各块」里的大小、文件数是同步时本机那一块的总量，「传」是这次实际拷的。',
  '',
  '| 时间（UTC） | 机器 | 代码 | 用时 | 结果 | 各块 |',
  '|---|---|---|---|---|---|',
  '',
].join('\n');

const cell = (s: string) => s.replace(/\|/g, '\\|').replace(/[\r\n]+/g, ' ');

/** 盘上记录的最后一行（表格里的） */
export const lastRecordLine = (backupRoot: string): string | null => {
  try {
    const rows = fs.readFileSync(path.join(backupRoot, recordFileName), 'utf8').split('\n').filter((l) => /^\| \d{4}-/.test(l));
    return rows.at(-1) ?? null;
  } catch {
    return null;
  }
};

// ---------- 预演 ----------

export type PlanInput = { dataRoot: string; disk: string; blocks: readonly string[] };

export const planBackup = async (input: PlanInput, deps: PlanDeps): Promise<BackupPlan> => {
  const backupRoot = path.join(input.disk, backupDirName);
  const mirrorRoot = path.join(backupRoot, mirrorDirName);
  const diskState = deps.probeDisk(input.disk);
  const blocks: BlockPlan[] = input.blocks.map((block) => ({ block, source: path.join(input.dataRoot, block), target: path.join(mirrorRoot, block), ...scanBlock(input.dataRoot, block) }));
  const checks: CheckLine[] = [];
  const blockers: string[] = [];
  const addBlocker = (text: string, details?: string[]) => {
    blockers.push(text);
    checks.push({ level: '✗', text, details });
  };

  if (!fs.existsSync(rsyncProgram)) addBlocker(`本机没有 ${rsyncProgram}（备份照 Mac 自带的 openrsync 写的）`);
  if (diskState.mounted) {
    const isExfat = diskState.fsType?.toLowerCase() === 'exfat';
    checks.push({ level: isExfat ? '✓' : '!', text: isExfat ? `盘插着：${input.disk}，exFAT，簇 ${diskState.clusterBytes / 1024} KiB` : `盘插着：${input.disk}，可文件系统是 ${diskState.fsType ?? '认不出'}、不是 exFAT（照样能同步；换过盘就改配置 backup_disk）` });
  } else addBlocker(`盘不能用：${diskState.why}`);
  const inside = blocks.filter((b) => isInside(backupRoot, b.source) || isInside(b.source, backupRoot));
  if (inside.length) addBlocker(`备份目录 ${backupRoot} 和要备份的 ${inside.map((b) => b.block).join('、')} 套在一起`);

  const missing = blocks.filter((b) => !b.exists);
  if (missing.length) checks.push({ level: '!', text: `本机没有 ${missing.map((b) => b.block).join('、')}，跳过` });

  if (diskState.mounted && blockers.length === 0) {
    for (const b of blocks) if (b.exists) b.pending = await dryRunBlock(b, diskState.clusterBytes);
    const need = blocks.reduce((s, b) => s + (b.pending?.diskBytes ?? 0), 0);
    if (need > diskState.freeBytes) addBlocker(`空间不够：盘上剩 ${sizeText(diskState.freeBytes)}，这次约要 ${sizeText(need)}`);
    else checks.push({ level: '✓', text: `空间够：盘上剩 ${sizeText(diskState.freeBytes)}，这次约要 ${sizeText(need)}（按簇取整，每个文件另加一簇给 ._ 文件）` });
  }

  const badNames = blocks.flatMap((b) => b.badNames);
  if (badNames.length) {
    checks.push({
      level: '!',
      text: `${badNames.length} 个名字带 exFAT 存不了的字符（: * ? " < > | \\ 和控制字符）：Mac 的 exFAT 驱动换成私用区字符照样存、Mac 上读回来是原名，拿到 Windows 上名字会变；要在 Windows 上读就先改名`,
      details: listHead(badNames),
    });
  } else checks.push({ level: '✓', text: '文件名：没有 exFAT 存不了的字符（: * ? " < > | \\ 和控制字符）' });

  const skipped = blocks.flatMap((b) => b.skipped);
  if (skipped.length) checks.push({ level: '!', text: `${skipped.length} 个符号链接或特殊文件不同步（exFAT 存不了，rsync 不带 -l 跳过）`, details: listHead(skipped.map((s) => `${s.path} ${s.note}`)) });
  else checks.push({ level: '✓', text: '没有符号链接' });

  const javaUsers = javaUsersOf(deps.listJava(), blocks.filter((b) => b.exists));
  if (javaUsers.length) {
    addBlocker(
      `${javaUsers.length} 个 java 进程在用要备份的块（取材服务端或客户端开着，存档正在写，同步会拷到写了一半的文件）：先停（anim mcai game stop、停服），或用 --only 只备别的块`,
      javaUsers.map((u) => `pid ${u.pid}，${u.block}：${u.via}；${u.command.slice(0, 160)}`),
    );
  } else checks.push({ level: '✓', text: '没有 java 进程在用要备份的块（取材服务端、客户端都没开）' });

  const pendingBlocks = blocks.filter((b) => b.pending);
  const estimateSec = pendingBlocks.length
    ? pendingBlocks.reduce((s, b) => s + (b.localFiles + b.skipped.length) * measuredScanSecPerEntry + b.pending!.bytes / measuredBytesPerSec + b.pending!.files * measuredSecPerFile, 0)
    : null;
  return { dataRoot: input.dataRoot, disk: input.disk, backupRoot, mirrorRoot, diskState, blocks, javaUsers, checks, blockers, lastRecord: lastRecordLine(backupRoot), estimateSec };
};

const listHead = (items: readonly string[], n = 20) => [...items.slice(0, n), ...(items.length > n ? [`……另 ${items.length - n} 个`] : [])];

const secText = (s: number) => (s >= 90 ? `${(s / 60).toFixed(0)} 分钟` : `${Math.max(1, Math.round(s))} 秒`);

export const formatPlan = (plan: BackupPlan, apply: boolean): string[] => {
  const out: string[] = [`备份：${plan.dataRoot} → ${plan.mirrorRoot}`];
  if (plan.lastRecord) {
    const [time, machine, commit, , result] = plan.lastRecord.split(' | ').map((s) => s.replace(/^\|\s*/, '').trim());
    out.push(`上次备份：${time}，${machine}，代码 ${commit}，${result}`);
  } else if (plan.diskState.mounted) out.push(`盘上还没有 ${recordFileName}`);
  out.push('');
  for (const b of plan.blocks) {
    out.push(b.exists ? `${b.block}：本机 ${sizeText(b.localBytes)}，${b.localFiles} 个文件` : `${b.block}：本机没有，跳过`);
    out.push(`  源    ${b.source}`, `  目标  ${b.target}`);
    if (!b.exists) continue;
    if (b.pending) out.push(`  要传  ${b.pending.files} 个${b.pending.files ? `（新 ${b.pending.newFiles}、改 ${b.pending.files - b.pending.newFiles}），${sizeText(b.pending.bytes)}` : ''}`);
    else out.push('  要传  盘不能用，算不了');
  }
  const total = plan.blocks.reduce((s, b) => ({ bytes: s.bytes + b.localBytes, files: s.files + b.localFiles }), { bytes: 0, files: 0 });
  const pending = plan.blocks.filter((b) => b.pending);
  const pendingFiles = pending.reduce((s, b) => s + b.pending!.files, 0);
  const pendingBytes = pending.reduce((s, b) => s + b.pending!.bytes, 0);
  out.push('', `合计：本机 ${sizeText(total.bytes)}，${total.files} 个文件${pending.length ? `；要传 ${pendingFiles} 个、${sizeText(pendingBytes)}` : ''}${plan.estimateSec !== null ? `；预计约 ${secText(plan.estimateSec)}` : ''}`);
  out.push('', '检查：');
  for (const c of plan.checks) {
    out.push(`${c.level} ${c.text}`);
    for (const d of c.details ?? []) out.push(`    ${d}`);
  }
  out.push('');
  if (plan.blockers.length) out.push(`有 ${plan.blockers.length} 项 ✗，${apply ? '不同步' : '--apply 也不会同步'}。`);
  else if (!apply) out.push('预演，没写盘。要同步：anim backup --apply');
  while (out.at(-1) === '') out.pop();
  return out.filter((l, i) => l !== '' || out[i - 1] !== '');
};

// ---------- 同步 ----------

export type BlockResult = { block: string; ok: boolean; files: number; bytes: number; sec: number; localBytes: number; localFiles: number; error?: string };

export type ApplyOptions = { machine: string; commit: string; log: (line: string) => void; now?: () => number; progressEverySec?: number };

/** 逐块 rsync（不带 -n），每块报传了几个、多少、用时；全部跑完往盘上 00-备份记录.md 追加一行。一块失败接着跑下一块 */
export const applyBackup = async (plan: BackupPlan, o: ApplyOptions): Promise<{ ok: boolean; results: BlockResult[]; recordFile: string; sec: number; cleaned: { files: number; bytes: number } }> => {
  if (plan.blockers.length) throw new Error(`有 ${plan.blockers.length} 项 ✗，不同步：${plan.blockers.join('；')}`);
  const now = o.now ?? Date.now;
  const started = now();
  const release = keepAwake();
  const results: BlockResult[] = [];
  try {
    for (const b of plan.blocks) {
      if (!b.exists) continue;
      const parent = path.dirname(b.target);
      fs.mkdirSync(parent, { recursive: true });
      const expect = b.pending;
      o.log(`${b.block}：开始${expect ? `（要传 ${expect.files} 个、${sizeText(expect.bytes)}）` : ''}`);
      const t0 = now();
      const lines: string[] = [];
      let done = 0;
      let doneBytes = 0;
      const timer = setInterval(() => o.log(`  ${b.block}：已传 ${done}${expect ? `/${expect.files}` : ''} 个、${sizeText(doneBytes)}，${secText((now() - t0) / 1000)}`), (o.progressEverySec ?? 30) * 1000);
      try {
        await runCmd(rsyncArgs(b.source, parent, false), {
          quiet: true,
          onStdoutLine: (l) => {
            lines.push(l);
            const m = /^[<>]f[^|]*\|(\d+)\|/.exec(l);
            if (m) {
              done++;
              doneBytes += Number(m[1]);
            }
          },
        });
        const t = tallyRsyncOutput(lines);
        const r: BlockResult = { block: b.block, ok: true, files: t.files, bytes: t.statsBytes ?? t.bytes, sec: (now() - t0) / 1000, localBytes: b.localBytes, localFiles: b.localFiles };
        results.push(r);
        o.log(`  ${b.block}：${b.localFiles} 个文件，传了 ${r.files} 个、${sizeText(r.bytes)}，${r.sec.toFixed(1)} 秒`);
      } catch (e) {
        const t = tallyRsyncOutput(lines);
        const r: BlockResult = { block: b.block, ok: false, files: t.files, bytes: t.bytes, sec: (now() - t0) / 1000, localBytes: b.localBytes, localFiles: b.localFiles, error: (e as Error).message };
        results.push(r);
        o.log(`  ✗ ${b.block}：rsync 失败（已传 ${r.files} 个、${sizeText(r.bytes)}，${r.sec.toFixed(1)} 秒）：${r.error}`);
      } finally {
        clearInterval(timer);
      }
    }
  } finally {
    release();
  }
  const sec = (now() - started) / 1000;
  const ok = results.every((r) => r.ok);
  const recordFile = appendRecord(plan.backupRoot, { time: utcTime(started), machine: o.machine, commit: o.commit, sec, results });
  // 写记录也会再生一个 ._，所以放在最后
  const cleaned = cleanAppleDouble(plan.backupRoot, plan.mirrorRoot, plan.dataRoot);
  if (cleaned.files) o.log(`清掉盘上备份目录里 Mac 写的 ._ 文件 ${cleaned.files} 个、${sizeText(cleaned.bytes)}`);
  return { ok, results, recordFile, sec, cleaned };
};

/** AppleDouble 文件头的魔数（00 05 16 07） */
const appleDoubleMagic = Buffer.from([0x00, 0x05, 0x16, 0x07]);

const isAppleDouble = (file: string) => {
  const head = Buffer.alloc(4);
  const fd = fs.openSync(file, 'r');
  try {
    return fs.readSync(fd, head, 0, 4, 0) === 4 && head.equals(appleDoubleMagic);
  } finally {
    fs.closeSync(fd);
  }
};

/**
 * 删备份目录（backupRoot）里 Mac 写的 ._ 文件：名字 ._ 开头、文件头是 AppleDouble 的魔数、本机数据根同一路径没有这个文件（真有 ._ 开头的数据文件就照留）。
 * 只动 backupRoot 底下，盘上别的目录不碰（用户 12-06 定）
 */
export const cleanAppleDouble = (backupRoot: string, mirrorRoot: string, dataRoot: string): { files: number; bytes: number } => {
  if (!fs.existsSync(backupRoot)) return { files: 0, bytes: 0 };
  let files = 0;
  let bytes = 0;
  for (const e of fs.readdirSync(backupRoot, { recursive: true, withFileTypes: true })) {
    if (!e.isFile() || !e.name.startsWith('._')) continue;
    const f = path.join(e.parentPath, e.name);
    if (isInside(f, mirrorRoot) && fs.existsSync(path.join(dataRoot, path.relative(mirrorRoot, f)))) continue;
    if (!isAppleDouble(f)) continue;
    bytes += fs.statSync(f).size;
    fs.rmSync(f);
    files++;
  }
  return { files, bytes };
};

export const recordRow = (r: { time: string; machine: string; commit: string; sec: number; results: readonly BlockResult[] }) => {
  const failed = r.results.filter((x) => !x.ok);
  const blocks = r.results.map((x) => `${x.block} ${sizeText(x.localBytes)}、${x.localFiles} 个，${x.ok ? '' : '失败，'}传 ${x.files} 个、${sizeText(x.bytes)}、${x.sec.toFixed(1)} 秒`).join('；');
  return `| ${[r.time, r.machine, r.commit, `${r.sec.toFixed(1)} 秒`, failed.length ? `${failed.map((x) => x.block).join('、')} 失败` : '成功', blocks].map(cell).join(' | ')} |`;
};

export const appendRecord = (backupRoot: string, r: Parameters<typeof recordRow>[0]) => {
  const file = path.join(backupRoot, recordFileName);
  fs.mkdirSync(backupRoot, { recursive: true });
  if (!fs.existsSync(file)) fs.writeFileSync(file, recordHeader, 'utf8');
  const text = fs.readFileSync(file, 'utf8');
  fs.appendFileSync(file, `${text.endsWith('\n') ? '' : '\n'}${recordRow(r)}\n`, 'utf8');
  return file;
};
