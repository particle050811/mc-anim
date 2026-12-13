import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { afterAll, describe, expect, it } from 'vitest';
import { collectInventory, displayWidth, formatInventory, isRegenerable, parseStashList, parseStatus, parseWorktreeList, splitMemoryChanges, type InventoryRow } from './worktree盘点.ts';
import { addWorktree, commitFile, git, makeTestRepo, mergeInto, writeFile, type TestRepo } from './worktree测试仓库.ts';

const repos: TestRepo[] = [];
afterAll(() => {
  for (const r of repos) fs.rmSync(r.root, { recursive: true, force: true });
});

/** 一个刚退出的进程号：认指纹临时检出的进程「已经不在」 */
const deadPid = () => spawnSync(process.execPath, ['-e', '']).pid!;

describe('解析 git 输出', () => {
  it('worktree list -z：分支、分离头指针、锁、目录不在了', () => {
    const text = ['worktree /a/主', 'HEAD 1111', 'branch refs/heads/main', '', 'worktree /a/wt/甲', 'HEAD 2222', 'detached', 'locked 在用', '', 'worktree /a/wt/乙', 'HEAD 3333', 'branch refs/heads/乙', 'prunable gitdir file points to non-existent location', '', ''].join('\0');
    expect(parseWorktreeList(text)).toEqual([
      { dir: path.resolve('/a/主'), head: '1111', branch: 'main', locked: null, prunable: null, bare: false },
      { dir: path.resolve('/a/wt/甲'), head: '2222', branch: null, locked: '在用', prunable: null, bare: false },
      { dir: path.resolve('/a/wt/乙'), head: '3333', branch: '乙', locked: null, prunable: 'gitdir file points to non-existent location', bare: false },
    ]);
  });

  it('status -z：改名带原路径，未跟踪、被忽略照收', () => {
    expect(parseStatus(['R  新.txt', '旧.txt', '?? 甲/', '!! node_modules/', ' M 乙.ts', ''].join('\0'))).toEqual([
      { code: 'R ', path: '新.txt', from: '旧.txt' },
      { code: '??', path: '甲/' },
      { code: '!!', path: 'node_modules/' },
      { code: ' M', path: '乙.ts' },
    ]);
  });

  it('只有两头都在 .agents/memory/ 下的改动放过', () => {
    const { blocking, memory } = splitMemoryChanges([
      { code: ' M', path: '.agents/memory/甲.md' },
      { code: '??', path: '.agents/memory/新/乙.md' },
      { code: 'R ', path: '.agents/memory/丙.md', from: '.agents/memory/旧丙.md' },
      { code: 'R ', path: '.agents/memory/丁.md', from: 'docs/丁.md' },
      { code: '??', path: '.agents/' },
      { code: ' M', path: '.agents/skills/ysm-character/SKILL.md' },
      { code: ' M', path: 'CLAUDE.md' },
    ]);
    expect(memory.map((e) => e.path)).toEqual(['.agents/memory/甲.md', '.agents/memory/新/乙.md', '.agents/memory/丙.md']);
    expect(blocking.map((e) => e.path)).toEqual(['.agents/memory/丁.md', '.agents/', '.agents/skills/ysm-character/SKILL.md', 'CLAUDE.md']);
  });

  it('被忽略的：依赖、缓存、构建产物随 worktree 删，别的当有用的', () => {
    for (const p of ['node_modules/', '作品/把回忆拼好给你/node_modules/', '.venv/', 'py/anim_py/__pycache__/', 'a/b.pyc', '.pytest_cache/v/', '.ruff_cache/', '.DS_Store', 'pipeline/.DS_Store', 'x.tsbuildinfo', '.claude/skills/image-flow', '.claude/skills/image-flow/', 'sourcing/mod/build/', 'sourcing/mod/.gradle/', 'sourcing/mod/bin/', 'sourcing/mod/.settings/'])
      expect(isRegenerable(p), p).toBe(true);
    for (const p of ['预览/', 'out/', 'anim.local.toml', '作品/私有作品/', 'sourcing/mod/run/', '.playwright-mcp/', '.claude/worktrees/', 'build/'])
      expect(isRegenerable(p), p).toBe(false);
  });

  it('stash：认出分支，分支没了标出来', () => {
    const text = ['stash@{0}\x001794674164\x00On 重打-astra: 重打：中断现场', 'stash@{1}\x001794600000\x00WIP on main: 1234567 起头', 'stash@{2}\x001794500000\x00On (no branch): 游离'].join('\n');
    expect(parseStashList(text, (b) => b === 'main')).toEqual([
      { ref: 'stash@{0}', timeMs: 1794674164000, subject: 'On 重打-astra: 重打：中断现场', branch: '重打-astra', branchExists: false },
      { ref: 'stash@{1}', timeMs: 1794600000000, subject: 'WIP on main: 1234567 起头', branch: 'main', branchExists: true },
      { ref: 'stash@{2}', timeMs: 1794500000000, subject: 'On (no branch): 游离', branch: null, branchExists: false },
    ]);
  });

  it('中文、全角标点按两格对齐', () => {
    expect(displayWidth('前半段-F1娜迦')).toBe(13);
    expect(displayWidth('main（主检出）')).toBe(14);
  });
});

