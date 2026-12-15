// 注册工厂的 webpackContext 枚举全部段。只改未选入口的解析路径，保留键、尺寸、叠层、顺序和场钟。
// 同一次编译仍允许共用模块及资产正常解析，切换段时 webpack 重新解析依赖，不按选段另建持久缓存。
import path from 'node:path';
import webpack from 'webpack';
import { codeRoot } from '../环境/路径.ts';
import { bytesPath, type AssetLock } from '../资产/资产锁.ts';
import type { SegmentDef } from '../../engine/段/段定义.ts';

// 读组合只是核对尺寸和时长。只有选中的包会用到求解入口时，才需要在这一页提前执行画面模块，
// 让后面出帧的页面直接读求解缓存。按实际编译的文件判断，包含从持久缓存恢复的模块。
export const solverUsage = (entries: readonly string[]) => {
  let needed = entries.length > 0;
  const plugin = {
    apply(compiler: webpack.Compiler) {
      compiler.hooks.afterCompile.tap('SolverUsage', (compilation) => {
        needed = entries.some((file) => compilation.fileDependencies.has(file));
      });
    },
  };
  return { plugin, needed: () => needed };
};

type RegistryInfo = Pick<SegmentDef, 'width' | 'height' | 'sec' | 'scene' | 'sceneWindow' | 'overlay'>;
export const selectPictures = (skippedSegments: readonly { dir: string; segment: RegistryInfo }[]) => {
  // Node 已校验过所有段的定义。只给未选段的登记入口传注册工厂要的字段，不在每个浏览器页重算无关的动作与机位。
  const skipped = new Map(skippedSegments.map(({ dir, segment }) => [path.resolve(dir), encodeURIComponent(JSON.stringify(segment))]));
  const placeholder = path.join(codeRoot(), 'pipeline', '渲', '未选画面.cjs');
  const definition = path.join(codeRoot(), 'pipeline', '渲', '注册信息.cjs');
  return new webpack.NormalModuleReplacementPlugin(/^\.\/[^/]+\/(?:段\.ts|(?:画面|叠层[^/]*)\.tsx)$/, (data) => {
    // 只替换 webpackContext 收进来的直接子目录，不能误伤其他段显式引用的共用模块。
    if (!data.dependencies[0]?.type.endsWith('context element')) return;
    const info = skipped.get(path.dirname(path.resolve(data.context, data.request)));
    if (info) data.request = data.request.endsWith('/段.ts') ? definition + '?' + info : placeholder;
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
