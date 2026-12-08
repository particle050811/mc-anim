// 类型：tsc（strict，按根下 tsconfig.json）；Python 用 ruff 和 pyright（范围在 pyproject.toml 的 [tool.ruff]、[tool.pyright]）；
// 改到 sourcing/mod/ 时编译 mod 并跑不开游戏的暮色网格核对。工具没装的记「跳过」并说怎么装，不算违规（anim doctor 另查）。
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { CheckReport, type CheckContext } from '../../源码/上下文.ts';
import { tryRun, tryRunAsync } from '../../环境/子进程.ts';
import { isWindows, config } from '../../环境/配置.ts';
import { codeRoot } from '../../环境/路径.ts';
import { resolveVenvBin, resolveVenvRoot } from '../../环境/python环境.ts';

const packageDir = (pkg: string) => path.dirname(createRequire(import.meta.url).resolve(`${pkg}/package.json`));

/** linkDir：外部作品在本仓库里的软链（tsc 按它报路径），报出来的路径换回 作品/<名>/ */
const collectErrors = (c: CheckContext, output: string, report: CheckReport, labelPrefix: string, lineRule: RegExp, linkDir?: string) => {
  const linkPrefix = linkDir ? `${path.relative(c.root, linkDir).split(path.sep).join('/')}/` : undefined;
  const stripRoots = (l: string) => {
    const x = l.replaceAll(c.root + path.sep, '');
    return linkPrefix ? x.replaceAll(linkPrefix, `${c.workDir}/`) : x;
  };
  const lines = output.split('\n').map((l) => stripRoots(l.trimEnd())).filter(Boolean);
  const errorLines = lines.filter((l) => lineRule.test(l));
  for (const l of (errorLines.length ? errorLines : lines.slice(-10)).slice(0, 50)) report.错(`${labelPrefix}：${l.trim()}`);
  if (errorLines.length > 50) report.错(`${labelPrefix}：另有 ${errorLines.length - 50} 条，没列出`);
};

/**
 * tsc 增量缓存，每个检出一份，不进 Git（node_modules 被忽略）、删 worktree 时一起没。tsc 按文件内容哈希和编译选项判断，TS 版本不同整份作废；
 * 错误也记在里面，没改文件再跑照样报。anim check --deep 不读不写缓存，从头查一遍。
 * ruff 不开缓存：Python 文件少，省不出时间。
 */
export const tscCacheFile = (c: CheckContext) => c.absPath(`node_modules/.cache/anim-check/${c.externalWorkRoot ? `tsc-${c.workName}` : 'tsc'}.tsbuildinfo`);

/**
 * 外部作品的临时 tsconfig：继承根下的，include 加上外部作品。外部目录上面没有 node_modules，它 import 的 npm 包找不到：
 * 在本仓库的 node_modules/.cache 里放一个指向它的软链，开 preserveSymlinks，tsc 就把它的文件当成在软链那里，往上找到本仓库的 node_modules。
 * 不用 paths 把包名指过去：paths 绕过包的 exports，remotion/no-react 这类子路径会解析到没有类型的 .js（node_modules 是 hoisted 的、没有软链，preserveSymlinks 对它们不起作用）。
 * paths、include 在继承的文件里整份替换、相对写它的文件，这里都写成绝对路径
 */
export const externalTsconfig = (c: CheckContext): { file: string; linkDir: string } => {
  const base = JSON.parse(c.读('tsconfig.json')) as { compilerOptions?: { paths?: Record<string, string[]> }; include?: string[] };
  const abs = (p: string) => path.resolve(c.root, p);
  const cacheDir = c.absPath('node_modules/.cache/anim-check');
  const linkDir = path.join(cacheDir, '外部作品', c.workName);
  fs.mkdirSync(path.dirname(linkDir), { recursive: true });
  fs.rmSync(linkDir, { force: true, recursive: false });
  fs.symlinkSync(c.externalWorkRoot!, linkDir, 'dir');
  const paths = Object.fromEntries(Object.entries(base.compilerOptions?.paths ?? {}).map(([k, v]) => [k, v.map(abs)]));
  const file = path.join(cacheDir, `tsconfig-${c.workName}.json`);
  const config = {
    extends: c.absPath('tsconfig.json'),
    compilerOptions: { paths, preserveSymlinks: true },
    include: [...(base.include ?? []).map(abs), linkDir],
    exclude: [path.join(linkDir, '**', 'node_modules')],
  };
  fs.writeFileSync(file, `${JSON.stringify(config, null, 2)}\n`, 'utf8');
  return { file, linkDir };
};

const mergeReport = (target: CheckReport, sub: CheckReport) => {
  target.violations.push(...sub.violations);
  target.pendingMigration.push(...sub.pendingMigration);
  target.notices.push(...sub.notices);
  target.skipped.push(...sub.skipped);
  target.infoLines.push(...sub.infoLines);
};

