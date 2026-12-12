// anim env：列出每项配置的值和来源；anim doctor：查本机能不能跑（必需项不过就退出码 1，可选项只提示）；
// anim wt：new 开 worktree（做法在 开worktree.ts）、list 盘点（worktree盘点.ts）、done 收尾（worktree收尾.ts）。
import fs from 'node:fs';
import path from 'node:path';
import type { Command } from '../cli/命令.ts';
import { UsageError, parseArgs } from '../cli/参数.ts';
import { readAssetRegistry } from '../资产/资产表.ts';
import { bytesPath, readAssetLock } from '../资产/资产锁.ts';
import { readReleaseLock, missingAttachmentCount } from '../分发/发布锁.ts';
import { allConfig, config, dataPath, dataRoot, isMac, isWindows } from './配置.ts';
import { codeRoot, mainCheckout } from './路径.ts';
import { currentWork, listWorks } from './作品.ts';
import { readMemory, readingNote } from './资源.ts';
import { expectedVersion, browserLocation } from '../渲/浏览器.ts';
import { runForeground, tryRun } from './子进程.ts';
import { installDeps, openWorktree, worktreeDir } from './开worktree.ts';
import { skillCopyChecks } from './技能拷贝.ts';
import { commandLineText } from './命令文本.ts';
import { collectInventory, formatInventory, memoryDirPrefix } from './worktree盘点.ts';
import { finishCheckArgs, finishWorktree } from './worktree收尾.ts';
import { utcTime } from '../运行记录/记录.ts';

type CheckResult = { items: string; 过: boolean; required: boolean; note: string };

const isWritable = (dir: string) => {
  try {
    fs.accessSync(dir, fs.constants.W_OK);
    return true;
  } catch {
    return false;
  }
};

/**
 * 本机 ffmpeg、ffprobe 该是的版本。它们不归 pnpm 管（Mac 上是 Homebrew 装的，brew upgrade 会悄悄换掉），拼片、拉响度、剪辑表重压、分享版都用它们。
 * 锁的是 12-06 基建梳理时本机在用的版本（7.1 节）；换版本先确认出片没差，再改这里
 */
export const lockedFfmpegVersion = '9.0.2';
/** `ffmpeg -version` 第一行里的版本号（ffmpeg version 9.0.2 Copyright…） */
export const ffmpegVersionOf = (firstLine: string) => /^\S+ version (\S+)/.exec(firstLine)?.[1];

/** 目录下的文件（相对它、正斜杠）和大小 */
const listFiles = (dir: string): { file: string; size: number }[] =>
  fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => {
    const abs = path.join(e.parentPath, e.name);
    return { file: path.relative(dir, abs).split(path.sep).join('/'), size: fs.statSync(abs).size };
  }).sort((a, b) => a.file.localeCompare(b.file));

const installedVersion = (pkg: string): string | null => {
  try {
    return JSON.parse(fs.readFileSync(path.join(codeRoot(), 'node_modules', pkg, 'package.json'), 'utf8')).version;
  } catch {
    return null;
  }
};

