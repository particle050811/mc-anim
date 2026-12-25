import os from 'node:os';
import path from 'node:path';
import { defineConfig } from 'vitest/config';
import { aliasDir } from './pipeline/环境/别名.ts';
import { vitestAssetPlugin } from './pipeline/资产/vitest插件.ts';

// 直接敲 vitest 不经过 anim 入口，在这里同样降到 nice 10，工作进程跟着继承，不和前台抢（用户 12-24 定；anim 那处在 pipeline/cli/main.ts）
try {
  os.setPriority(Math.max(os.getPriority(), 10));
} catch {
  // 没权限改就照常跑
}

export default defineConfig({
  // asset:<id> 按资产锁换成和 webpack 打包后同形状的模块（见 pipeline/资产/vitest插件.ts）
  plugins: [vitestAssetPlugin()],
  // @engine/、@库/（表在 pipeline/环境/别名.ts）
  resolve: { alias: aliasDir(import.meta.dirname ?? path.resolve('.')) },
  test: {
    include: ['pipeline/**/*.test.ts', 'engine/**/*.test.ts', '库/**/*.test.ts', '作品/**/*.test.ts'],
    environment: 'node',
    // Vitest 5 持久化模块转译缓存（落在 node_modules/.vitest-cache，装依赖时自动失效），显著缩短 anim check 重复跑单测的冷转译时间
    fsModuleCache: true,
    // 锁的测试起子进程互抢，放宽超时
    testTimeout: 30_000,
  },
});