describe('collectInventory', () => {
  const repo = makeTestRepo();
  repos.push(repo);
  const { mainDir, wtRoot, dataRoot } = repo;

  // 已经合进 main 的
  const mergedDir = addWorktree(repo, '合完');
  commitFile(mergedDir, '合完.txt', '甲', '合完的活');
  mergeInto(mainDir, '合完');
  // 提交被摘进 main（cherry-pick）的：领先 1 个，cherry 没有 +（main 先往前走一个，摘过去的提交才和原来的不是同一个）
  const pickedDir = addWorktree(repo, '等价');
  const picked = commitFile(pickedDir, '等价.txt', '庚', '等价的活');
  commitFile(mainDir, 'main后来.txt', '乙', 'main 后来的提交');
  git(mainDir, 'cherry-pick', picked);
  // 开了还没提交、main 又往前走了的
  addWorktree(repo, '新开');
  commitFile(mainDir, 'main又来.txt', '辛', 'main 又一个提交');
  // 和 main 同一提交的（之后 main 不再提交）
  addWorktree(repo, '同提交');
  // 集成分支：甲并进来了，乙开在它上面接着做，丙和它同一提交；集成自己有两处没提交
  const integrationDir = addWorktree(repo, '集成');
  commitFile(integrationDir, '集成.txt', '丙', '集成的活');
  const subA = addWorktree(repo, '集成-甲', '集成');
  commitFile(subA, '甲.txt', '丁', '甲的活');
  mergeInto(integrationDir, '集成-甲');
  const subB = addWorktree(repo, '集成-乙', '集成');
  commitFile(subB, '乙.txt', '戊', '乙的活');
  writeFile(subB, 'node_modules/.cache/webpack/a.pack', Buffer.alloc(1000));
  addWorktree(repo, '集成-丙', '集成');
  writeFile(integrationDir, '集成.txt', '改了没提交');
  writeFile(integrationDir, '新文件.txt', '没跟踪');
  // 只有分支没有 worktree 的
  const lonelyDir = addWorktree(repo, '孤枝');
  commitFile(lonelyDir, '孤枝.txt', '己', '孤枝的活');
  git(mainDir, 'worktree', 'remove', lonelyDir);
  // 分支已经删了的 stash
  const goneDir = addWorktree(repo, '走了');
  writeFile(goneDir, '共用.txt', '改一下');
  git(goneDir, 'stash', 'push', '-q', '-m', '留着');
  git(mainDir, 'worktree', 'remove', goneDir);
  git(mainDir, 'branch', '-D', '走了');
  // 主检出：记忆目录有一处没提交
  writeFile(mainDir, '.agents/memory/笔记.md', '记一笔');
  // mc-anim-wt/ 下的异常
  writeFile(wtRoot, 'mc-anim-data/run/logs/耗时.tsv', 'x');
  fs.mkdirSync(path.join(wtRoot, '孤儿目录'));
  fs.mkdirSync(path.join(wtRoot, `.认指纹-0123456789ab-${deadPid()}`));

  const inventory = collectInventory({ mainDir, wtRoot, dataRoot });
  const row = async (name: string): Promise<InventoryRow> => (await inventory).rows.find((r) => r.name === name)!;

  it('主检出排第一，记忆目录的改动单说', async () => {
    const r = (await inventory).rows[0]!;
    expect(r).toMatchObject({ name: 'main', isMainCheckout: true, ahead: null, uncommitted: 1, memoryChanges: 1 });
    expect(r.notes.join()).toMatch(/其中 \.agents\/memory\/ 1 处（wt done 放过）/);
  });

  it('比 main、cherry、并进了谁', async () => {
    expect(await row('合完')).toMatchObject({ ahead: 0, cherryPlus: 0, relations: ['已并进 main'] });
    expect(await row('新开')).toMatchObject({ ahead: 0, behind: 1, relations: ['没有自己的提交'] });
    expect(await row('同提交')).toMatchObject({ ahead: 0, behind: 0, relations: ['和 main 同一提交'] });
    // 集成-乙 开在并过甲的集成上，也含甲，但只列最早并进的；集成-丙 和 集成 同一提交，分不出先后，两个都列
    expect(await row('集成-甲')).toMatchObject({ ahead: 2, cherryPlus: 2, relations: ['已并进 集成、集成-丙'] });
    expect((await row('集成')).relations).toEqual(['和 集成-丙 同一提交', '集成-乙 接着它做']);
    expect((await row('集成-丙')).relations).toEqual(['和 集成 同一提交', '集成-乙 接着它做']);
    expect((await row('集成-乙')).relations).toEqual([]);
    expect(await row('等价')).toMatchObject({ ahead: 1, behind: 3, cherryPlus: 0, relations: ['改动都已在 main（cherry 没有 +）'] });
  });

  it('未提交、webpack 缓存、没有 worktree 的分支', async () => {
    expect((await row('集成')).uncommitted).toBe(2);
    expect((await row('集成-甲')).uncommitted).toBe(0);
    const b = await row('集成-乙');
    expect(b.webpack).toBe(1000);
    expect(b.size).toBeGreaterThan(1000);
    expect((await row('集成-甲')).webpack).toBeNull();
    const lonely = await row('孤枝');
    expect(lonely).toMatchObject({ dir: null, uncommitted: null, size: null, ahead: 1, cherryPlus: 1 });
    expect(lonely.notes).toEqual(['没有 worktree']);
    expect(lonely.lastCommitMs).toBeGreaterThan(0);
  });

  it('stash 和 mc-anim-wt/ 下的异常', async () => {
    const inv = await inventory;
    expect(inv.stashes).toMatchObject([{ ref: 'stash@{0}', branch: '走了', branchExists: false }]);
    const texts = inv.anomalies.map((a) => `${path.basename(a.dir)}：${a.text}`);
    expect(texts).toHaveLength(3);
    expect(texts.find((t) => t.startsWith('mc-anim-data'))).toMatch(new RegExp(`多出来的数据根（真的在 ${dataRoot.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}）：里面有 run/logs`));
    expect(texts.find((t) => t.startsWith('孤儿目录'))).toMatch(/不是 git worktree/);
    expect(texts.find((t) => t.startsWith('.认指纹'))).toMatch(/认指纹的临时检出目录没删/);
  });

  it('打印：表头、每行一个分支、stash、异常', async () => {
    const lines = formatInventory(await inventory);
    const header = lines.find((l) => l.startsWith('分支'))!;
    expect(header).toMatch(/比 main.*cherry.*未提交.*占.*webpack.*最后提交.*最后改动.*并进了谁、备注/);
    const tableLines = lines.slice(lines.indexOf(header), lines.indexOf(header) + 1 + (await inventory).rows.length);
    // 第二列（比 main）在每行同一格起头：分支名里没有空格，第一段非空白加后面的空白就是第一列
    expect(new Set(tableLines.map((l) => displayWidth(/^\S+\s+/.exec(l)![0]))).size).toBe(1);
    expect(lines.join('\n')).toMatch(/stash@\{0\}  \d\d-\d\d \d\d:\d\d  在 走了 上（这个分支已经没了）：留着/);
    expect(lines.join('\n')).toMatch(/孤儿目录：不是 git worktree/);
  });
});
