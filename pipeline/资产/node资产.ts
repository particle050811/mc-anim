// 在 Node 里（不经 Remotion 打包）执行带 `asset:<id>` import 的 engine 模块：只认 JSON 资产，按资产锁换成数据根 store/ 里的字节（钩子在 node资产钩子.ts）。
// anim world 用它直接跑 engine/voxel 的区段包格式和方块表（格式只有一份定义，不另抄一份）；anim probe 用它跑探针脚本（源码/探针.ts）。
// vitest 不走这个钩子，用自己的插件（vitest插件.ts）：JSON 同样读真字节，贴图、音频那边给占位字符串（只为单测能导入模块，用户 11-17 定）。
// 这里不给占位：Node 工具是真去用这些值算东西、写文件的，别的后缀（贴图、音频）在 Node 里没有意义，碰到就报错，免得拿占位算出悄悄错的结果。
import fs from 'node:fs';
import { register } from 'node:module';
import { readAssetLock, bytesPath, type AssetLock } from './资产锁.ts';

/** asset id → 字节的绝对路径（只收 .json、字节在数据根的）；lock 不给是共用锁，要作品自己的资产给 readWorkAssetLock(作品根) */
export const assetJsonTable = (dataRoot?: string, lock: AssetLock = readAssetLock()): Record<string, string> => {
  const assetJsonMap: Record<string, string> = {};
  for (const [id, l] of Object.entries(lock)) {
    if (l.suffix !== '.json') continue;
    const f = bytesPath(l, dataRoot);
    if (fs.existsSync(f)) assetJsonMap[id] = f;
  }
  return assetJsonMap;
};

const ASSET_HOOK_MARK = Symbol.for('mc-anim.node资产钩子');
/** 在本进程注册 node资产钩子.ts（只注册一次，表按头一次给的算）；之后动态 import 的模块才认得 asset: */
export const registerAssetHook = (table: () => Record<string, string> = () => assetJsonTable()) => {
  const g = globalThis as { [ASSET_HOOK_MARK]?: true };
  if (g[ASSET_HOOK_MARK]) return;
  g[ASSET_HOOK_MARK] = true;
  register('./node资产钩子.ts', { parentURL: import.meta.url, data: { 表: table() } });
};
