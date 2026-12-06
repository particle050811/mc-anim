// anim wt done <名>：照 CLAUDE.md 的收尾流程一步步做（用户 12-06 让做成命令：以前全靠手，会话里写过 git worktree remove 的 231 份、清点被忽略文件的只有 40 份）。
// 默认只预演，--apply 才动手；哪一步不过就停，打印做到了哪一步。步骤：
//   1. 在 worktree 里跑完整的 anim check --all-works  2. 在主检出 git merge --no-ff（主检出要在 main 上、没有没提交的改动；.agents/memory/ 下的放过）
//   3. git cherry main <分支> 没有 +  4. 清点被忽略的文件，node_modules、缓存以外的挪进数据根 archive/wt/<名>/
//   5. git worktree remove  6. 删分支
// --merged-into <分支>：已经并进别的分支的只收尾不合并：跳过 1、2，第 3 步对那个分支核 cherry。
// 删分支用 -D：能不能删看第 3 步的 cherry（CLAUDE.md 的规矩），git branch -d 只认并进主检出当前分支的，主检出不在 main 上时会在删完 worktree 后才失败。
import fs from 'node:fs';
import path from 'node:path';
import { tryRun } from './子进程.ts';
import {
  aheadBehind,
  branchExists,
  cherry,
  ignoredEntries,
  isAncestor,
  isInside,
  isRegenerable,
  listWorktrees,
  mainBranch,
  mainCheckoutState,
  memoryDirPrefix,
  pathSize,
  readGit,
  samePath,
  sizeText,
  statusText,
  tryReadGit,
  uncommittedChanges,
  utcShort,
  webpackCacheDir,
  type StatusEntry,
} from './worktree盘点.ts';

/** 第 1 步跑的 check：完整那档、全部作品（改 engine/、库/ 会动到各部作品；完整档会跑和 main 分叉以来改动相关的测试）。--all-works 不能带 --work */
export const finishCheckArgs = ['check', '--all-works'] as const;
const checkStepName = `anim ${finishCheckArgs.join(' ')}`;
export const finishStepNames = [checkStepName, '合并进 main', 'cherry 核对', '清点被忽略的文件', '删 worktree', '删分支'] as const;

export type FinishOptions = {
  mainDir: string;
  dataRoot: string;
  branch: string;
  /** 已经并进的分支：只收尾不合并 */
  mergedInto?: string;
  /** 合并提交的说明：写成「合并 <分支>：<说明>」 */
  message?: string;
  apply: boolean;
  /** 跑这条命令的代码根和当前目录：在要删的 worktree 里就不干 */
  runningIn: readonly string[];
  /** 在 worktree 里跑 anim <finishCheckArgs>，返回退出码 */
  runCheck: (worktreeDir: string) => Promise<number>;
  /** 打印给人看的 check 命令 */
  checkCommandText: (worktreeDir: string) => string;
  log: (line: string) => void;
  now?: number;
};

export type FinishResult = { ok: boolean; stoppedAtStep: number | null; archiveDir: string | null };

/** 写操作的 git（要拿锁，不加 --no-optional-locks）；不抛，返回退出码和输出 */
const writeGit = (dir: string, ...args: string[]) => tryRun(['git', '-C', dir, ...args]);
const lastLines = (s: string, n = 8) => s.trim().split('\n').slice(-n).join('\n');

/** 月日-时分（UTC），撞名的归档目录后面加 */
const utcStamp = (ms: number) => new Date(ms).toISOString().slice(5, 16).replace(/[-:]/g, '').replace('T', '-');

/** 归档目录：archive/wt/<名>/，已经有了（分支名重复用过）就加上 -<UTC 月日-时分> */
export const archiveDirFor = (dataRoot: string, branch: string, now: number) => {
  const safe = branch.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_');
  const base = path.join(dataRoot, 'archive', 'wt', safe);
  return fs.existsSync(base) ? `${base}-${utcStamp(now)}` : base;
};

/** 挪一个文件或目录：同一块盘直接改名，跨盘复制后删 */
const moveEntry = (from: string, to: string) => {
  fs.mkdirSync(path.dirname(to), { recursive: true });
  try {
    fs.renameSync(from, to);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'EXDEV') throw e;
    fs.cpSync(from, to, { recursive: true, preserveTimestamps: true, verbatimSymlinks: true });
    fs.rmSync(from, { recursive: true, force: true });
  }
};

