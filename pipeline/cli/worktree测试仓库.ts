// anim wt list、done 测试用的小仓库：临时目录下摆成和本机一样的三件（主检出 mc-anim/、worktree 的 mc-anim-wt/、数据根 mc-anim-data/），
// 不碰真仓库。git 身份、签名、钩子都写进这个仓库自己的配置，不吃本机全局配置。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { runCapture } from '../环境/子进程.ts';

export type TestRepo = { root: string; mainDir: string; wtRoot: string; dataRoot: string };

export const git = (dir: string, ...args: string[]) => runCapture(['git', '-C', dir, ...args]).trim();

export const writeFile = (dir: string, rel: string, content: string | Buffer) => {
  fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
  fs.writeFileSync(path.join(dir, rel), content);
};

export const commitFile = (dir: string, rel: string, content: string, message: string) => {
  writeFile(dir, rel, content);
  git(dir, 'add', '--', rel);
  git(dir, 'commit', '-q', '-m', message);
  return git(dir, 'rev-parse', 'HEAD');
};

export const makeTestRepo = (): TestRepo => {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'wt收尾-')));
  const repo = { root, mainDir: path.join(root, 'mc-anim'), wtRoot: path.join(root, 'mc-anim-wt'), dataRoot: path.join(root, 'mc-anim-data') };
  fs.mkdirSync(repo.mainDir);
  fs.mkdirSync(repo.dataRoot);
  fs.mkdirSync(path.join(root, '空钩子'));
  git(repo.mainDir, 'init', '-q', '-b', 'main');
  for (const [k, v] of [['user.name', '测试'], ['user.email', 't@t'], ['commit.gpgsign', 'false'], ['core.hooksPath', path.join(root, '空钩子')]]) git(repo.mainDir, 'config', k!, v!);
  writeFile(repo.mainDir, '.gitignore', ['node_modules/', '.venv/', '__pycache__/', '/预览/', 'anim.local.toml', '/out/', ''].join('\n'));
  writeFile(repo.mainDir, '共用.txt', '一\n二\n三\n');
  git(repo.mainDir, 'add', '-A');
  git(repo.mainDir, 'commit', '-q', '-m', '起头');
  return repo;
};

/** 照 anim wt new 的位置开：mc-anim-wt/<名>，新分支 <名> */
export const addWorktree = (repo: TestRepo, name: string, from = 'main') => {
  const dir = path.join(repo.wtRoot, name);
  git(repo.mainDir, 'worktree', 'add', '-q', dir, '-b', name, from);
  return dir;
};

/** 在主检出把分支 --no-ff 并进当前分支 */
export const mergeInto = (dir: string, branch: string, message = `合并 ${branch}`) => git(dir, 'merge', '--no-ff', '-q', '-m', message, branch);