const healthCheck = (): CheckResult[] => {
  const r: CheckResult[] = [];
  const addCheck = (checkItem: string, ok: boolean, note: string, required = true) => r.push({ items: checkItem, 过: ok, required, note: note });

  const wantedNode = fs.readFileSync(path.join(codeRoot(), '.nvmrc'), 'utf8').trim();
  addCheck('Node', process.versions.node.split('.')[0] === wantedNode, `${process.version}（.nvmrc 要 ${wantedNode}）`);

  const pkg = JSON.parse(fs.readFileSync(path.join(codeRoot(), 'package.json'), 'utf8'));
  const pinned = Object.entries({ ...pkg.dependencies, ...pkg.devDependencies } as Record<string, string>).filter(([, v]) => /^\d/.test(v));
  const mismatches = pinned.filter(([k, v]) => installedVersion(k) !== v).map(([k, v]) => `${k} 要 ${v}、装的是 ${installedVersion(k) ?? '没装'}`);
  addCheck('依赖', mismatches.length === 0, mismatches.length ? `${mismatches.join('；')}（跑 pnpm install --frozen-lockfile）` : `${pinned.length} 个锁死版本都对`);
  // pnpm 版本照 package.json 的 packageManager（用户 11-06 定换 pnpm）；corepack enable 后会自动用这一版
  const wantedPnpm = String(pkg.packageManager ?? '').replace(/^pnpm@/, '');
  const havePnpm = tryRun(['pnpm', '--version']);
  addCheck('pnpm', havePnpm.exitCode === 0 && havePnpm.stdout.trim() === wantedPnpm, havePnpm.exitCode === 0 ? `${havePnpm.stdout.trim()}（要 ${wantedPnpm}）` : `没装（要 ${wantedPnpm}：corepack enable，或 npm i -g pnpm@${wantedPnpm}）`);

  for (const tool of ['ffmpeg', 'ffprobe'] as const) {
    const v = tryRun([config(tool), '-version']);
    addCheck(tool, v.exitCode === 0, v.exitCode === 0 ? v.stdout.split('\n')[0]! : `跑不起来：${config(tool)}（装上或设 ANIM_${tool.toUpperCase()}）`);
    if (v.exitCode !== 0) continue;
    const version = ffmpegVersionOf(v.stdout.split('\n')[0]!);
    addCheck(
      `${tool} 版本`,
      version === lockedFfmpegVersion,
      version === lockedFfmpegVersion
        ? `${version}，和锁定的一样`
        : `是 ${version ?? '（认不出）'}，锁定的是 ${lockedFfmpegVersion}：换回这一版，或确认新版出片没差后改 pipeline/环境/命令.ts 的 lockedFfmpegVersion${isMac ? '（Homebrew 装的先 brew pin ffmpeg，免得 brew upgrade 换掉）' : ''}`,
      false,
    );
  }
  const encoderTable = tryRun([config('ffmpeg'), '-hide_banner', '-encoders']).stdout;
  const hasEncoder = (encoderName: string) => new RegExp(`\\s${encoderName}\\s`).test(encoderTable);
  // 切片由 Remotion 自带的 ffmpeg 压，film 只接不重压；本机 ffmpeg 只有分享版要编码器
  addCheck('libsvtav1', hasEncoder('libsvtav1'), hasEncoder('libsvtav1') ? 'anim film --share 用' : 'libsvtav1 不在 ffmpeg 里（anim film --share 要它，换带 libsvtav1 的 ffmpeg）');

  for (const [k, expected] of [['core.quotepath', 'false'], ['core.longpaths', 'true']] as const) {
    const v = tryRun(['git', '-C', codeRoot(), 'config', '--get', k]).stdout.trim();
    addCheck(`git ${k}`, v === expected, v === expected ? v : `是「${v || '没设'}」，要 ${expected}（git config ${k} ${expected}）`);
  }

  const uv = tryRun(['uv', '--version']);
  addCheck('uv', uv.exitCode === 0, uv.exitCode === 0 ? uv.stdout.trim() : '没装（Python 叶子工具要用；见 https://docs.astral.sh/uv/）', false);

  // 子目录不在只提示：用到时各处自己建（从 GitHub 拉下来的新机器上，交付、基线、archive 渲之前都不在，用户 11-13 要照文档能一路走通）
  for (const subdir of ['store', '私有', 'terrain', 'cache', '交付', 'run', '基线', 'archive']) {
    const d = dataPath(subdir);
    if (fs.existsSync(d)) addCheck(`数据根/${subdir}`, isWritable(d), isWritable(d) ? d : `${d} 不可写`);
    else addCheck(`数据根/${subdir}`, false, `${d} 还不在（用到时自动建；要换位置设 ANIM_DATA）`, false);
  }
  // 数据根算错过的痕迹：worktree 里数据根落到 mc-anim-wt/mc-anim-data（12-01 那次是相对路径的 ANIM_DATA，见 配置.ts）。只列出来，看过再挪进数据根或删
  const strayDataRoot = worktreeDir(mainCheckout(), 'mc-anim-data');
  if (fs.existsSync(strayDataRoot)) {
    const files = listFiles(strayDataRoot);
    const shown = files.slice(0, 5).map((f) => `${f.file}（${f.size} 字节）`).join('、');
    addCheck('错位的数据根', false, `${strayDataRoot} 不该在（数据根是 ${dataPath()}），是数据根算错时写进去的：${files.length ? `${files.length} 个文件：${shown}${files.length > 5 ? '…' : ''}` : '空目录'}。看过后有用的挪进数据根，再删掉它`, false);
  }
  const lockDir = config('锁目录');
  addCheck('锁目录', fs.existsSync(lockDir) && isWritable(lockDir), fs.existsSync(lockDir) ? lockDir : `${lockDir} 不在（第一次拿锁时会建）`, false);
  addCheck('游戏环境', fs.existsSync(config('游戏')), config('游戏'), false);
  try {
    const workRoots = listWorks();
    const work = currentWork();
    addCheck('作品', true, `${[...workRoots].map(([name, workRoot]) => `${name}（${path.relative(codeRoot(), workRoot) || '.'}）`).join('、')}；现在选的是 ${work.name}`);
  } catch (e) {
    addCheck('作品', false, (e as Error).message, false);
  }

  // 能不能渲看各作品的发布锁（段 = 全部，段要的字节、地形包都在里面）；共用资产锁里还有没段用到的参考图、旧版，Release 不发，缺了不算错
  let hasReleaseLock = false;
  try {
    for (const [name, workRoot] of listWorks()) {
      const releaseLock = readReleaseLock(workRoot);
      if (!releaseLock) continue;
      hasReleaseLock = true;
      const missing = releaseLock.attachments.filter((a) => missingAttachmentCount(a, dataPath()) > 0);
      addCheck(`素材·${name}`, missing.length === 0, missing.length ? `Release ${releaseLock.label} 的 ${releaseLock.attachments.length} 个附件里有 ${missing.length} 个还没下（anim --work ${name} assets pull）` : `Release ${releaseLock.label} 的 ${releaseLock.attachments.length} 个附件都在数据根`, false);
    }
  } catch {
    // 作品目录有问题上面「作品」一项已经报了
  }
  const assetLock = readAssetLock();
  const missingBytes = Object.entries(assetLock).filter(([, e]) => !fs.existsSync(bytesPath(e))).map(([id]) => id);
  addCheck(
    '资产字节',
    missingBytes.length === 0,
    missingBytes.length ? `共用资产锁有 ${missingBytes.length} 件不在数据根：${missingBytes.slice(0, 5).join('、')}${missingBytes.length > 5 ? '…' : ''}${hasReleaseLock ? '（没有段用到的参考图、旧版也算在里面；能不能渲看上面的「素材·<作品>」）' : ''}` : `资产锁 ${Object.keys(assetLock).length} 件都在`,
    !hasReleaseLock,
  );
  const assetTable = readAssetRegistry();
  const unregistered = Object.keys(assetLock).filter((id) => !assetTable.entryMap.has(id));
  addCheck('资产表', assetTable.issues.length === 0 && unregistered.length === 0, [...assetTable.issues.slice(0, 5), ...(unregistered.length ? [`资产锁里有 ${unregistered.length} 件资产表没登记：${unregistered.slice(0, 5).join('、')}`] : [])].join('；') || `${assetTable.entryMap.size} 条`);

  const browser = browserLocation();
  addCheck('渲染浏览器', fs.existsSync(browser.exePath), fs.existsSync(browser.exePath) ? browser.目录 : `数据根还没有 ${expectedVersion()}（第一次渲染时补：从 node_modules/.remotion 克隆，没有就从国内镜像或 Remotion 下载）`, false);
  for (const s of skillCopyChecks(mainCheckout())) addCheck(`技能·${s.name}`, s.ok, s.note, false);

  const m = readMemory();
  addCheck('内存读数', m !== null, m ? readingNote(m) : '读不到（资源闸不等内存，直接放行）', false);
  return r;
};

