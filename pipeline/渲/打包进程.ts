// 无头渲染专用。webpack 的编译图和解压缓冲远大于渲染指令，打完包即退出，避免排队和出帧期间继续占用。
// 父进程持有临时目录、负责取消和清理。按段选取的材质包存在 AsyncLocalStorage，须和作品名一起显式传入。
import '../环境/别名注册.ts';
import fs from 'node:fs';
import path from 'node:path';
import { codeRoot } from '../环境/路径.ts';
import { dataRoot } from '../环境/配置.ts';
import { setSpecifiedWork, workRoot } from '../环境/作品.ts';
import { readWorkAssetLock, withResourcePackSelection, type ResourcePackSelection } from '../资产/资产锁.ts';
import { bundle } from '@remotion/bundler';
import { webpackOverride } from '../资产/webpack.ts';
import { readSolveEntries } from '../指纹/求解指纹.ts';
import { applyShadingTrial } from './光影试看.ts';
import { applyTelescope } from './望远.ts';
import { cloneFile } from '../环境/去重.ts';
import { lazyPng, selectPictures, solverUsage } from './按需打包.ts';
import { stableCacheName } from './缓存名.ts';
import { fillMissingBytePlaceholders } from '../分发/缺字节.ts';
import { ensurePublicDir } from './public目录.ts';

export type BundleRequest = {
  work: string;
  packs: ResourcePackSelection;
  registry: Parameters<typeof selectPictures>[0];
  shading?: boolean;
  telescope?: boolean;
};

const compile = async (serveUrl: string, req: BundleRequest) => {
  const workDir = workRoot();
  const lock = readWorkAssetLock(workDir);
  const entryFile = path.join(workDir, 'index.ts');
  const rewrittenRoot = req.shading ? applyShadingTrial(webpackOverride(workDir)) : webpackOverride(workDir);
  const bundleFor = stableCacheName(fillMissingBytePlaceholders(req.telescope ? applyTelescope(rewrittenRoot, entryFile) : rewrittenRoot, workDir));
  const images = new Map<string, string>();
  const entries = Object.values(await readSolveEntries(workDir)).map((file) => path.resolve(workDir, file));
  const solver = solverUsage(entries);
  await bundle({
    outDir: serveUrl,
    entryPoint: entryFile,
    rootDir: codeRoot(),
    webpackOverride: async (config) => {
      const baseConfig = await bundleFor(config);
      const mediaRule = { test: /[\\/]@remotion[\\/]media[\\/]dist[\\/]esm[\\/]index\.mjs$/, loader: path.join(codeRoot(), 'pipeline', '渲', '音频缓存日志.cjs') };
      const plugins = [...(baseConfig.plugins ?? []), selectPictures(req.registry), lazyPng(images, lock, dataRoot()), solver.plugin];
      return { ...baseConfig, plugins, module: { ...baseConfig.module, rules: [...(baseConfig.module?.rules ?? []), mediaRule] } };
    },
    enableCaching: true,
    // staticFile 按路径寻址。等 HTML 写好才接数据根，避免扫描地形等软链并给每页嵌入一万条目录记录。
    publicDir: path.join(serveUrl, '空目录'),
  });
  ensurePublicDir(path.join(serveUrl, 'public'));
  for (const [sha, source] of images) cloneFile(source, path.join(serveUrl, sha + '.png'));
  return { needsPreload: solver.needed() };
};

if (import.meta.main) {
  const serveUrl = process.argv[2]!;
  const file = path.join(serveUrl, '.打包交接.json');
  const req = JSON.parse(fs.readFileSync(file, 'utf8')) as BundleRequest;
  setSpecifiedWork(req.work);
  const result = await withResourcePackSelection(req.packs, () => compile(serveUrl, req));
  fs.writeFileSync(file, JSON.stringify(result));
}
