// anim wt：new（开 worktree，命令和做法在 环境/命令.ts、环境/开worktree.ts，这里原样转过去）、list（盘点，worktree盘点.ts）、done（收尾，worktree收尾.ts）。
import path from 'node:path';
import type { Command } from './命令.ts';
import { UsageError, parseArgs } from './参数.ts';
import { worktreeCommands as newWorktreeCommands } from '../环境/命令.ts';
import { worktreeDir } from '../环境/开worktree.ts';
import { dataPath, dataRoot, isWindows } from '../环境/配置.ts';
import { codeRoot, mainCheckout } from '../环境/路径.ts';
import { getSpecifiedWork } from '../环境/作品.ts';
import { runForeground } from '../环境/子进程.ts';
import { commandLineText } from '../环境/命令文本.ts';
import { collectInventory, formatInventory, memoryDirPrefix } from '../环境/worktree盘点.ts';
import { finishWorktree } from '../环境/worktree收尾.ts';

const usage = 'wt new <名> [--from <分支>] | wt list | wt done <名> [--message <说明>] [--merged-into <分支>] [--apply]';

const help = () =>
  [
    `用法：anim ${usage}`,
    '',
    'new：开 worktree（../mc-anim-wt/<名>，新分支 <名>，默认从 main）并备好依赖：pnpm install --frozen-lockfile（从全机共用的 store 克隆或硬链接，几秒）；不进 Git 的 .claude/skills 复制过去。并行任务、子 Agent 开 worktree 都用它。',
    '',
    'list：盘点每个 worktree、分支（主检出排第一行，没有 worktree 的分支也列），只读：',
    '  比 main：领先/落后几个提交；cherry：git cherry main <分支> 里 + 的个数（main 里没有等价改动的提交，「无」就是都在 main 里了）；',
    '  未提交：git status 里几处（含未跟踪）；占：整个 worktree 的文件大小，webpack 缓存（node_modules/.cache/webpack）单列，结尾报合计；',
    '  最后提交、最后改动：分支最后一个提交的时间、工作文件（跟踪的和没忽略的）最近一次改动的时间，都是 UTC；',
    '  并进了谁：已并进 X（X 用合并提交把它并了进来）、和 X 同一提交、X 接着它做（X 开在它上面，它自己没并进谁）；领先 0 个的写「已并进 main」或「没有自己的提交」（从 main 开出来还没提交过）。',
    '  另列 stash（各 worktree 共用一份，标出分支已经没了的）和 ../mc-anim-wt/ 下的异常：多出来的数据根（比如把数据根算成 worktree 上一级留下的 mc-anim-wt/mc-anim-data）、git 里没登记的目录、进程已经不在的认指纹临时检出。',
    '',
    'done：照 CLAUDE.md 的收尾流程走，默认只预演（打印每一步会做什么、哪里会挡），加 --apply 才动手；任何一步不过就停，打印做到了哪一步、哪些没做：',
    '  开始前：分支和 worktree 要在；worktree 里没有没提交的改动（不会跟着合并，git worktree remove 也不删）；不在要删的 worktree 里跑（到主检出跑）；要合并的得有 --message。',
    '  1. 在 worktree 里跑它自己的 anim check（给了 --work 就带上）；预演不跑。',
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
const checkArgs = () => {
  const work = getSpecifiedWork();
  return [...(work ? ['--work', work] : []), 'check'];
};

export const worktreeCommands: Record<string, Command> = {
  wt: {
    usage,
    note: 'new：开 worktree 并备好依赖（并行任务、子 Agent 都用它）。list：盘点各 worktree、分支（比 main 领先落后、cherry、未提交、占多大和 webpack 缓存、最后提交和改动、并进了谁）、stash、mc-anim-wt/ 下的异常目录。done：收尾，默认只预演，--apply 依次 check、合进 main、cherry 核对、被忽略的有用文件挪进 archive/wt/<名>/、删 worktree、删分支，哪步不过就停；--merged-into 只收尾不合并。详见 anim help wt',
    help,
    跑: async (args, runRecord) => {
      const sub = args[0];
      if (sub === 'new') return newWorktreeCommands.wt!.跑(args, runRecord);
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
          runCheck: (dir) => runForeground([animIn(dir), ...checkArgs()], { cwd: dir }),
          checkCommandText: (dir) => `cd ${commandLineText([dir])} && ${commandLineText([`.${path.sep}${path.basename(animIn(dir))}`, ...checkArgs()])}`,
          log: (line) => console.log(line),
        });
        if (apply) runRecord.log(result.ok ? '信息' : '错误', result.ok ? `${branch} 收尾完了` : `${branch} 收尾停在第 ${result.stoppedAtStep} 步`);
        if (apply && result.archiveDir) runRecord.artifacts.push(result.archiveDir);
        return result.ok ? 0 : 1;
      }
      throw new UsageError(`要 anim wt new <名>、anim wt list 或 anim wt done <名> …（数据根 archive/wt/ 在 ${dataPath('archive', 'wt')}）`);
    },
  },
};
