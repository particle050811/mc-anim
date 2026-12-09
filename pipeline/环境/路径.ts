// 代码根（这份代码所在的检出，worktree 里就是 worktree 根）和主检出（git 公共目录的上一级，预览/、anim.local.toml 放这）。
// 本文件会被 Remotion 用 esbuild 打进 remotion.config.ts 的 CJS 包里，那时 import.meta.dirname 不在，退回从当前目录往上找。
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const packageName = 'mc-anim';

let codeRootCache: string | undefined;
let mainCheckoutCache: string | undefined;

const isCodeRoot = (dir: string) => {
  try {
    return JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')).name === packageName;
  } catch {
    return false;
  }
};

export const codeRoot = (): string => {
  if (codeRootCache) return codeRootCache;
  const startDir = (import.meta as { dirname?: string }).dirname ?? process.cwd();
  for (let dir = path.resolve(startDir); ; dir = path.dirname(dir)) {
    if (isCodeRoot(dir)) return (codeRootCache = dir);
    // 别的仓库把 mc-anim 当依赖、配置被打成 CJS 时，从它的根往上找 node_modules/mc-anim（见 .agents/memory/代码/外部复用.md）
    const depPath = path.join(dir, 'node_modules', packageName);
    if (isCodeRoot(depPath)) return (codeRootCache = fs.realpathSync(depPath));
    if (path.dirname(dir) === dir) throw new Error(`从 ${startDir} 往上找不到 package.json 名为 ${packageName} 的目录，要在仓库里跑`);
  }
};

/** git 对代码根的回答：所在仓库的根和 git 公共目录；问不出来时是原因 */
export type GitCheckoutAnswer = { top: string; common: string } | { failure: string };

const askGit = (root: string): GitCheckoutAnswer => {
  try {
    const [top, common] = execFileSync('git', ['-C', root, 'rev-parse', '--path-format=absolute', '--show-toplevel', '--git-common-dir'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }).split('\n');
    return top && common ? { top, common } : { failure: 'git rev-parse 没答出仓库根和公共目录' };
  } catch (e) {
    // 没装 git、不在仓库里，或 worktree 在主检出的登记没了
    const stderr = String((e as { stderr?: unknown }).stderr ?? '').trim();
    return { failure: stderr.split('\n')[0] || (e as Error).message.split('\n')[0]! };
  }
};

/**
 * git 公共目录的上一级；不在 git 里（公开版解压包、被别的仓库当依赖装进 node_modules）就是代码根。
 * 代码根是 worktree（.git 是文件）却问不出主检出就报错、不回退：回退成代码根的话，数据根的默认值（主检出同级的 mc-anim-data）
 * 会算成 mc-anim-wt/mc-anim-data，锁目录、调度日志都和主检出分了家，两边能同时渲（12-06 基建梳理 1.3 节）。
 */
export const resolveMainCheckout = (root: string, ask: (root: string) => GitCheckoutAnswer = askGit): string => {
  const answer = ask(root);
  // 代码根要正好是那个仓库的根：解压在别的仓库里面时，不能把那个仓库当成主检出
  if ('common' in answer && fs.realpathSync(answer.top) === fs.realpathSync(root)) return path.dirname(fs.realpathSync(answer.common));
  const dotGit = path.join(root, '.git');
  if (fs.existsSync(dotGit) && fs.statSync(dotGit).isFile()) {
    const why = 'failure' in answer ? answer.failure : `git 说这份检出的根是 ${answer.top}`;
    throw new Error(
      `${root} 是 git worktree，却问不出主检出在哪（${why}）。不回退成代码根：那样数据根会算成 ${path.join(path.dirname(root), 'mc-anim-data')}。` +
        `先看 ${dotGit} 里写的 gitdir 还在不在、主检出里 git worktree list 有没有它`,
    );
  }
  return root;
};

export const mainCheckout = (): string => (mainCheckoutCache ??= resolveMainCheckout(codeRoot()));

const canonicalCheckout = (p: string) => {
  const r = path.resolve(fs.realpathSync(p)).normalize('NFC');
  return process.platform === 'win32' ? r.toLowerCase() : r;
};
/** 这份代码所在检出的规范路径（比较用：和 .检出-* 记号里写的同一个写法） */
export const currentCheckout = () => canonicalCheckout(codeRoot());
/** 这份代码是不是主检出（worktree 里是 false；公开版解压包没有 git，算主检出） */
export const inMainCheckout = () => currentCheckout() === canonicalCheckout(mainCheckout());

/** 当前提交和工作区是否有未提交的改动；不在 git 里返回 null */
export const commitStatus = (): { commit: string; dirty: boolean } | null => {
  try {
    const root = codeRoot();
    const commit = execFileSync('git', ['-C', root, 'rev-parse', 'HEAD'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    const changes = execFileSync('git', ['-C', root, 'status', '--porcelain', '--untracked-files=no'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    return { commit: commit, dirty: changes.trim() !== '' };
  } catch {
    return null;
  }
};

/** 相对代码根的正斜杠路径（指纹、manifest 里用，跨平台一致） */
export const relativeToCodeRoot = (p: string) => path.relative(codeRoot(), p).split(path.sep).join('/');
