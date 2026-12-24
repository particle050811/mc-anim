// 渲染入口和两处补丁必须绑定：Remotion 的 ESM 包内置另一份混音器、另一份起服务，替换 CJS 导出对它无效。
// 只从这里取渲染函数；CJS download-map 在调用时读 makeInlineAudioMixing、makeOrReuseServer 在调用时读 prepareServer，才会用上补丁。
// 测试要 mock 本文件；mock '@remotion/renderer' 拦不到 createRequire 加载的 CJS 渲染器。
import { createRequire } from 'node:module';
import { pinMixOrder } from './混音顺序.ts';
import { pinServeHost } from './页面地址.ts';
import { pinPagePool } from './页池.ts';

const remotionRenderer = createRequire(import.meta.url)('@remotion/renderer') as typeof import('@remotion/renderer');
pinMixOrder();
pinServeHost();
pinPagePool();

export const { ensureBrowser, getCompositions, openBrowser, renderFrames, renderMedia, renderStill, RenderInternals } = remotionRenderer;
export type { HeadlessBrowser, LogLevel } from '@remotion/renderer';

