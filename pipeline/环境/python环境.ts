// worktree 复用主检出的 Python .venv：本检出没有 .venv、且和主检出的 uv.lock 逐字节相同时，只读复用主检出的 .venv。
// 这样 anim check（ruff、pyright、pytest）和日常配音（不带 --group）不会在每个 worktree 里各建一份 30 MB+ 的重复 .venv；
// 分支改了 uv.lock 时自动退回本检出的 uv run --frozen --project，不混用旧依赖。
import fs from 'node:fs';
import path from 'node:path';
import { isWindows } from './配置.ts';
import { mainCheckout } from './路径.ts';

export type VenvResolveOpts = {
  /** 覆盖主检出路径（测试用） */
  mainDir?: string;
  /** 覆盖平台判断（测试用） */
  windows?: boolean;
};

const canonicalDir = (dir: string): string => {
  try {
    return fs.realpathSync(dir);
  } catch {
    return path.resolve(dir);
  }
};

/** 两个目录都存在 uv.lock 且逐字节相同时返回 true */
export const sameUvLock = (dirA: string, dirB: string): boolean => {
  const lockA = path.join(dirA, 'uv.lock');
  const lockB = path.join(dirB, 'uv.lock');
  if (!fs.existsSync(lockA) || !fs.existsSync(lockB)) return false;
  try {
    return fs.readFileSync(lockA).equals(fs.readFileSync(lockB));
  } catch {
    return false;
  }
};

const venvBinPath = (root: string, binName: string, windows: boolean): string =>
  path.join(root, '.venv', windows ? 'Scripts' : 'bin', windows ? `${binName}.exe` : binName);

/** 返回包含可用 .venv 的检出根目录：优先本检出，其次 uv.lock 一致的主检出，都没有返回 null */
export const resolveVenvRoot = (root: string, opts: VenvResolveOpts = {}): string | null => {
  if (fs.existsSync(path.join(root, '.venv'))) return root;
  const mainDir = opts.mainDir ?? mainCheckout();
  if (canonicalDir(root) === canonicalDir(mainDir)) return null;
  if (!fs.existsSync(path.join(mainDir, '.venv'))) return null;
  return sameUvLock(root, mainDir) ? mainDir : null;
};

/** 返回可用的 .venv 可执行文件路径：优先本检出，其次 uv.lock 一致的主检出，都没有返回 null */
export const resolveVenvBin = (root: string, binName: string, opts: VenvResolveOpts = {}): string | null => {
  const windows = opts.windows ?? isWindows;
  const localBin = venvBinPath(root, binName, windows);
  if (fs.existsSync(localBin)) return localBin;
  const mainDir = opts.mainDir ?? mainCheckout();
  if (canonicalDir(root) === canonicalDir(mainDir)) return null;
  const mainBin = venvBinPath(mainDir, binName, windows);
  if (!fs.existsSync(mainBin)) return null;
  return sameUvLock(root, mainDir) ? mainBin : null;
};
