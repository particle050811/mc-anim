// tests：和 main 分叉以来的改动相关的 vitest；改到 Python 那几处时跑 pytest。完整 check 才跑，--fast 不跑；有测试没过算违规（12-06 基建梳理 3.2 节：合并闸不跑测试）。
// 口径：全量 vitest（359 个文件）机器忙时要两分多钟，所以只跑相关的：vitest --changed <分叉点>，vitest 自己沿 import 图反查哪些测试引到了改动的文件；
//   什么都没改就不起 vitest；改了 package.json、vitest.config（vitest 自己的 forceRerunTriggers）或下面 fullRunTriggers 里的全局输入就全跑。
//   只认 import 图：测试拿 fs 读的表（toml、tsv、夹具 json）改了，图里看不出来，不会被选上。
// 不跑 pipeline/检查/仓库.test.ts：它就是对每部作品跑一遍 check --fast，和 check 自己重复（别的作品用 --all-works 查）。
// 耗时记进 run/logs/阶段耗时.tsv（标签 check，阶段 vitest、pytest）和这条命令的运行记录。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { CheckReport, type CheckContext } from '../../源码/上下文.ts';
import { tryRun, tryRunAsync } from '../../环境/子进程.ts';
import { resolveVenvBin } from '../../环境/python环境.ts';
import { recordPhase, type StageName } from '../../运行记录/阶段.ts';

/** 和哪个分支的分叉点比 */
export const baseBranch = 'main';
/** check 里不跑的测试文件 */
export const skippedTestFiles = ['pipeline/检查/仓库.test.ts'];
/** 改到这些就全跑 vitest：依赖、编译选项和 vitest.config 引的资产插件、别名表，哪个测试都可能受影响，import 图里却连不到 */
export const fullRunTriggers = ['pnpm-lock.yaml', 'tsconfig.json', 'pipeline/资产/vitest插件.ts', 'pipeline/环境/别名.ts'];
/** 改到这些才跑 pytest：py/（anim_py 和 py/tests）、py/tests/test_mcai直连.py 测的 sourcing/mcai/、Python 依赖 */
export const pytestTriggers = ['py/', 'sourcing/mcai/', 'pyproject.toml', 'uv.lock'];

export const needsPytest = (changed: readonly string[]) => changed.some((f) => pytestTriggers.some((t) => (t.endsWith('/') ? f.startsWith(t) : f === t)));

/** 分叉点以来改到的文件：已提交、暂存、没暂存（含删掉的）、没跟踪的，相对仓库根；算不出时给原因 */
export const changedSinceFork = (root: string, base = baseBranch): { forkPoint: string; files: string[] } | { failure: string } => {
  const git = (...args: string[]) => tryRun(['git', '-C', root, '-c', 'core.quotepath=false', ...args]);
  const forkPoint = git('merge-base', base, 'HEAD');
  if (forkPoint.exitCode !== 0) return { failure: `找不到和 ${base} 的分叉点（${forkPoint.stderr.trim().split('\n')[0] || '不在 git 里'}），算不出改了哪些文件` };
  const commit = forkPoint.stdout.trim();
  const diff = git('diff', '--name-only', '-z', commit);
  const untracked = git('ls-files', '--others', '--exclude-standard', '-z');
  const failed = [diff, untracked].find((r) => r.exitCode !== 0);
  if (failed) return { failure: `git 没答出改了哪些文件（${failed.stderr.trim().split('\n')[0]}）` };
  return { forkPoint: commit, files: [...new Set([...diff.stdout.split('\0'), ...untracked.stdout.split('\0')].filter(Boolean))].sort() };
};

const changedSinceForkAsync = async (root: string, base = baseBranch): Promise<{ forkPoint: string; files: string[] } | { failure: string }> => {
  const git = (...args: string[]) => tryRunAsync(['git', '-C', root, '-c', 'core.quotepath=false', ...args]);
  const forkPoint = await git('merge-base', base, 'HEAD');
  if (forkPoint.exitCode !== 0) return { failure: `找不到和 ${base} 的分叉点（${forkPoint.stderr.trim().split('\n')[0] || '不在 git 里'}），算不出改了哪些文件` };
  const commit = forkPoint.stdout.trim();
  const [diff, untracked] = await Promise.all([git('diff', '--name-only', '-z', commit), git('ls-files', '--others', '--exclude-standard', '-z')]);
  const failed = [diff, untracked].find((r) => r.exitCode !== 0);
  if (failed) return { failure: `git 没答出改了哪些文件（${failed.stderr.trim().split('\n')[0]}）` };
  return { forkPoint: commit, files: [...new Set([...diff.stdout.split('\0'), ...untracked.stdout.split('\0')].filter(Boolean))].sort() };
};

