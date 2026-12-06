import fs from 'node:fs';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { finishCheckArgs, finishWorktree, type FinishOptions } from './worktree收尾.ts';
import { addWorktree, commitFile, git, makeTestRepo, mergeInto, writeFile, type TestRepo } from './worktree测试仓库.ts';

const repos: TestRepo[] = [];
afterAll(() => {
  for (const r of repos) fs.rmSync(r.root, { recursive: true, force: true });
});

/** 主检出 + 一个提交过、干净的 worktree「功能」，里面有几样被忽略的文件 */
const setup = () => {
  const repo = makeTestRepo();
  repos.push(repo);
  const wtDir = addWorktree(repo, '功能');
  commitFile(wtDir, '功能.txt', '新功能\n', '加功能');
  writeFile(wtDir, 'node_modules/.cache/webpack/a.pack', Buffer.alloc(2000));
  writeFile(wtDir, 'py/__pycache__/a.pyc', 'x');
  writeFile(wtDir, '预览/图.png', 'png');
  writeFile(wtDir, 'anim.local.toml', 'work = "甲"\n');
  return { repo, wtDir };
};

const run = async (repo: TestRepo, o: Partial<FinishOptions> & { branch: string }) => {
  const lines: string[] = [];
  const checked: string[] = [];
  const result = await finishWorktree({
    mainDir: repo.mainDir,
    dataRoot: repo.dataRoot,
    apply: false,
    runningIn: [repo.root],
    runCheck: async (dir) => {
      checked.push(dir);
      return 0;
    },
    checkCommandText: (dir) => `cd ${dir} && ./anim ${finishCheckArgs.join(' ')}`,
    log: (l) => lines.push(l),
    now: Date.UTC(2026, 11, 6, 4, 5),
    ...o,
  });
  return { result, text: lines.join('\n'), checked };
};

const branches = (repo: TestRepo) => git(repo.mainDir, 'for-each-ref', 'refs/heads', '--format=%(refname:short)').split('\n');
const mainTip = (repo: TestRepo) => git(repo.mainDir, 'rev-parse', 'main');
const merging = (repo: TestRepo) => fs.existsSync(path.join(repo.mainDir, '.git', 'MERGE_HEAD'));

