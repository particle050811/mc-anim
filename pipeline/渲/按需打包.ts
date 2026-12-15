// 画面入口由注册工厂的 lazy webpackContext 枚举。只改未选入口的解析路径，保留键、段定义、顺序和场钟。
// 同一次编译仍允许共用模块及资产正常解析，切换段时 webpack 重新解析依赖，不按选段另建持久缓存。
import path from 'node:path';
import webpack from 'webpack';
import { codeRoot } from '../环境/路径.ts';
import { bytesPath, type AssetLock } from '../资产/资产锁.ts';

export const selectPictures = (skippedDirs: readonly string[]) => {
  const skipped = new Set(skippedDirs.map((dir) => path.resolve(dir)));
  const placeholder = path.join(codeRoot(), 'pipeline', '渲', '未选画面.cjs');
  return new webpack.NormalModuleReplacementPlugin(/^\.\/[^/]+\/(?:画面|叠层[^/]*)\.tsx$/, (data) => {
    // 只替换 webpackContext 收进来的直接子目录，不能误伤其他段显式引用的共用模块。
    if (!data.dependencies[0]?.type.endsWith('context element')) return;
    if (skipped.has(path.dirname(path.resolve(data.context, data.request)))) data.request = placeholder;
  });
};

// 大贴图可能只在共用文件的一个分支取用。传同源单文件，不让未用的图进入 webpack 的模块、脚本与持久缓存。
export const lazyPng = (files: Map<string, string>, lock: AssetLock, root: string) => {
  // 锁里已有大小，只给实际引用的大图建链接。私有目录不走这条路径。
  const large = new Map(Object.values(lock)
    .filter((entry) => entry.lib === 'store' && entry.suffix === '.png' && entry.size >= 1024 * 1024)
    .map((entry) => [bytesPath(entry, root), entry.sha256]));
  return new webpack.NormalModuleReplacementPlugin(/\?anim资产=\.png$/, (data) => {
    const file = data.request.split('?')[0]!;
    const sha = large.get(file);
    if (!sha) return;
    files.set(sha, file);
    data.request = path.join(codeRoot(), 'pipeline', '渲', '大贴图.cjs') + '?' + sha;
  });
};