export const envCommands: Record<string, Command> = {
  env: {
    usage: 'env',
    note: '列出本机配置的值和来源（环境变量 > anim.local.toml > 默认）',
    noRecord: true,
    跑: async (args) => {
      parseArgs(args, {});
      const { value: values, localFile } = allConfig();
      console.log(`代码根：${codeRoot()}\n主检出：${mainCheckout()}\n本地配置：${localFile ?? '（没有 anim.local.toml）'}\n`);
      for (const [configKey, v] of Object.entries(values)) console.log(`${configKey}：${v.value}\n    取自${v.source}；环境变量 ${v.变量}，anim.local.toml 键 ${v.key}。${v.note}`);
    },
  },
  doctor: {
    usage: 'doctor',
    note: '体检：Node、依赖版本、ffmpeg（和版本锁定值比）、编码器、git 设置、数据根（数据根算错留下的 mc-anim-wt/mc-anim-data 也提示）、资产字节、主检出 .claude/skills 里从别的仓库拷来的技能（image-flow）和源仓库一不一样（不一样给同步命令）',
    跑: async (args, runRecord) => {
      parseArgs(args, {});
      const r = healthCheck();
      for (const x of r) console.log(`${x.过 ? '✓' : x.required ? '✗' : '!'} ${x.items}：${x.note}`);
      const failed = r.filter((x) => !x.过 && x.required);
      for (const x of r.filter((x) => !x.过)) runRecord.log(x.required ? '错误' : '警告', `${x.items}：${x.note}`);
      console.log(failed.length ? `\n${failed.length} 项必需的没过` : '\n必需项全过');
      return failed.length ? 1 : 0;
    },
  },
};