const mergeMessage = (branch: string, message: string) => (message.startsWith(`合并 ${branch}`) ? message : `合并 ${branch}：${message}`);

/** 不碰工作区试合一遍（git merge-tree --write-tree，git 2.38 起有）：返回冲突的文件；git 太旧试不了返回 null */
export const predictConflicts = (mainDir: string, branch: string): string[] | null => {
  const r = tryReadGit(mainDir, 'merge-tree', '--write-tree', '--name-only', '--no-messages', '-z', mainBranch, branch);
  if (r.exitCode === 0) return [];
  if (r.exitCode !== 1) return null;
  // -z：「树\0文件\0文件\0」，文件名不加引号（不然非 ASCII 的名字在 core.quotepath 没关的机器上是八进制转义）
  return [...new Set(r.stdout.split('\0').slice(1).filter(Boolean))];
};

const listSome = (items: readonly string[], n = 10) => [...items.slice(0, n), ...(items.length > n ? [`……还有 ${items.length - n} 处`] : [])];

export const finishWorktree = async (o: FinishOptions): Promise<FinishResult> => {
  const { log, mainDir, branch } = o;
  const now = o.now ?? Date.now();
  const mergeMode = o.mergedInto === undefined;
  const target = o.mergedInto ?? mainBranch;
  const doneSteps: string[] = [];
  let blocker: { step: number; text: string } | null = null;
  let archiveDir: string | null = null;

  /** 记下挡着的事；--apply 时返回 true，调用处就地停 */
  const block = (step: number, text: string, details: readonly string[] = []) => {
    log(`   ✗ ${text}`);
    for (const d of details) log(`       ${d}`);
    blocker ??= { step, text };
    return o.apply;
  };
  const finish = (): FinishResult => {
    log('');
    if (!blocker) {
      log(o.apply ? `✓ ${branch} 收尾完了${archiveDir ? `；有用的被忽略文件在 ${archiveDir}` : ''}` : '预演完，没有挡着的；加 --apply 照上面做');
      return { ok: true, stoppedAtStep: null, archiveDir };
    }
    const b: { step: number; text: string } = blocker;
    if (!o.apply) log(`✗ 照现在的状态，--apply 会${b.step === 0 ? '在开始前' : `在第 ${b.step} 步（${finishStepNames[b.step - 1]}）`}停下：${b.text}`);
    else {
      log(b.step === 0 ? `✗ 开始前就停了，一步都没做：${b.text}` : `✗ 停在第 ${b.step} 步（${finishStepNames[b.step - 1]}）：${b.text}`);
      log(`   已做：${doneSteps.length ? doneSteps.join('；') : '无'}`);
      if (b.step > 0) log(`   没做：第 ${b.step} 步${b.step < finishStepNames.length ? `到第 ${finishStepNames.length} 步` : ''}`);
    }
    return { ok: false, stoppedAtStep: b.step, archiveDir };
  };

  log(o.apply ? `收尾 ${branch}${mergeMode ? '' : `（已并进 ${target}，不合并）`}` : `预演：anim wt done ${branch}${mergeMode ? '' : ` --merged-into ${target}`}（只看不动，加 --apply 才动手）`);

  // ---------- 开始前 ----------
  if (!branchExists(mainDir, branch)) {
    block(0, `没有分支 ${branch}（anim wt list 看有哪些）`);
    return finish();
  }
  if (branch === mainBranch || branch === target) {
    block(0, branch === mainBranch ? 'main 不收尾' : `--merged-into 要写别的分支，不能是 ${branch} 自己`);
    return finish();
  }
  if (!branchExists(mainDir, target)) {
    block(0, `没有分支 ${target}`);
    return finish();
  }
  const tip = readGit(mainDir, 'rev-parse', `refs/heads/${branch}`).trim();
  const [ahead, behind] = aheadBehind(mainDir, tip);
  const plusVsMain = cherry(mainDir, mainBranch, tip).filter((l) => l.sign === '+').length;
  log(`分支 ${branch}：${tip.slice(0, 8)}（${utcShort(Number(readGit(mainDir, 'log', '-1', '--format=%ct', tip).trim()) * 1000)} UTC），比 main +${ahead}/-${behind}，git cherry main 有 ${plusVsMain} 个 +`);
  const worktrees = listWorktrees(mainDir);
  const mainCheckoutDir = worktrees[0]?.dir ?? mainDir;
  const wt = worktrees.find((w) => w.branch === branch) ?? null;
  const wtGone = wt !== null && (wt.prunable !== null || !fs.existsSync(wt.dir));
  log(`worktree：${wt ? `${wt.dir}${wtGone ? '（目录已经不在了）' : ''}` : '没有'}`);
  if (wt && samePath(wt.dir, mainCheckoutDir)) {
    block(0, `${branch} 是主检出现在的分支，先在主检出切回 main`);
    return finish();
  }
  if (wt && !wtGone) {
    const here = o.runningIn.find((p) => isInside(p, wt.dir));
    if (here && block(0, `这条命令就在要删的 worktree 里跑（${here}）：到主检出跑，cd ${mainCheckoutDir} 再 ./anim wt done ${branch}`)) return finish();
    if (wt.locked !== null && block(0, `worktree 锁着${wt.locked ? `（${wt.locked}）` : ''}：确认没人用了再 git worktree unlock ${wt.dir}`)) return finish();
    const nested = worktrees.filter((w) => w !== wt && isInside(w.dir, wt.dir));
    if (nested.length && block(0, `worktree 里面还套着别的 worktree，删了它们也没了：${nested.map((w) => w.dir).join('、')}`)) return finish();
    const dirty = uncommittedChanges(wt.dir);
    if (dirty.length && block(0, `worktree 里有 ${dirty.length} 处没提交的改动：先提交或丢掉（没提交的不会跟着合并，git worktree remove 也不删）`, listSome(dirty.map(statusText)))) return finish();
  }
  const alreadyInMain = isAncestor(mainDir, tip, mainBranch);
  const needsMerge = mergeMode && !alreadyInMain;
  const conflicts = needsMerge ? predictConflicts(mainDir, branch) : [];
  const conflictText = '试合（git merge-tree）有冲突：在 worktree 里先 git merge main 解决冲突、提交，再收';

  /**
   * 主检出要在 main 上，.agents/memory/ 以外没有没提交的改动（记忆按规矩只改文件、由用户统一整理提交，主检出里常有没提交的；
   * git merge 本来就只在要碰到本地改动的文件时才拒绝）。放过的照样列一行。--apply 时开始前先看一遍（不白跑 check），合并前再看一遍
   */
  const checkMainCheckout = (step: number, announce: boolean): boolean => {
    const state = mainCheckoutState(mainCheckoutDir);
    if (announce && state.memory.length) log(`   放过：${memoryDirPrefix} 的 ${state.memory.length} 处改动（合并要碰到这些文件时 git 自己会拒绝，那就停在这一步）`);
    if (state.branch !== mainBranch) return block(step, `主检出现在在 ${state.branch ?? '分离头指针'} 上，不是 main：先切回 main`);
    if (state.blocking.length) return block(step, `主检出有 ${state.blocking.length} 处没提交的改动（${memoryDirPrefix} 以外的）：先提交或挪走`, listSome(state.blocking.map((e: StatusEntry) => statusText(e))));
    return false;
  };
  if (needsMerge) {
    if (!wt || wtGone) {
      block(0, `${branch} 没有 worktree，跑不了 ${checkStepName}：已经并进别的分支就用 --merged-into <分支>，不然先开个检出跑过 check 再合`);
      return finish();
    }
    if (!o.message?.trim() && block(0, '合并要写说明：--message <一句话>，合并提交写成「合并 <分支>：<说明>」')) return finish();
    if (o.apply && checkMainCheckout(0, false)) return finish();
    if (o.apply && conflicts?.length && block(0, conflictText, listSome(conflicts.map((f) => `冲突：${f}`)))) return finish();
  }

  // ---------- 1. check ----------
  log(`1. ${checkStepName}`);
  if (!mergeMode) log(`   跳过：--merged-into ${target}，不合并就不用 check`);
  else if (alreadyInMain) log('   跳过：分支已经在 main 里了，不用合并');
  else {
    if (!o.apply) log(`   会在 worktree 里跑：${o.checkCommandText(wt!.dir)}（预演不跑）`);
    else {
      log(`   ${o.checkCommandText(wt!.dir)}`);
      const code = await o.runCheck(wt!.dir);
      if (code !== 0) {
        block(1, `${checkStepName} 没过（退出码 ${code}），见上面的输出`);
        return finish();
      }
      doneSteps.push(`${checkStepName} 过了`);
    }
  }

  // ---------- 2. 合并 ----------
  log('2. 合并进 main');
  if (!mergeMode) log(`   跳过：--merged-into ${target}，说是已经并进了（第 3 步核）`);
  else if (alreadyInMain) log(`   跳过：${branch} 的提交都在 main 里`);
  else {
    const messageText = mergeMessage(branch, o.message?.trim() || '<说明>');
    if (o.apply && readGit(mainDir, 'rev-parse', `refs/heads/${branch}`).trim() !== tip) {
      block(2, `跑 check 的时候 ${branch} 又有了新提交，check 过的不是现在这版：再跑一遍 anim wt done`);
      return finish();
    }
    if (o.apply && uncommittedChanges(wt!.dir).length) {
      block(2, `跑 check 的时候 worktree 里又有了没提交的改动：先提交或丢掉`);
      return finish();
    }
    // 预演里挡着的算「开始前」：--apply 开始前就看这两样，不白跑 check
    if (checkMainCheckout(o.apply ? 2 : 0, true)) return finish();
    if (behind > 0) log(`   注意：${branch} 落后 main ${behind} 个提交，check 跑的是分支自己，合并后的结果没跑过；落后多的先在 worktree 里 git merge main 再收`);
    if (!o.apply) {
      if (conflicts === null) log('   git 太旧（merge-tree --write-tree 要 2.38 起），试合不了，有没有冲突真合才知道');
      else if (conflicts.length) block(0, conflictText, listSome(conflicts.map((f) => `冲突：${f}`)));
      else log('   试合（git merge-tree）没有冲突');
      log(`   会在主检出跑：git merge --no-ff -m '${messageText.split('\n')[0]}' ${branch}`);
    } else {
      const r = writeGit(mainCheckoutDir, 'merge', '--no-ff', '--no-edit', '-m', messageText, branch);
      if (r.exitCode !== 0) {
        const conflictFiles = [...new Set(readGit(mainCheckoutDir, 'diff', '--name-only', '--diff-filter=U', '-z').split('\0').filter(Boolean))];
        const merging = writeGit(mainCheckoutDir, 'rev-parse', '-q', '--verify', 'MERGE_HEAD').exitCode === 0;
        if (merging) writeGit(mainCheckoutDir, 'merge', '--abort');
        block(
          2,
          conflictFiles.length ? `合并有冲突，已经 git merge --abort 退回去了，主检出没动：在 worktree 里先 git merge main 解决冲突、提交，再收` : `git merge 没成${merging ? '（已经 git merge --abort）' : ''}：${lastLines(r.stderr || r.stdout)}`,
          conflictFiles.length ? listSome(conflictFiles.map((f) => `冲突：${f}`)) : [],
        );
        return finish();
      }
      doneSteps.push(`合并进 main（${readGit(mainDir, 'rev-parse', '--short=8', mainBranch).trim()}）`);
      log(`   ✓ ${messageText.split('\n')[0]}`);
    }
  }

  // ---------- 3. cherry ----------
  log(`3. git cherry ${target} ${branch}`);
  const lines = cherry(mainDir, target, branch);
  const plus = lines.filter((l) => l.sign === '+');
  if (needsMerge && !o.apply) log(`   合并以后核：应该没有 +（现在有 ${plus.length} 个 +，合并进去就没了）`);
  else if (plus.length) {
    if (block(3, `有 ${plus.length} 个提交 ${target} 里没有（没有等价改动），删了分支就丢了`, listSome(plus.map((l) => `+ ${l.sha.slice(0, 8)} ${l.subject}`)))) return finish();
  } else {
    log(`   ✓ 没有 +${lines.length ? `（${lines.length} 个提交在 ${target} 里有等价改动）` : ''}`);
    // 不是祖先、只是补丁等价：分支上合并提交里解冲突的改动 cherry 看不出来
    if (!(needsMerge && !o.apply) && !isAncestor(mainDir, tip, target)) log(`   注意：${branch} 的提交头不在 ${target} 里，只是改动等价；分支上要是有合并提交，里面解冲突的改动 cherry 核不到`);
    if (o.apply) doneSteps.push(`cherry 核过没有 +`);
  }

  // ---------- 4. 被忽略的文件 ----------
  log('4. 清点被忽略的文件（git status --ignored）');
  if (!wt || wtGone) log('   跳过：没有 worktree 目录');
  else {
    const ignored = ignoredEntries(wt.dir);
    const sized = await Promise.all(ignored.map(async (rel) => ({ rel, size: await pathSize(path.join(wt.dir, rel)), regenerable: isRegenerable(rel) })));
    const regenerable = sized.filter((x) => x.regenerable);
    const useful = sized.filter((x) => !x.regenerable);
    const webpack = await pathSize(webpackCacheDir(wt.dir));
    if (regenerable.length) log(`   不要，随 worktree 一起删：${regenerable.map((x) => `${x.rel} ${sizeText(x.size)}`).join('、')}${webpack ? `（webpack 缓存 ${sizeText(webpack)}）` : ''}`);
    if (!useful.length) log('   没有要留的');
    else {
      archiveDir = archiveDirFor(o.dataRoot, branch, now);
      for (const x of useful) log(`   ${o.apply ? '挪' : '会挪'}：${x.rel} ${sizeText(x.size)} → ${path.join(archiveDir, x.rel)}`);
      if (o.apply) {
        const moved: string[] = [];
        try {
          for (const x of useful) {
            moveEntry(path.join(wt.dir, x.rel), path.join(archiveDir, x.rel));
            moved.push(x.rel);
          }
          fs.writeFileSync(
            path.join(archiveDir, '来源.txt'),
            [`分支 ${branch}`, `提交 ${tip}`, `worktree ${wt.dir}`, `收尾 ${new Date(now).toISOString()}`, '挪来的（anim wt done 第 4 步：被忽略的文件里 node_modules、缓存以外的）：', ...useful.map((x) => `  ${x.rel}  ${sizeText(x.size)}`), ''].join('\n'),
          );
        } catch (e) {
          block(4, `挪 ${useful[moved.length]?.rel ?? ''} 没成：${(e as Error).message}${moved.length ? `；已经挪到 ${archiveDir} 的：${moved.join('、')}` : ''}`);
          return finish();
        }
        doneSteps.push(`${useful.length} 个有用的挪进 ${archiveDir}`);
      }
    }
  }

  // ---------- 5. 删 worktree ----------
  log('5. git worktree remove');
  if (!wt) log('   跳过：没有 worktree');
  else {
    const size = wtGone ? 0 : await pathSize(wt.dir);
    if (!o.apply) log(`   会删 ${wt.dir}${wtGone ? '的登记（目录已经不在了）' : `（连被忽略的一起，约 ${sizeText(size)}）`}`);
    else {
      const r = writeGit(mainDir, 'worktree', 'remove', wt.dir);
      if (r.exitCode !== 0) {
        block(5, `git worktree remove 没成：${lastLines(r.stderr || r.stdout)}`);
        return finish();
      }
      doneSteps.push(`删了 worktree ${wt.dir}${wtGone ? '' : `（约 ${sizeText(size)}）`}`);
      log(`   ✓ 删了 ${wt.dir}`);
    }
  }

  // ---------- 6. 删分支 ----------
  log(`6. git branch -D ${branch}（能不能删看第 3 步的 cherry）`);
  if (!o.apply) log(`   会删分支 ${branch}（${tip.slice(0, 8)}）`);
  else {
    const r = writeGit(mainDir, 'branch', '-D', branch);
    if (r.exitCode !== 0) {
      block(6, `删分支没成：${lastLines(r.stderr || r.stdout)}`);
      return finish();
    }
    doneSteps.push(`删了分支 ${branch}`);
    log(`   ✓ 删了分支 ${branch}（原来指着 ${tip.slice(0, 8)}，要找回：git branch ${branch} ${tip.slice(0, 8)}）`);
  }
  return finish();
};