const prepareTsc = (c: CheckContext) => {
  const external = c.externalWorkRoot ? externalTsconfig(c) : undefined;
  const tsconfig = external?.file ?? c.absPath('tsconfig.json');
  const incrementalFlags = c.deep ? [] : ['--incremental', '--tsBuildInfoFile', tscCacheFile(c)];
  return {
    cmd: [process.execPath, path.join(packageDir('typescript'), 'bin', 'tsc'), '-p', tsconfig, '--noEmit', '--pretty', 'false', ...incrementalFlags],
    linkDir: external?.linkDir,
  };
};

export const runTsc = (c: CheckContext, report: CheckReport) => {
  if (!c.exists('tsconfig.json')) return report.skipped.push('tsc：没有 tsconfig.json');
  const { cmd, linkDir } = prepareTsc(c);
  const r = tryRun(cmd, { cwd: c.root });
  if (r.exitCode !== 0) collectErrors(c, r.stdout + r.stderr, report, 'tsc', /error TS\d+/, linkDir);
};

const runTscAsync = async (c: CheckContext, report: CheckReport) => {
  if (!c.exists('tsconfig.json')) return void report.skipped.push('tsc：没有 tsconfig.json');
  const { cmd, linkDir } = prepareTsc(c);
  const r = await tryRunAsync(cmd, { cwd: c.root });
  if (r.exitCode !== 0) collectErrors(c, r.stdout + r.stderr, report, 'tsc', /error TS\d+/, linkDir);
};

const ruffCmd = () => {
  // ruff 是工具二进制（同 tsc、pyright 取自本仓库 codeRoot()），不在 c.root 找：测试夹具的临时仓库没有 uv.lock，只靠 cwd: c.root 扫样例文件
  const venvBin = resolveVenvBin(codeRoot(), 'ruff');
  const commandArgs = venvBin ? [venvBin] : ['uv', 'run', '--frozen', '--project', codeRoot(), 'ruff'];
  return [...commandArgs, 'check', '--no-cache', '--output-format', 'concise', '.'];
};

export const runRuff = (c: CheckContext, report: CheckReport) => {
  const r = tryRun(ruffCmd(), { cwd: c.root });
  if (r.exitCode === null) return report.skipped.push(`ruff：跑不起来（${r.stderr.trim().split('\n')[0]}；装 uv 后 uv sync）`);
  if (r.exitCode !== 0) collectErrors(c, r.stdout + r.stderr, report, 'ruff', /:\d+:\d+: /);
};

const runRuffAsync = async (c: CheckContext, report: CheckReport) => {
  const r = await tryRunAsync(ruffCmd(), { cwd: c.root });
  if (r.exitCode === null) return void report.skipped.push(`ruff：跑不起来（${r.stderr.trim().split('\n')[0]}；装 uv 后 uv sync）`);
  if (r.exitCode !== 0) collectErrors(c, r.stdout + r.stderr, report, 'ruff', /:\d+:\d+: /);
};

const pyrightCmd = (c: CheckContext) => {
  // pyproject.toml 里 venvPath = "."；worktree 没建 .venv 时通过 --venvpath 复用主检出（uv.lock 一致）
  const sharedVenvRoot = fs.existsSync(path.join(c.root, '.venv')) ? null : resolveVenvRoot(c.root);
  return [
    process.execPath,
    path.join(packageDir('pyright'), 'index.js'),
    '--project',
    c.root,
    ...(sharedVenvRoot ? ['--venvpath', sharedVenvRoot] : []),
  ];
};

export const runPyright = (c: CheckContext, report: CheckReport) => {
  const r = tryRun(pyrightCmd(c), { cwd: c.root });
  if (r.exitCode === null) return report.skipped.push(`pyright：跑不起来（${r.stderr.trim().split('\n')[0]}）`);
  if (r.exitCode !== 0) collectErrors(c, r.stdout + r.stderr, report, 'pyright', / - error: /);
};

const runPyrightAsync = async (c: CheckContext, report: CheckReport) => {
  const r = await tryRunAsync(pyrightCmd(c), { cwd: c.root });
  if (r.exitCode === null) return void report.skipped.push(`pyright：跑不起来（${r.stderr.trim().split('\n')[0]}）`);
  if (r.exitCode !== 0) collectErrors(c, r.stdout + r.stderr, report, 'pyright', / - error: /);
};

/**
 * sourcing/mod/ 有改动（和 main 比、加上工作区）才跑。mod 没有 gradle 的 test 源集，测试是 test/*.sh：
 * 这里跑 twilight-grid-test.sh（先 gradlew build，再核对暮色网格和 mixin 织入）和 game-data-test.sh（游戏导表的出表，不开游戏）；ancient-city-test.sh 是重任务、
 * terrain-edit-test.sh 要旧项目的选种工具，都不在这里跑。Windows 没有 sh，只编译。
 */
