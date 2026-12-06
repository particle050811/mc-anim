// anim wt list 的盘点（用户 12-06 让把 worktree 收尾做成命令，梳理稿 预览/1205-1704-基建梳理 摘要第 5 条）：每个 worktree、分支一行，
// 比 main 领先落后、git cherry main 有没有 +、未提交几处、占多大（webpack 缓存单列）、最后提交和最后改动（UTC）、并进了谁；另列 stash 和 mc-anim-wt/ 下的异常目录。
// 只读。git 一律带 --no-optional-locks：别的会话正在这些 worktree 里提交，status 不去抢 index.lock。
// 「并进」按首父链分：X 含 B 的提交、B 又不在 X 的首父链上才算 B 并进了 X；B 在 X 的首父链上是 X 开在 B 上接着做，不算并进。
// 只靠 环境/ 和 cli/参数.ts，挪进 环境/ 不用改依赖（wt new 在那，这次 环境/ 有别的子 Agent 在改，先放在 cli/）。
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { runCapture, tryRun } from '../环境/子进程.ts';

export const mainBranch = 'main';
/** 主检出里这下面的改动不挡 wt done 的合并：项目记忆放在这，按规矩只改文件、由用户统一整理提交，所以常有没提交的改动 */
export const memoryDirPrefix = '.agents/memory/';

/** 只读的 git：不拿可选锁 */
export const readGit = (dir: string, ...args: string[]) => runCapture(['git', '--no-optional-locks', '-C', dir, ...args]);
export const tryReadGit = (dir: string, ...args: string[]) => tryRun(['git', '--no-optional-locks', '-C', dir, ...args]);

const canonicalPath = (p: string) => {
  let r = path.resolve(p);
  try {
    r = fs.realpathSync.native(r);
  } catch {
    // 目录不在了：按字面比
  }
  r = r.normalize('NFC');
  return process.platform === 'win32' ? r.toLowerCase() : r;
};
export const samePath = (a: string, b: string) => canonicalPath(a) === canonicalPath(b);
/** child 是 parent 本身或在它里面 */
export const isInside = (child: string, parent: string) => {
  const rel = path.relative(canonicalPath(parent), canonicalPath(child));
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
};

export type WorktreeEntry = { dir: string; head: string | null; branch: string | null; locked: string | null; prunable: string | null; bare: boolean };

