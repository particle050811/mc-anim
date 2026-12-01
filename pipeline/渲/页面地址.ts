// Remotion 4.0.537 渲染时把包放在只绑 127.0.0.1 的本地服务上（serve-static.js），给浏览器的页面地址却是 http://localhost:端口（prepare-server.js）。
// localhost 先解析到 IPv6 的 ::1，别的程序在 IPv6 上占着同一个端口时，浏览器就连进了它（12-01 讯飞听见占着 *:3000，出片报 Cannot GET /index.html）。
// 页面地址换成它实际绑的 127.0.0.1，渲染就和别的程序占哪个端口无关；端口照旧由 Remotion 自己挑。
// Remotion 留 localhost 是为了和离线视频代理（offthread-video-source.js 写死 localhost）同源，本项目不用离线视频。
// 不写 node_modules。版本锁定，依赖布局变了这里直接报错，不能静默漏修。
import { createRequire } from 'node:module';
import path from 'node:path';

type PreparedServer = { serveUrl: string };
const serveHostPinned = Symbol('页面地址已固定');

/** 只供渲染器.ts 绑定 CJS 入口：makeOrReuseServer 每次从导出上取 prepareServer */
export const pinServeHost = () => {
  const require = createRequire(import.meta.url);
  const modulePath = path.join(path.dirname(require.resolve('@remotion/renderer')), 'prepare-server.js');
  const serverModule = require(modulePath) as { prepareServer?: ((...a: unknown[]) => Promise<PreparedServer>) & { [serveHostPinned]?: true } };
  const prepare = serverModule.prepareServer;
  if (typeof prepare !== 'function') throw new Error(`${modulePath} 没有 prepareServer：Remotion 布局变了，要重新核对页面地址`);
  if (prepare[serveHostPinned]) return;
  const patched = (async (...params: unknown[]) => {
    const server = await prepare(...params);
    server.serveUrl = server.serveUrl.replace(/^http:\/\/localhost:/, 'http://127.0.0.1:');
    return server;
  }) as NonNullable<typeof serverModule.prepareServer>;
  patched[serveHostPinned] = true;
  serverModule.prepareServer = patched;
};
