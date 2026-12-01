// 照 12-01 的情形：IPv6 上有别的程序占着同一个端口（讯飞听见占着 *:3000），渲染服务照样拿得到自己的页面。用 Remotion 真的起服务。
import fs from 'node:fs';
import http from 'node:http';
import { createRequire } from 'node:module';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { pinServeHost } from './页面地址.ts';

const require = createRequire(import.meta.url);
// 走渲染函数用的同一条路：makeOrReuseServer 调用时才从导出上取 prepareServer
const { makeOrReuseServer } = require(path.join(path.dirname(require.resolve('@remotion/renderer')), 'prepare-server.js')) as {
  makeOrReuseServer: (server: undefined, config: Record<string, unknown>, o: { onDownload: null }) => Promise<{ server: { serveUrl: string }; cleanupServer: (force: boolean) => Promise<unknown> }>;
};

const freePort = () =>
  new Promise<number>((resolve) => {
    const probe = net.createServer().listen({ host: '127.0.0.1', port: 0 }, () => {
      const { port } = probe.address() as net.AddressInfo;
      probe.close(() => resolve(port));
    });
  });

describe('渲染页面地址', () => {
  it('IPv6 上同一个端口被别的程序占着，页面照样从 Remotion 自己的服务取', async () => {
    pinServeHost();
    const bundle = fs.mkdtempSync(path.join(os.tmpdir(), '页面地址-'));
    fs.writeFileSync(path.join(bundle, 'index.html'), '<html>本包</html>');
    fs.writeFileSync(path.join(bundle, 'bundle.js'), ''); // Remotion 起服务时读它找源码映射
    const port = await freePort();
    const intruder = http.createServer((_req, res) => res.end('<pre>Cannot GET /index.html</pre>'));
    await new Promise<void>((resolve) => intruder.listen({ host: '::1', port }, resolve));
    try {
      const { server, cleanupServer } = await makeOrReuseServer(undefined, {
        webpackConfigOrServeUrl: bundle, port, remotionRoot: bundle, offthreadVideoThreads: 1, logLevel: 'error', indent: false,
        offthreadVideoCacheSizeInBytes: null, binariesDirectory: null, forceIPv4: false, sampleRate: 48000,
      }, { onDownload: null });
      try {
        expect(await (await fetch(`${server.serveUrl}/index.html`)).text()).toBe('<html>本包</html>');
        expect(server.serveUrl).toBe(`http://127.0.0.1:${port}`);
      } finally {
        await cleanupServer(true);
      }
    } finally {
      intruder.close();
      fs.rmSync(bundle, { recursive: true, force: true });
    }
  });
});