const firstLine = (s: string | undefined) => {
  const line = (s ?? '').replace(/\u001b\[[0-9;]*m/g, '').split('\n').map((l) => l.trim()).find(Boolean) ?? '';
  return line.length > 200 ? `${line.slice(0, 200)}…` : line;
};

type VitestJson = {
  numTotalTests?: number;
  testResults?: { name: string; status: string; message?: string; assertionResults?: { fullName: string; status: string; failureMessages?: string[] }[] }[];
};

/** vitest 的 JSON 报告：跑了哪些测试文件、几个用例、哪些没过（文件相对 root） */
export const summarizeVitest = (json: VitestJson, root: string) => {
  const rel = (f: string) => path.relative(root, f).split(path.sep).join('/');
  const failures: { file: string; text: string }[] = [];
  for (const t of json.testResults ?? []) {
    const failedCases = (t.assertionResults ?? []).filter((a) => a.status === 'failed');
    for (const a of failedCases) failures.push({ file: rel(t.name), text: `${a.fullName}：${firstLine(a.failureMessages?.[0])}` });
    if (t.status === 'failed' && !failedCases.length) failures.push({ file: rel(t.name), text: firstLine(t.message) || '这个文件没跑起来' });
  }
  return { files: (json.testResults ?? []).map((t) => rel(t.name)).sort(), testCount: json.numTotalTests ?? 0, failures };
};

/** pytest -q -rfE 的输出：结尾那行小结、没过的用例 */
export const summarizePytest = (output: string) => {
  const lines = output.split('\n').map((l) => l.trim());
  const summary = [...lines].reverse().find((l) => /\b(passed|failed|errors?|skipped|no tests ran)\b.* in [\d.]+s/.test(l))?.replace(/^=+\s*|\s*=+$/g, '') ?? '';
  const failures = lines.filter((l) => /^(FAILED|ERROR) /.test(l)).map((l) => l.replace(/^(FAILED|ERROR) /, ''));
  return { summary, failures };
};

const vitestEntry = () => path.join(path.dirname(createRequire(import.meta.url).resolve('vitest/package.json')), 'vitest.mjs');
/** 本检出或 uv.lock 一致的主检出 .venv 里有 pytest 就直接用，没有才走 uv run 按 uv.lock 建 .venv */
const pytestCommand = (root: string) => {
  const venvBin = resolveVenvBin(root, 'pytest');
  return venvBin ? [venvBin] : ['uv', 'run', '--frozen', '--project', root, 'pytest'];
};

const timedAsync = async <T>(c: CheckContext, stage: StageName, fn: () => Promise<T>): Promise<{ result: T; sec: number }> => {
  const t0 = Date.now();
  const result = await fn();
  const sec = (Date.now() - t0) / 1000;
  recordPhase(c.stageLog, 'check', stage, t0, sec, c.dataRoot ? path.join(c.dataRoot, 'run', 'logs', '阶段耗时.tsv') : undefined);
  return { result, sec };
};

const runVitest = async (c: CheckContext, report: CheckReport, base: string, forkPoint: string, changed: readonly string[]) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'anim-检查-vitest-'));
  try {
    const jsonFile = path.join(tmp, '结果.json');
    const fullRunBy = changed.filter((f) => fullRunTriggers.includes(f));
    // 机器上常有别的 Agent 在渲染：只占一半的核，单个用例、钩子放宽到 120 秒（12-06 实测负载 12 时照 vitest.config 的 30 秒有 6 个用例超时误报）
    const args = ['run', ...(fullRunBy.length ? [] : ['--changed', forkPoint]), '--passWithNoTests', ...skippedTestFiles.flatMap((f) => ['--exclude', f]), '--maxWorkers=50%', '--testTimeout=120000', '--hookTimeout=120000', '--reporter=json', `--outputFile=${jsonFile}`];
    // vitest 自己调 git 列改动的文件：路径要原样出中文，不能被 core.quotepath 转义（转义了就一个都对不上）
    const env = { ...process.env, GIT_CONFIG_COUNT: '1', GIT_CONFIG_KEY_0: 'core.quotepath', GIT_CONFIG_VALUE_0: 'false' };
    const { result: r, sec } = await timedAsync(c, 'vitest', () => tryRunAsync([process.execPath, vitestEntry(), ...args], { cwd: c.root, env }));
    const json = fs.existsSync(jsonFile) ? (JSON.parse(fs.readFileSync(jsonFile, 'utf8')) as VitestJson) : null;
    if (r.exitCode === null) return void report.skipped.push(`vitest：跑不起来（${firstLine(r.stderr)}）`);
    const summary = json ? summarizeVitest(json, c.root) : null;
    for (const f of summary?.failures.slice(0, 30) ?? []) report.错(`vitest：${f.text}`, f.file);
    if (summary && summary.failures.length > 30) report.错(`vitest：另有 ${summary.failures.length - 30} 处没过，没列出`);
    if (r.exitCode !== 0 && !summary?.failures.length) {
      const tail = `${r.stdout}\n${r.stderr}`.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('{')).slice(-8);
      report.错(`vitest 退出码 ${r.exitCode}${json ? '' : '，没出结果'}：${tail.join(' ⏎ ') || '没有输出'}`);
    }
    if (summary) {
      const shown = summary.files.slice(0, 6).join('、');
      report.infoLines.push(
        `vitest：和 ${base} 的分叉点 ${forkPoint.slice(0, 8)} 以来改了 ${changed.length} 个文件，${fullRunBy.length ? `其中有 ${fullRunBy.join('、')}，全跑` : '相关的'} ${summary.files.length} 个测试文件、${summary.testCount} 个用例${summary.failures.length ? `，${summary.failures.length} 处没过` : '全过'}（${sec.toFixed(1)} 秒）` +
          (summary.files.length ? `：${shown}${summary.files.length > 6 ? ' 等' : ''}` : ''),
      );
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
};

