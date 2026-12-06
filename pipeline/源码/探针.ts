// anim probe <脚本.ts> [参数…]：在本进程跑一段探针 TS（列一场的全部音效、查碎块陷没陷地、算某一下的时刻这类一次性的查数），代替各自写死检出路径的加载脚本。
// 别名（@engine/、@库/）用 anim 入口已注册的 环境/别名钩子.ts，asset: 用 资产/node资产钩子.ts（只认 JSON 资产，表按当前作品的资产锁算）。
// Node 直接跑 TS（去类型）：脚本和它引的模块不能是 .tsx、不能用 enum 这类要转译的写法；要画面代码的走 源码/打包加载.ts 的 importBundled。
// 脚本里用 process.env.ANIM_CODE_ROOT、ANIM_WORK_ROOT 找本检出、当前作品的文件，换 worktree 不用改脚本；process.argv[2] 起是给脚本的参数。
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { UsageError } from '../cli/参数.ts';
import { workRoot } from '../环境/作品.ts';
import { codeRoot } from '../环境/路径.ts';
import { assetJsonTable, registerAssetHook } from '../资产/node资产.ts';
import { readAssetLock, readWorkAssetLock } from '../资产/资产锁.ts';

export const probeUsage = 'probe <脚本.ts> [给脚本的参数…]';

/** 当前作品的根；定不出作品（几部作品又没指定）时 null，只用共用资产锁 */
const tryWorkRoot = (): string | null => {
  try {
    return workRoot();
  } catch {
    return null;
  }
};

/** 跑探针：退出码是脚本设的 process.exitCode（没设是 0），脚本抛错照常往上抛 */
export const runProbe = async (args: readonly string[]): Promise<number> => {
  const [scriptArg, ...rest] = args;
  if (!scriptArg) throw new UsageError(`要 anim ${probeUsage}`);
  const script = path.resolve(scriptArg);
  if (!fs.existsSync(script) || !fs.statSync(script).isFile()) throw new UsageError(`没有 ${script} 这个脚本`);
  if (!/\.(ts|mts|js|mjs)$/.test(script)) throw new UsageError(`探针要是 .ts、.mts、.js 或 .mjs（Node 直接跑，不认 .tsx）：${script}`);
  const root = tryWorkRoot();
  registerAssetHook(() => assetJsonTable(undefined, root ? readWorkAssetLock(root) : readAssetLock()));
  process.env.ANIM_CODE_ROOT = codeRoot();
  if (root) process.env.ANIM_WORK_ROOT = root;
  else console.error('（定不出当前作品：ANIM_WORK_ROOT 没设，asset: 只认共用资产；要作品的加 --work <名>）');
  process.argv = [process.argv[0]!, script, ...rest];
  process.exitCode = undefined;
  await import(pathToFileURL(script).href);
  return typeof process.exitCode === 'number' ? process.exitCode : 0;
};