describe('anim wt done', () => {
  it('预演什么都不动，列出每一步', async () => {
    const { repo, wtDir } = setup();
    const before = mainTip(repo);
    const { result, text, checked } = await run(repo, { branch: '功能', message: '加功能' });
    expect(result.ok).toBe(true);
    expect(checked).toEqual([]);
    expect(mainTip(repo)).toBe(before);
    expect(branches(repo)).toContain('功能');
    expect(fs.existsSync(path.join(wtDir, '预览', '图.png'))).toBe(true);
    expect(fs.existsSync(path.join(repo.dataRoot, 'archive'))).toBe(false);
    expect(text).toMatch(/^预演：anim wt done 功能（只看不动，加 --apply 才动手）/);
    expect(text).toMatch(/1\. anim check --all-works\n\s+会在 worktree 里跑：cd .*功能 && \.\/anim check --all-works（预演不跑）/);
    expect(text).toMatch(/试合（git merge-tree）没有冲突/);
    expect(text).toMatch(/会在主检出跑：git merge --no-ff -m '合并 功能：加功能' 功能/);
    expect(text).toMatch(/不要，随 worktree 一起删：.*node_modules\/.*（webpack 缓存 2 KB）/);
    expect(text).toMatch(/会挪：预览\/ .*→ .*archive\/wt\/功能\/预览/);
    expect(text).toMatch(/会挪：anim\.local\.toml/);
    expect(text).not.toMatch(/会挪：.*(node_modules|pycache)/);
    expect(text).toMatch(/6\. git branch -D 功能（能不能删看第 3 步的 cherry）/);
    expect(text).toMatch(/预演完，没有挡着的；加 --apply 照上面做$/);
  });

  it('--apply 依次 check、合并、cherry、挪被忽略的有用文件、删 worktree、删分支', async () => {
    const { repo, wtDir } = setup();
    const { result, text, checked } = await run(repo, { branch: '功能', message: '加功能（用户 12-06 定）', apply: true });
    expect(result).toMatchObject({ ok: true, stoppedAtStep: null });
    expect(checked).toEqual([wtDir]);
    expect(git(repo.mainDir, 'log', '-1', '--format=%s')).toBe('合并 功能：加功能（用户 12-06 定）');
    expect(git(repo.mainDir, 'log', '-1', '--format=%p').split(' ')).toHaveLength(2);
    expect(fs.readFileSync(path.join(repo.mainDir, '功能.txt'), 'utf8')).toBe('新功能\n');
    const archive = path.join(repo.dataRoot, 'archive', 'wt', '功能');
    expect(result.archiveDir).toBe(archive);
    expect(fs.readFileSync(path.join(archive, '预览', '图.png'), 'utf8')).toBe('png');
    expect(fs.readFileSync(path.join(archive, 'anim.local.toml'), 'utf8')).toBe('work = "甲"\n');
    expect(fs.readFileSync(path.join(archive, '来源.txt'), 'utf8')).toMatch(/^分支 功能\n提交 [0-9a-f]{40}\n/);
    expect(fs.existsSync(path.join(archive, 'node_modules'))).toBe(false);
    expect(fs.existsSync(wtDir)).toBe(false);
    expect(git(repo.mainDir, 'worktree', 'list')).not.toMatch(/功能/);
    expect(branches(repo)).toEqual(['main']);
    expect(text).toMatch(/✓ 功能 收尾完了；有用的被忽略文件在 .*archive\/wt\/功能$/);
  });

  it('主检出 .agents/memory/ 下的改动放过，列一行；合并后照样留着没提交', async () => {
    const { repo } = setup();
    commitFile(repo.mainDir, '.agents/memory/旧笔记.md', '旧\n', '记忆');
    writeFile(repo.mainDir, '.agents/memory/旧笔记.md', '改了\n');
    writeFile(repo.mainDir, '.agents/memory/新目录/新笔记.md', '新\n');
    const preview = await run(repo, { branch: '功能', message: '加功能' });
    expect(preview.result.ok).toBe(true);
    expect(preview.text).toMatch(/放过：\.agents\/memory\/ 的 2 处改动/);
    const applied = await run(repo, { branch: '功能', message: '加功能', apply: true });
    expect(applied.result.ok).toBe(true);
    expect(applied.text).toMatch(/放过：\.agents\/memory\/ 的 2 处改动/);
    expect(git(repo.mainDir, 'log', '-1', '--format=%s')).toBe('合并 功能：加功能');
    expect(git(repo.mainDir, '-c', 'core.quotepath=false', 'status', '--porcelain', '--untracked-files=all').split('\n').sort()).toEqual(['?? .agents/memory/新目录/新笔记.md', 'M .agents/memory/旧笔记.md']);
  });

  it('主检出别处有没提交的改动：预演报出来，--apply 开始前就停、不跑 check', async () => {
    const { repo, wtDir } = setup();
    writeFile(repo.mainDir, '共用.txt', '主检出改了没提交\n');
    writeFile(repo.mainDir, '.agents/memory/笔记.md', '记\n');
    const preview = await run(repo, { branch: '功能', message: '加功能' });
    expect(preview.result).toMatchObject({ ok: false, stoppedAtStep: 0 });
    expect(preview.text).toMatch(/放过：\.agents\/memory\/ 的 1 处改动/);
    expect(preview.text).toMatch(/✗ 主检出有 1 处没提交的改动（\.agents\/memory\/ 以外的）：先提交或挪走\n\s+ M 共用\.txt/);
    expect(preview.text).toMatch(/✗ 照现在的状态，--apply 会在开始前停下：主检出有 1 处/);
    const before = mainTip(repo);
    const applied = await run(repo, { branch: '功能', message: '加功能', apply: true });
    expect(applied.result).toMatchObject({ ok: false, stoppedAtStep: 0 });
    expect(applied.checked).toEqual([]);
    expect(applied.text).toMatch(/✗ 开始前就停了，一步都没做：主检出有 1 处没提交的改动/);
    expect(mainTip(repo)).toBe(before);
    expect(fs.existsSync(wtDir)).toBe(true);
  });

  it('主检出不在 main 上就停', async () => {
    const { repo } = setup();
    git(repo.mainDir, 'switch', '-q', '-c', '别的');
    const { result, text } = await run(repo, { branch: '功能', message: '加功能', apply: true });
    expect(result).toMatchObject({ ok: false, stoppedAtStep: 0 });
    expect(text).toMatch(/主检出现在在 别的 上，不是 main/);
  });

  it('check 没过停在第 1 步，主检出不动', async () => {
    const { repo, wtDir } = setup();
    const before = mainTip(repo);
    const { result, text } = await run(repo, { branch: '功能', message: '加功能', apply: true, runCheck: async () => 1 });
    expect(result).toMatchObject({ ok: false, stoppedAtStep: 1 });
    expect(text).toMatch(/✗ 停在第 1 步（anim check --all-works）：anim check --all-works 没过（退出码 1）/);
    expect(text).toMatch(/已做：无\n\s+没做：第 1 步到第 6 步/);
    expect(mainTip(repo)).toBe(before);
    expect(fs.existsSync(wtDir)).toBe(true);
  });

  it('试合有冲突：预演报冲突文件，--apply 开始前就停', async () => {
    const { repo, wtDir } = setup();
    commitFile(wtDir, '共用.txt', '分支改的\n', '分支改共用');
    commitFile(repo.mainDir, '共用.txt', 'main 改的\n', 'main 改共用');
    const preview = await run(repo, { branch: '功能', message: '加功能' });
    expect(preview.result).toMatchObject({ ok: false, stoppedAtStep: 0 });
    expect(preview.text).toMatch(/✗ 试合（git merge-tree）有冲突.*\n\s+冲突：共用\.txt/);
    const applied = await run(repo, { branch: '功能', message: '加功能', apply: true });
    expect(applied.result).toMatchObject({ ok: false, stoppedAtStep: 0 });
    expect(applied.checked).toEqual([]);
    expect(merging(repo)).toBe(false);
  });

  it('跑 check 时 main 动了、合并才冲突：git merge --abort 退回去，停在第 2 步', async () => {
    const { repo, wtDir } = setup();
    commitFile(wtDir, '共用.txt', '分支改的\n', '分支改共用');
    const { result, text } = await run(repo, {
      branch: '功能',
      message: '加功能',
      apply: true,
      runCheck: async () => {
        commitFile(repo.mainDir, '共用.txt', 'main 改的\n', 'check 时 main 改共用');
        return 0;
      },
    });
    expect(result).toMatchObject({ ok: false, stoppedAtStep: 2 });
    expect(text).toMatch(/合并有冲突，已经 git merge --abort 退回去了，主检出没动/);
    expect(text).toMatch(/冲突：共用\.txt/);
    expect(text).toMatch(/已做：anim check --all-works 过了\n\s+没做：第 2 步到第 6 步/);
    expect(merging(repo)).toBe(false);
    expect(git(repo.mainDir, 'status', '--porcelain')).toBe('');
    expect(git(repo.mainDir, 'log', '-1', '--format=%s')).toBe('check 时 main 改共用');
    expect(fs.existsSync(wtDir)).toBe(true);
  });

  it('跑 check 时分支又有新提交就不合', async () => {
    const { repo, wtDir } = setup();
    const { result, text } = await run(repo, {
      branch: '功能',
      message: '加功能',
      apply: true,
      runCheck: async () => {
        commitFile(wtDir, '再加.txt', '再加\n', '再加');
        return 0;
      },
    });
    expect(result).toMatchObject({ ok: false, stoppedAtStep: 2 });
    expect(text).toMatch(/跑 check 的时候 功能 又有了新提交/);
  });

  it('worktree 有没提交的、命令在要删的 worktree 里跑、缺 --message：开始前停', async () => {
    const { repo, wtDir } = setup();
    writeFile(wtDir, '没提交.txt', 'x');
    expect((await run(repo, { branch: '功能', message: '加功能', apply: true })).text).toMatch(/开始前就停了，一步都没做：worktree 里有 1 处没提交的改动/);
    fs.rmSync(path.join(wtDir, '没提交.txt'));
    expect((await run(repo, { branch: '功能', message: '加功能', apply: true, runningIn: [path.join(wtDir, 'py')] })).text).toMatch(/这条命令就在要删的 worktree 里跑/);
    const noMessage = await run(repo, { branch: '功能' });
    expect(noMessage.result).toMatchObject({ ok: false, stoppedAtStep: 0 });
    expect(noMessage.text).toMatch(/--apply 会在开始前停下：合并要写说明：--message/);
    expect((await run(repo, { branch: '没这个' })).text).toMatch(/没有分支 没这个/);
    expect((await run(repo, { branch: 'main' })).text).toMatch(/main 不收尾/);
  });

  it('已经在 main 里的：跳过 check 和合并，照样收尾；主检出这时不在 main 上也删得掉分支', async () => {
    const { repo, wtDir } = setup();
    mergeInto(repo.mainDir, '功能');
    const before = mainTip(repo);
    git(repo.mainDir, 'switch', '-q', '-c', '别的');
    const { result, text, checked } = await run(repo, { branch: '功能', apply: true });
    expect(result.ok).toBe(true);
    expect(checked).toEqual([]);
    expect(text).toMatch(/跳过：分支已经在 main 里了，不用合并/);
    expect(mainTip(repo)).toBe(before);
    expect(fs.existsSync(wtDir)).toBe(false);
    expect(branches(repo)).toEqual(['main', '别的']);
  });

  it('提交被摘进 main、只是改动等价的：cherry 没有 + 照样收，提示合并提交里的改动核不到', async () => {
    const { repo, wtDir } = setup();
    commitFile(repo.mainDir, 'main先走.txt', '走\n', 'main 先走一步');
    git(repo.mainDir, 'cherry-pick', git(wtDir, 'rev-parse', 'HEAD'));
    const { result, text } = await run(repo, { branch: '功能', mergedInto: 'main', apply: true });
    expect(result.ok).toBe(true);
    expect(text).toMatch(/✓ 没有 \+（1 个提交在 main 里有等价改动）\n\s+注意：功能 的提交头不在 main 里，只是改动等价/);
    expect(branches(repo)).toEqual(['main']);
  });

  it('--merged-into：对那个分支核 cherry，没有 + 才删，不合并、不管主检出', async () => {
    const repo = makeTestRepo();
    repos.push(repo);
    const integration = addWorktree(repo, '集成');
    commitFile(integration, '集成.txt', '集成\n', '集成的活');
    const sub = addWorktree(repo, '集成-甲', '集成');
    commitFile(sub, '甲.txt', '甲\n', '甲的活');
    mergeInto(integration, '集成-甲');
    const notMerged = addWorktree(repo, '集成-乙', '集成');
    commitFile(notMerged, '乙.txt', '乙\n', '乙的活');
    writeFile(repo.mainDir, '共用.txt', '主检出有没提交的也不挡\n');
    const before = mainTip(repo);

    const preview = await run(repo, { branch: '集成-甲', mergedInto: '集成' });
    expect(preview.result.ok).toBe(true);
    expect(preview.text).toMatch(/跳过：--merged-into 集成，不合并就不用 check/);
    expect(preview.text).toMatch(/3\. git cherry 集成 集成-甲\n\s+✓ 没有 \+/);
    expect(preview.text).toMatch(/6\. git branch -D 集成-甲/);

    const applied = await run(repo, { branch: '集成-甲', mergedInto: '集成', apply: true });
    expect(applied.result.ok).toBe(true);
    expect(applied.checked).toEqual([]);
    expect(mainTip(repo)).toBe(before);
    expect(fs.existsSync(sub)).toBe(false);
    expect(branches(repo)).not.toContain('集成-甲');

    const blocked = await run(repo, { branch: '集成-乙', mergedInto: '集成', apply: true });
    expect(blocked.result).toMatchObject({ ok: false, stoppedAtStep: 3 });
    expect(blocked.text).toMatch(/有 1 个提交 集成 里没有（没有等价改动），删了分支就丢了\n\s+\+ [0-9a-f]{8} 乙的活/);
    expect(fs.existsSync(notMerged)).toBe(true);
    expect(branches(repo)).toContain('集成-乙');
  });

  it('归档目录已经有同名的就加时间', async () => {
    const { repo } = setup();
    fs.mkdirSync(path.join(repo.dataRoot, 'archive', 'wt', '功能'), { recursive: true });
    const { result } = await run(repo, { branch: '功能', message: '加功能', apply: true });
    expect(result.archiveDir).toBe(path.join(repo.dataRoot, 'archive', 'wt', '功能-1206-0405'));
    expect(fs.existsSync(path.join(result.archiveDir!, '预览', '图.png'))).toBe(true);
  });
});