const runPytest = async (c: CheckContext, report: CheckReport) => {
  const cmd = pytestCommand(c.root);
  // 复用主检出 .venv 时，其 editable .pth 指向主检出的 py/；把当前检出 py/ 放进 PYTHONPATH 最前面，确保测的是本检出代码
  const pyDir = path.join(c.root, 'py');
  const pythonPath = process.env.PYTHONPATH ? `${pyDir}${path.delimiter}${process.env.PYTHONPATH}` : pyDir;
  const { result: r, sec } = await timedAsync(c, 'pytest', () =>
    tryRunAsync([...cmd, '-q', '-rfE', '-p', 'no:cacheprovider'], { cwd: c.root, env: { ...process.env, PYTHONPATH: pythonPath } }),
  );
  if (r.exitCode === null) return void report.skipped.push(`pytest：跑不起来（${firstLine(r.stderr)}；装 uv 后 uv sync）`);
  const { summary, failures } = summarizePytest(r.stdout);
  if (r.exitCode === 0 || r.exitCode === 5) return void report.infoLines.push(`pytest：改到了 Python 那几处（${pytestTriggers.join('、')}），${summary || '没有测试'}（${sec.toFixed(1)} 秒）`);
  for (const f of failures.slice(0, 30)) report.错(`pytest：${f}`);
  if (!failures.length) report.错(`pytest 退出码 ${r.exitCode}：${summary || firstLine(r.stderr) || r.stdout.trim().split('\n').slice(-3).join(' ⏎ ')}`);
};

/** base 只给量耗时的脚本换（比 HEAD 就是只看没提交的改动）；check 一律比 main */
export const runTestsAgainst = async (c: CheckContext, report: CheckReport, base: string) => {
  const changed = await changedSinceForkAsync(c.root, base);
  if ('failure' in changed) return void report.skipped.push(`vitest、pytest：${changed.failure}；要全跑用 node_modules/.bin/vitest run、uv run pytest`);
  if (!changed.files.length) return void report.infoLines.push(`和 ${base} 的分叉点 ${changed.forkPoint.slice(0, 8)} 以来没有改动，vitest、pytest 都不用跑`);
  const vitestSub = new CheckReport();
  const pytestSub = new CheckReport();
  const jobs: Promise<void>[] = [runVitest(c, vitestSub, base, changed.forkPoint, changed.files)];
  if (needsPytest(changed.files)) jobs.push(runPytest(c, pytestSub));
  else pytestSub.infoLines.push(`pytest：没改到 ${pytestTriggers.join('、')}，不跑`);
  await Promise.all(jobs);
  for (const sub of [vitestSub, pytestSub]) {
    report.violations.push(...sub.violations);
    report.skipped.push(...sub.skipped);
    report.infoLines.push(...sub.infoLines);
  }
};

export const runTests = async (c: CheckContext, report: CheckReport) => runTestsAgainst(c, report, baseBranch);