const wtUsage = 'wt new <名> [--from <分支>] | wt list | wt done <名> [--message <说明>] [--merged-into <分支>] [--apply]';

const wtHelp = () =>
  [
    `用法：anim ${wtUsage}`,
    '',
    'new：开 worktree（../mc-anim-wt/<名>，新分支 <名>，默认从 main）并备好依赖：pnpm install --frozen-lockfile（从全机共用的 store 克隆或硬链接，几秒）；不进 Git 的 .claude/skills 复制过去，image-flow 从它的源仓库现拷（不拷主检出那份，那份新旧由 anim doctor 比）。并行任务、子 Agent 开 worktree 都用它。',
    '',
    'list：盘点每个 worktree、分支（主检出排第一行，没有 worktree 的分支也列），只读：',
    '  比 main：领先/落后几个提交；cherry：git cherry main <分支> 里 + 的个数（main 里没有等价改动的提交，「无」就是都在 main 里了）；',
    '  未提交：git status 里几处（含未跟踪）；占：整个 worktree 的文件大小，webpack 缓存（node_modules/.cache/webpack）单列，结尾报合计；',
    '  最后提交、最后改动：分支最后一个提交的时间、工作文件（跟踪的和没忽略的）最近一次改动的时间，都是 UTC；',
    '  并进了谁：已并进 X（X 用合并提交把它并了进来）、和 X 同一提交、X 接着它做（X 开在它上面，它自己没并进谁）；领先 0 个的写「已并进 main」或「没有自己的提交」（从 main 开出来还没提交过）。',
    '  另列 stash（各 worktree 共用一份，标出分支已经没了的）和 ../mc-anim-wt/ 下的异常：多出来的数据根（比如把数据根算成 worktree 上一级留下的 mc-anim-wt/mc-anim-data）、git 里没登记的目录、进程已经不在的认指纹临时检出。',
    '',
    'done：由负责整合的主 Agent 按 AGENTS.md 收尾，默认只预演（打印每一步会做什么、哪里会挡），加 --apply 才动手；任何一步不过就停，打印做到了哪一步、哪些没做：',
    '  开始前：分支和 worktree 要在；worktree 里没有没提交的改动（不会跟着合并，git worktree remove 也不删）；不在要删的 worktree 里跑（到主检出跑）；要合并的得有 --message。',
    '  1. 在 worktree 里跑它自己的完整 anim check --all-works：所有作品都查（改 engine/、库/ 会动到各部作品），完整档会跑和 main 分叉以来改动相关的测试；预演不跑。',
    `  2. 在主检出 git merge --no-ff -m '合并 <名>：<说明>' <名>（--message 写说明，已经以「合并 <名>」开头的原样用）。主检出要在 main 上、没有没提交的改动，否则停；${memoryDirPrefix} 下的改动放过（项目记忆只改文件、由用户统一整理提交），另列一行「放过：${memoryDirPrefix} 的 N 处改动」；合并要碰到那些文件时 git 自己会拒绝，就停在这步。有冲突就 git merge --abort 退回去，主检出不留半截合并。分支已经在 main 里的跳过 1、2。`,
    '  3. git cherry main <名> 核对没有 +。',
    `  4. 清点被忽略的文件（git status --ignored）：node_modules（含 webpack 缓存）、.venv、__pycache__ 这类缓存、Gradle 构建产物、.DS_Store、wt new 拷来的 .claude/skills 随 worktree 删；别的（预览/、out/、anim.local.toml、私有作品、sourcing/mod/run……）挪进数据根 archive/wt/<名>/（已经有同名的就加 -<UTC 月日-时分>），旁边写 来源.txt。`,
    '  5. git worktree remove（不加 --force）。',
    '  6. git branch -D <名>：能不能删看第 3 步的 cherry（git branch -d 只认并进主检出当前分支的，不靠它）。',
    '  --merged-into <分支>：已经并进别的分支的只收尾不合并（比如 前半段-F* 并进了 第一集前半段）：跳过 1、2，第 3 步核 git cherry <分支> <名> 没有 +。不用 --message，也不管主检出干不干净。',
    '',
    '例：',
    '  anim wt list',
    "  anim wt done 刀碰撞体检 --message '加 anim verify collide 查刀（用户 12-05 要一键排查）'           先预演，没问题再加 --apply",
    '  anim wt done 前半段-F1娜迦 --merged-into 第一集前半段 --apply',
  ].join('\n');