/** git worktree list --porcelain -z：每行以 NUL 结尾，块之间多一个 NUL */
export const parseWorktreeList = (text: string): WorktreeEntry[] => {
  const out: WorktreeEntry[] = [];
  let current: WorktreeEntry | null = null;
  for (const line of text.split('\0')) {
    if (line === '') {
      if (current) out.push(current);
      current = null;
      continue;
    }
    const space = line.indexOf(' ');
    const key = space < 0 ? line : line.slice(0, space);
    const value = space < 0 ? '' : line.slice(space + 1);
    if (key === 'worktree') {
      if (current) out.push(current);
      current = { dir: path.resolve(value), head: null, branch: null, locked: null, prunable: null, bare: false };
    } else if (!current) continue;
    else if (key === 'HEAD') current.head = value;
    else if (key === 'branch') current.branch = value.replace(/^refs\/heads\//, '');
    else if (key === 'locked') current.locked = value;
    else if (key === 'prunable') current.prunable = value;
    else if (key === 'bare') current.bare = true;
  }
  if (current) out.push(current);
  return out;
};

export const listWorktrees = (mainDir: string) => parseWorktreeList(readGit(mainDir, 'worktree', 'list', '--porcelain', '-z'));

export type StatusEntry = { code: string; path: string; from?: string };

/** git status --porcelain=v1 -z：「XY 路径」，改名、复制的后面再跟一段原路径 */
export const parseStatus = (text: string): StatusEntry[] => {
  const parts = text.split('\0');
  const out: StatusEntry[] = [];
  for (let i = 0; i < parts.length; i++) {
    const item = parts[i]!;
    if (item.length < 4) continue;
    const entry: StatusEntry = { code: item.slice(0, 2), path: item.slice(3) };
    if (/[RC]/.test(entry.code)) entry.from = parts[++i];
    out.push(entry);
  }
  return out;
};

export const statusText = (e: StatusEntry) => `${e.code} ${e.from ? `${e.from} → ` : ''}${e.path}`;

/** 未提交的改动（含未跟踪、不含被忽略的），未跟踪的目录拆成一个个文件数：记忆目录整个没进 Git 时也分得出来，各行的数也是同一个算法 */
export const uncommittedChanges = (dir: string) => parseStatus(readGit(dir, 'status', '--porcelain=v1', '-z', '--untracked-files=all'));

/** 主检出的改动分成挡合并的和放过的（.agents/memory/ 下的；改名的两头都在里面才算） */
export const splitMemoryChanges = (entries: readonly StatusEntry[]) => {
  const inMemory = (e: StatusEntry) => e.path.startsWith(memoryDirPrefix) && (e.from === undefined || e.from.startsWith(memoryDirPrefix));
  return { blocking: entries.filter((e) => !inMemory(e)), memory: entries.filter(inMemory) };
};

/** 主检出现在在哪个分支、有哪些没提交的改动 */
export const mainCheckoutState = (mainDir: string) => ({
  branch: tryReadGit(mainDir, 'symbolic-ref', '--quiet', '--short', 'HEAD').stdout.trim() || null,
  ...splitMemoryChanges(uncommittedChanges(mainDir)),
});

const regenerableDirNames = new Set(['node_modules', '.venv', '__pycache__', '.pytest_cache', '.ruff_cache', '.mypy_cache', '.gradle', '.settings']);

/**
 * 被忽略的东西里能重新生成的：依赖（node_modules，webpack 缓存在里面）、Python 环境和缓存、Gradle 构建产物、IDE 自动生成的、.DS_Store、
 * wt new 从主检出拷来的 .claude/skills。别的（预览/、out/、anim.local.toml、私有作品、sourcing/mod/run……）都当有用的，收尾时挪进 archive
 */
export const isRegenerable = (relPath: string): boolean => {
  const parts = relPath.replace(/\/+$/, '').split('/');
  const base = parts.at(-1) ?? '';
  if (parts.some((s) => regenerableDirNames.has(s))) return true;
  if (base === '.DS_Store' || /\.(pyc|tsbuildinfo)$/.test(base)) return true;
  if (parts[0] === '.claude' && parts[1] === 'skills') return true;
  return parts[0] === 'sourcing' && parts[1] === 'mod' && ['build', 'bin'].includes(parts[2] ?? '');
};

/** 被忽略的条目：匹配忽略规则的目录整个算一条（node_modules/），目录里只有部分被忽略的逐个列 */
export const ignoredEntries = (dir: string): string[] =>
  parseStatus(readGit(dir, 'status', '--porcelain=v1', '-z', '--ignored=matching', '--untracked-files=all'))
    .filter((e) => e.code === '!!')
    .map((e) => e.path);

/** 文件或目录的大小：文件字节数相加（和 anim cache gc 同一算法），不跟符号链接，读不了的跳过 */
export const pathSize = async (p: string): Promise<number> => {
  let st: fs.Stats;
  try {
    st = await fsp.lstat(p);
  } catch {
    return 0;
  }
  if (st.isFile()) return st.size;
  if (!st.isDirectory()) return 0;
  let entries: fs.Dirent[];
  try {
    entries = await fsp.readdir(p, { withFileTypes: true });
  } catch {
    return 0;
  }
  const sizes = await Promise.all(
    entries.map((e) => {
      const child = path.join(p, e.name);
      if (e.isDirectory()) return pathSize(child);
      if (e.isFile()) return fsp.lstat(child).then((s) => s.size, () => 0);
      return 0;
    }),
  );
  return sizes.reduce((a, b) => a + b, 0);
};

export const webpackCacheDir = (checkoutDir: string) => path.join(checkoutDir, 'node_modules', '.cache', 'webpack');

/** 工作文件（跟踪的和没忽略的未跟踪文件）里最近一次改动；git 读不了返回 null */
export const lastFileChange = (dir: string): number | null => {
  const r = tryReadGit(dir, 'ls-files', '-z', '--cached', '--others', '--exclude-standard');
  if (r.exitCode !== 0) return null;
  let latest = 0;
  for (const rel of r.stdout.split('\0')) {
    if (!rel) continue;
    try {
      latest = Math.max(latest, fs.lstatSync(path.join(dir, rel)).mtimeMs);
    } catch {
      // 删掉还没提交的文件
    }
  }
  return latest || null;
};

export type StashEntry = { ref: string; timeMs: number; subject: string; branch: string | null; branchExists: boolean };

/** git stash list --format=%gd%x00%ct%x00%gs；主题是「On <分支>: 说明」或「WIP on <分支>: …」（分支名里不会有冒号） */
export const parseStashList = (text: string, branchExists: (b: string) => boolean): StashEntry[] =>
  text
    .split('\n')
    .filter(Boolean)
    .map((line) => {
      const [ref = '', seconds = '0', subject = ''] = line.split('\0');
      const m = /^(?:WIP on|On) ([^:]+): /.exec(subject);
      const branch = m && m[1] !== '(no branch)' ? m[1]! : null;
      return { ref, timeMs: Number(seconds) * 1000, subject, branch, branchExists: branch !== null && branchExists(branch) };
    });

export type BranchInfo = { name: string; sha: string; commitMs: number };

export const listBranches = (mainDir: string): BranchInfo[] =>
  readGit(mainDir, 'for-each-ref', 'refs/heads', '--format=%(refname:short)%00%(objectname)%00%(committerdate:unix)')
    .split('\n')
    .filter(Boolean)
    .map((line) => {
      const [name = '', sha = '', seconds = '0'] = line.split('\0');
      return { name, sha, commitMs: Number(seconds) * 1000 };
    });

export const branchExists = (mainDir: string, branch: string) => tryReadGit(mainDir, 'rev-parse', '--verify', '--quiet', `refs/heads/${branch}^{commit}`).exitCode === 0;
export const isAncestor = (mainDir: string, a: string, b: string) => tryReadGit(mainDir, 'merge-base', '--is-ancestor', a, b).exitCode === 0;

/** 比 main：[领先, 落后] */
export const aheadBehind = (mainDir: string, ref: string, base = mainBranch): [number, number] => {
  const [behind = '0', ahead = '0'] = readGit(mainDir, 'rev-list', '--left-right', '--count', `${base}...${ref}`).trim().split(/\s+/);
  return [Number(ahead), Number(behind)];
};

export type CherryLine = { sign: '+' | '-'; sha: string; subject: string };
/** git cherry -v <上游> <分支>：+ 是上游里没有等价补丁的提交 */
export const cherry = (mainDir: string, upstream: string, ref: string): CherryLine[] =>
  readGit(mainDir, 'cherry', '-v', upstream, ref)
    .split('\n')
    .filter(Boolean)
    .map((line) => {
      const [sign, sha = '', ...rest] = line.split(' ');
      return { sign: sign === '-' ? '-' : '+', sha, subject: rest.join(' ') };
    });

/**
 * B 和别的分支的关系（B 的提交在不在 X 里）：
 * - 和 X 同一提交；
 * - 并进 X：X 含 B 的提交，B 不在 X 的首父链上（X 用合并提交把 B 并了进来）；
 * - X 接着它做：B 在 X 的首父链上（X 开在 B 上，B 本身没有并进谁）。
 * 对 main：领先 0 个时，在首父链上的是「没有自己的提交」（从 main 开出来还没提交过），不在的是「已并进 main」。
 * 并进、接着做的只留最早的那几个：X 并了 B 以后又从 X 开出来的分支也含 B，不再列（它们的提交头都是 X 的后代）。
 */
export const branchRelations = (mainDir: string, b: { name: string; sha: string }, ahead: number, tips: ReadonlyMap<string, string>, firstParents: (ref: string) => Set<string>): string[] => {
  const mainTip = tips.get(mainBranch);
  if (ahead === 0 && mainTip) {
    if (b.sha === mainTip) return ['和 main 同一提交'];
    return [firstParents(mainBranch).has(b.sha) ? '没有自己的提交' : '已并进 main'];
  }
  const containing = readGit(mainDir, 'branch', '--contains', b.sha, '--format=%(refname:short)')
    .split('\n')
    .filter((x) => x && x !== b.name);
  const earliest = (names: string[]) => names.filter((x) => !names.some((y) => tips.get(y) !== tips.get(x) && isAncestor(mainDir, tips.get(y)!, tips.get(x)!)));
  const same = containing.filter((x) => tips.get(x) === b.sha);
  const merged = earliest(containing.filter((x) => tips.get(x) !== b.sha && !firstParents(x).has(b.sha)));
  const builtOn = earliest(containing.filter((x) => tips.get(x) !== b.sha && firstParents(x).has(b.sha)));
  return [...(merged.length ? [`已并进 ${merged.join('、')}`] : []), ...(same.length ? [`和 ${same.join('、')} 同一提交`] : []), ...(builtOn.length ? [`${builtOn.join('、')} 接着它做`] : [])];
};

export type InventoryRow = {
  name: string;
  branch: string | null;
  dir: string | null;
  isMainCheckout: boolean;
  sha: string;
  ahead: number | null;
  behind: number | null;
  cherryPlus: number | null;
  uncommitted: number | null;
  memoryChanges: number;
  size: number | null;
  webpack: number | null;
  lastCommitMs: number | null;
  lastFileMs: number | null;
  relations: string[];
  notes: string[];
};

export type Anomaly = { dir: string; text: string };
export type Inventory = { rows: InventoryRow[]; stashes: StashEntry[]; anomalies: Anomaly[]; wtRoot: string };

/** 认指纹的临时检出（环境/开worktree.ts 的 openTempCheckout）：mc-anim-wt/.认指纹-<提交前 12 位>-<pid> */
const tempCheckoutName = /^\.认指纹-[0-9a-f]+-(\d+)$/;
const dataRootMarkers = ['store', '私有', 'terrain', 'cache', 'run', '交付', 'archive', '基线', '段签', '认可参考', '发布', 'game'];

const processAlive = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === 'EPERM';
  }
};