export const runGradle = (c: CheckContext, report: CheckReport) => {
  const mod = 'sourcing/mod';
  const wrapper = `${mod}/${isWindows ? 'gradlew.bat' : 'gradlew'}`;
  if (!c.exists(wrapper)) return report.skipped.push(`mod 编译：还没有 ${wrapper}`);
  const diffProbes = [tryRun(['git', '-C', c.root, 'diff', '--name-only', 'main...HEAD']), tryRun(['git', '-C', c.root, 'status', '--porcelain'])];
  const notInGit = diffProbes.some((x) => x.exitCode !== 0);
  if (!notInGit && !diffProbes.some((x) => x.stdout.includes(`${mod}/`))) return report.skipped.push('mod 编译和核对：这次没改到 sourcing/mod/');
  // build.gradle 从 MCAI_GAME 读暮色森林的 jar；1.20.1 的 ForgeGradle 要 JDK 17，配了 ANIM_JAVA_HOME 就用它
  const java = config('java_home');
  const env = { ...process.env, MCAI_GAME: config('游戏'), ...(java ? { JAVA_HOME: java, MCAI_JAVA_HOME: java } : {}) };
  if (isWindows) {
    const r = tryRun([c.absPath(wrapper), 'build', '--console=plain'], { cwd: c.absPath(mod), env });
    if (r.exitCode !== 0) collectErrors(c, r.stdout + r.stderr, report, 'mod 编译', /FAILED|error:/);
    return report.skipped.push('mod 核对：Windows 上没有 sh，只编译，test/twilight-grid-test.sh 没跑');
  }
  const r = tryRun(['sh', 'test/twilight-grid-test.sh'], { cwd: c.absPath(mod), env });
  if (r.exitCode !== 0) collectErrors(c, r.stdout + r.stderr, report, 'mod 编译和暮色网格核对', /FAILED|error:|错误|Exception/);
  const g = tryRun(['sh', 'test/game-data-test.sh'], { cwd: c.absPath(mod), env });
  if (g.exitCode !== 0) collectErrors(c, g.stdout + g.stderr, report, '游戏导表出表核对', /没过|error:|Exception/);
};

const runGradleAsync = async (c: CheckContext, report: CheckReport) => {
  const mod = 'sourcing/mod';
  const wrapper = `${mod}/${isWindows ? 'gradlew.bat' : 'gradlew'}`;
  if (!c.exists(wrapper)) return void report.skipped.push(`mod 编译：还没有 ${wrapper}`);
  const diffProbes = await Promise.all([
    tryRunAsync(['git', '-C', c.root, 'diff', '--name-only', 'main...HEAD']),
    tryRunAsync(['git', '-C', c.root, 'status', '--porcelain']),
  ]);
  const notInGit = diffProbes.some((x) => x.exitCode !== 0);
  if (!notInGit && !diffProbes.some((x) => x.stdout.includes(`${mod}/`))) return void report.skipped.push('mod 编译和核对：这次没改到 sourcing/mod/');
  const java = config('java_home');
  const env = { ...process.env, MCAI_GAME: config('游戏'), ...(java ? { JAVA_HOME: java, MCAI_JAVA_HOME: java } : {}) };
  if (isWindows) {
    const r = await tryRunAsync([c.absPath(wrapper), 'build', '--console=plain'], { cwd: c.absPath(mod), env });
    if (r.exitCode !== 0) collectErrors(c, r.stdout + r.stderr, report, 'mod 编译', /FAILED|error:/);
    return void report.skipped.push('mod 核对：Windows 上没有 sh，只编译，test/twilight-grid-test.sh 没跑');
  }
  const r = await tryRunAsync(['sh', 'test/twilight-grid-test.sh'], { cwd: c.absPath(mod), env });
  if (r.exitCode !== 0) collectErrors(c, r.stdout + r.stderr, report, 'mod 编译和暮色网格核对', /FAILED|error:|错误|Exception/);
  const g = await tryRunAsync(['sh', 'test/game-data-test.sh'], { cwd: c.absPath(mod), env });
  if (g.exitCode !== 0) collectErrors(c, g.stdout + g.stderr, report, '游戏导表出表核对', /没过|error:|Exception/);
};

export const typeCheck = async (c: CheckContext, report: CheckReport) => {
  const hasPy = c.file().some((p) => p.endsWith('.py'));
  const tasks: Promise<CheckReport>[] = [
    (async () => { const sub = new CheckReport(); await runTscAsync(c, sub); return sub; })(),
    ...(hasPy
      ? [
          (async () => { const sub = new CheckReport(); await runRuffAsync(c, sub); return sub; })(),
          (async () => { const sub = new CheckReport(); await runPyrightAsync(c, sub); return sub; })(),
        ]
      : []),
    (async () => { const sub = new CheckReport(); await runGradleAsync(c, sub); return sub; })(),
  ];
  for (const sub of await Promise.all(tasks)) mergeReport(report, sub);
};