const animIn = (dir: string) => path.join(dir, isWindows ? 'anim.cmd' : 'anim');

export const worktreeCommands: Record<string, Command> = {
  wt: {
    usage: wtUsage,
    note: 'new：开 worktree 并备好依赖（并行任务、子 Agent 都用它）。list：盘点各 worktree、分支（比 main 领先落后、cherry、未提交、占多大和 webpack 缓存、最后提交和改动、并进了谁）、stash、mc-anim-wt/ 下的异常目录。done：收尾，默认只预演，--apply 依次 anim check --all-works、合进 main、cherry 核对、被忽略的有用文件挪进 archive/wt/<名>/、删 worktree、删分支，哪步不过就停；--merged-into 只收尾不合并。详见 anim help wt',
    help: wtHelp,
    跑: async (args, runRecord) => {
      const sub = args[0];
      if (sub === 'new') {
        const p = parseArgs(args, { value: ['--from'] });
        if (p.位置.length !== 2) throw new UsageError('用法：anim wt new <名> [--from <分支>]');
        const r = await openWorktree(p.位置[1]!, p.value['--from'] ?? 'main');
        console.log(`${r.target}\n依赖：${installDeps.join(' ')}${r.carried.length ? `；带过去：${r.carried.join('、')}` : ''}`);
        return;
      }
      if (sub === 'list') {
        const p = parseArgs(args, {});
        if (p.位置.length !== 1) throw new UsageError('用法：anim wt list');
        const mainDir = mainCheckout();
        const inventory = await collectInventory({ mainDir, wtRoot: path.dirname(worktreeDir(mainDir, '_')), dataRoot: dataRoot() });
        for (const line of formatInventory(inventory)) console.log(line);
        return;
      }
      if (sub === 'done') {
        const p = parseArgs(args, { toggles: ['--apply'], value: ['--merged-into', '--message'] });
        if (p.位置.length !== 2) throw new UsageError('用法：anim wt done <名> [--message <说明>] [--merged-into <分支>] [--apply]');
        if (p.value['--merged-into'] !== undefined && p.value['--message'] !== undefined) throw new UsageError('--merged-into 只收尾不合并，不用 --message');
        const branch = p.位置[1]!;
        const apply = p.toggles.has('--apply');
        const result = await finishWorktree({
          mainDir: mainCheckout(),
          dataRoot: dataRoot(),
          branch,
          mergedInto: p.value['--merged-into'],
          message: p.value['--message'],
          apply,
          runningIn: [codeRoot(), process.cwd()],
          runCheck: (dir) => runForeground([animIn(dir), ...finishCheckArgs], { cwd: dir }),
          checkCommandText: (dir) => `cd ${commandLineText([dir])} && ${commandLineText([`.${path.sep}${path.basename(animIn(dir))}`, ...finishCheckArgs])}`,
          log: (line) => console.log(line),
        });
        // 屏幕上 finishWorktree 已经打过，结果直接记进运行记录，不经 runRecord.log 再打一遍
        if (apply) runRecord.events.push({ time: utcTime(), level: result.ok ? '信息' : '错误', text: result.ok ? `${branch} 收尾完了` : `${branch} 收尾停在第 ${result.stoppedAtStep} 步` });
        if (apply && result.archiveDir) runRecord.artifacts.push(result.archiveDir);
        return result.ok ? 0 : 1;
      }
      throw new UsageError('要 anim wt new <名>、anim wt list 或 anim wt done <名> …（anim help wt）');
    },
  },
};