const latestMtime = (p: string, depth: number): number => {
  let st: fs.Stats;
  try {
    st = fs.lstatSync(p);
  } catch {
    return 0;
  }
  let t = st.mtimeMs;
  if (st.isDirectory() && depth > 0) for (const name of fs.readdirSync(p)) t = Math.max(t, latestMtime(path.join(p, name), depth - 1));
  return t;
};

/** 目录下两层的子目录名（a/b），说清多出来的数据根里有什么；多了只列前几个 */
const innerDirs = (dir: string, limit = 8) => {
  const names = fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .flatMap((e) => {
      const subs = fs.readdirSync(path.join(dir, e.name), { withFileTypes: true }).filter((s) => s.isDirectory());
      return subs.length ? subs.map((s) => `${e.name}/${s.name}`) : [e.name];
    });
  return names.length > limit ? [...names.slice(0, limit), `等 ${names.length} 个`] : names;
};

/** mc-anim-wt/ 下不该有的：多出来的数据根、git 里没登记的目录、进程已经不在的认指纹临时检出 */
export const scanWorktreeRoot = async (wtRoot: string, registered: readonly WorktreeEntry[], dataRoot: string): Promise<Anomaly[]> => {
  if (!fs.existsSync(wtRoot)) return [];
  const out: Anomaly[] = [];
  for (const e of fs.readdirSync(wtRoot, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    if (!e.isDirectory()) continue;
    const dir = path.join(wtRoot, e.name);
    const isRegistered = registered.some((w) => samePath(w.dir, dir));
    const temp = tempCheckoutName.exec(e.name);
    if (temp) {
      const pid = Number(temp[1]);
      if (processAlive(pid)) continue;
      out.push({ dir, text: isRegistered ? `认指纹的临时检出没删（进程 ${pid} 已经不在）：git worktree remove --force ${dir}` : `认指纹的临时检出目录没删（git 里已经没登记，进程 ${pid} 也不在）：直接删` });
      continue;
    }
    if (isRegistered || e.name.startsWith('.') || samePath(dir, dataRoot)) continue;
    if (e.name === 'mc-anim-data' || dataRootMarkers.some((m) => fs.existsSync(path.join(dir, m)))) {
      const inner = innerDirs(dir);
      out.push({
        dir,
        text: `多出来的数据根（真的在 ${dataRoot}）：里面有 ${inner.join('、') || '（空）'}，${sizeText(await pathSize(dir))}，最后改动 ${utcShort(latestMtime(dir, 4))}。多半是哪次把数据根算成了 worktree 的上一级；核对后并进真数据根或删掉`,
      });
    } else out.push({ dir, text: '不是 git worktree（git worktree list 里没有）：多半是删 worktree 没删干净，看过没用就删' });
  }
  return out;
};

export const collectInventory = async (o: { mainDir: string; wtRoot: string; dataRoot: string }): Promise<Inventory> => {
  const { mainDir, wtRoot } = o;
  const worktrees = listWorktrees(mainDir);
  const branches = listBranches(mainDir);
  const tips = new Map(branches.map((b) => [b.name, b.sha]));
  const commitTimes = new Map(branches.map((b) => [b.name, b.commitMs]));
  const firstParentSets = new Map<string, Set<string>>();
  const firstParents = (ref: string) => {
    let s = firstParentSets.get(ref);
    if (!s) firstParentSets.set(ref, (s = new Set(readGit(mainDir, 'rev-list', '--first-parent', ref).split('\n').filter(Boolean))));
    return s;
  };
  const hasMain = tips.has(mainBranch);
  const mainCheckoutDir = worktrees[0]?.dir;

  const rows: InventoryRow[] = [];
  const sizeJobs: Promise<void>[] = [];
  const addRow = (branch: string | null, sha: string, w: WorktreeEntry | null) => {
    const isMainCheckout = w !== null && mainCheckoutDir !== undefined && samePath(w.dir, mainCheckoutDir);
    const row: InventoryRow = {
      name: branch ?? `（分离头指针 ${sha.slice(0, 8)}）`,
      branch,
      dir: w?.dir ?? null,
      isMainCheckout,
      sha,
      ahead: null,
      behind: null,
      cherryPlus: null,
      uncommitted: null,
      memoryChanges: 0,
      size: null,
      webpack: null,
      lastCommitMs: branch ? (commitTimes.get(branch) ?? null) : Number(readGit(mainDir, 'log', '-1', '--format=%ct', sha).trim()) * 1000,
      lastFileMs: null,
      relations: [],
      notes: [],
    };
    if (hasMain && branch !== mainBranch) {
      [row.ahead, row.behind] = aheadBehind(mainDir, sha);
      const lines = cherry(mainDir, mainBranch, sha);
      row.cherryPlus = lines.filter((l) => l.sign === '+').length;
      if (branch) row.relations = branchRelations(mainDir, { name: branch, sha }, row.ahead, tips, firstParents);
      if (row.ahead > 0 && row.cherryPlus === 0) row.relations.push('改动都已在 main（cherry 没有 +）');
    }
    if (!w) row.notes.push('没有 worktree');
    else if (w.prunable !== null || !fs.existsSync(w.dir)) row.notes.push(`worktree 目录不在了（${w.dir}）：git worktree prune 清掉登记`);
    else {
      const changes = uncommittedChanges(w.dir);
      const { blocking, memory } = isMainCheckout ? splitMemoryChanges(changes) : { blocking: changes, memory: [] };
      row.uncommitted = blocking.length + memory.length;
      row.memoryChanges = memory.length;
      if (memory.length) row.notes.push(`其中 ${memoryDirPrefix} ${memory.length} 处（wt done 放过）`);
      row.lastFileMs = lastFileChange(w.dir);
      if (w.locked !== null) row.notes.push(`锁着${w.locked ? `（${w.locked}）` : ''}：git worktree unlock 才删得掉`);
      if (!isMainCheckout && !isInside(w.dir, wtRoot)) row.notes.push(`不在 mc-anim-wt/ 下：${w.dir}`);
      const webpackDir = webpackCacheDir(w.dir);
      sizeJobs.push(
        Promise.all([pathSize(w.dir), fs.existsSync(webpackDir) ? pathSize(webpackDir) : null]).then(([size, webpack]) => {
          row.size = size;
          row.webpack = webpack;
        }),
      );
    }
    rows.push(row);
  };

  const isTempCheckout = (w: WorktreeEntry) => tempCheckoutName.test(path.basename(w.dir)) && isInside(w.dir, wtRoot);
  for (const w of worktrees) if (!w.bare && !isTempCheckout(w) && w.head) addRow(w.branch, w.branch ? (tips.get(w.branch) ?? w.head) : w.head, w);
  const checkedOut = new Set(worktrees.map((w) => w.branch).filter((b): b is string => b !== null));
  for (const b of branches) if (!checkedOut.has(b.name)) addRow(b.name, b.sha, null);
  await Promise.all(sizeJobs);

  const collator = new Intl.Collator('zh-Hans-CN');
  rows.sort((a, b) => Number(b.isMainCheckout) - Number(a.isMainCheckout) || Number(a.branch === null) - Number(b.branch === null) || collator.compare(a.name, b.name));

  const stashes = parseStashList(readGit(mainDir, 'stash', 'list', '--format=%gd%x00%ct%x00%gs'), (b) => tips.has(b));
  const anomalies = await scanWorktreeRoot(wtRoot, worktrees, o.dataRoot);
  return { rows, stashes, anomalies, wtRoot };
};

// ---------- 打印 ----------

export const sizeText = (n: number) => (n >= 1e9 ? `${(n / 1e9).toFixed(1)} GB` : n >= 1e6 ? `${(n / 1e6).toFixed(0)} MB` : n >= 1e3 ? `${(n / 1e3).toFixed(0)} KB` : `${n} B`);
/** 月-日 时:分（UTC） */
export const utcShort = (ms: number) => new Date(ms).toISOString().slice(5, 16).replace('T', ' ');

/** 东亚宽字符的码位段（谚文字母、中日韩部首到标点、假名、汉字、彝文、谚文音节、兼容汉字、竖排标点、全角形式、扩展 B 起的汉字） */
const wideRanges: readonly (readonly [number, number])[] = [
  [0x1100, 0x115f], [0x2e80, 0x303e], [0x3041, 0x33ff], [0x3400, 0x4dbf], [0x4e00, 0x9fff], [0xa000, 0xa4cf],
  [0xac00, 0xd7a3], [0xf900, 0xfaff], [0xfe30, 0xfe4f], [0xff00, 0xff60], [0xffe0, 0xffe6], [0x20000, 0x3fffd],
];
/** 终端里占几格：中日韩字和全角标点算两格 */
export const displayWidth = (s: string) => [...s].reduce((n, ch) => n + (wideRanges.some(([a, b]) => ch.codePointAt(0)! >= a && ch.codePointAt(0)! <= b) ? 2 : 1), 0);
const padTo = (s: string, width: number) => s + ' '.repeat(Math.max(0, width - displayWidth(s)));

const dash = '-';
const rowCells = (r: InventoryRow): string[] => [
  r.isMainCheckout ? `${r.name}（主检出）` : r.name,
  r.ahead === null ? dash : `+${r.ahead}/-${r.behind}`,
  r.cherryPlus === null ? dash : r.cherryPlus ? `+${r.cherryPlus}` : '无',
  r.uncommitted === null ? dash : String(r.uncommitted),
  r.size === null ? dash : sizeText(r.size),
  r.webpack === null ? dash : sizeText(r.webpack),
  r.lastCommitMs === null ? dash : utcShort(r.lastCommitMs),
  r.lastFileMs === null ? dash : utcShort(r.lastFileMs),
  [...r.relations, ...r.notes].join('；') || dash,
];

export const formatInventory = (inv: Inventory): string[] => {
  const header = ['分支', '比 main', 'cherry', '未提交', '占', 'webpack', '最后提交', '最后改动', '并进了谁、备注'];
  const table = [header, ...inv.rows.map(rowCells)];
  const widths = header.map((_, i) => Math.max(...table.map((cells) => displayWidth(cells[i]!))));
  const lines = ['时间都是 UTC；比 main = 领先/落后几个提交；cherry = git cherry main <分支> 里 + 的个数（main 里没有等价改动的提交）', ''];
  for (const cells of table) lines.push(cells.map((c, i) => (i === cells.length - 1 ? c : padTo(c, widths[i]!))).join('  ').trimEnd());
  const webpackTotal = inv.rows.reduce((n, r) => n + (r.webpack ?? 0), 0);
  const webpackOfWorktrees = inv.rows.filter((r) => !r.isMainCheckout).reduce((n, r) => n + (r.webpack ?? 0), 0);
  lines.push('', `webpack 缓存合计 ${sizeText(webpackTotal)}，其中 worktree 的 ${sizeText(webpackOfWorktrees)}。「占」按文件大小算：node_modules 是 pnpm 从 store 克隆（Mac）或硬链接的，删了腾不出这么多；webpack 缓存是实打实的`);
  lines.push('', inv.stashes.length ? 'stash（各 worktree 共用一份）：' : 'stash：没有');
  for (const s of inv.stashes) lines.push(`  ${s.ref}  ${utcShort(s.timeMs)}  ${s.branch ? `在 ${s.branch} 上${s.branchExists ? '' : '（这个分支已经没了）'}` : '不在分支上'}：${s.subject.replace(/^(?:WIP on|On) [^:]+: /, '')}`);
  lines.push('', inv.anomalies.length ? `${inv.wtRoot} 下的异常：` : `${inv.wtRoot} 下没有异常目录`);
  for (const a of inv.anomalies) lines.push(`  ${a.dir}：${a.text}`);
  return lines;
};
