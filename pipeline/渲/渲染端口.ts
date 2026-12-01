// 渲染用的本地端口。Remotion 渲染时只在 127.0.0.1 上试端口、也只绑 127.0.0.1，却让浏览器打开 http://localhost:端口；
// Chrome 先连 ::1，IPv6 上有别的程序占着同一个端口就连进了它（12-01 讯飞听见占着 *:3000，出片报 Cannot GET /index.html）。
// 这里挑 ::1、127.0.0.1 上都没人应答的端口显式传给 Remotion。给了端口 Remotion 就不自己换了，
// 几个进程同时挑中同一个时它报端口不可用，换下一个重来（不给端口时它自己会换，这里补回来）。
import net from 'node:net';

const answers = (host: string, port: number) =>
  new Promise<boolean>((resolve) => {
    const socket = net.connect({ host, port });
    socket.once('connect', () => {
      socket.destroy();
      resolve(true);
    });
    // 连不上（拒绝，或本机没有 IPv6）都算没人占
    socket.once('error', () => resolve(false));
  });

/** 和 Remotion 不给端口时同一个范围 */
export const pickRenderPort = async ({ from = 3000, to = 3100, skip = new Set<number>() }: { from?: number; to?: number; skip?: ReadonlySet<number> } = {}): Promise<number> => {
  for (let port = from; port <= to; port++) {
    if (skip.has(port)) continue;
    if ((await answers('::1', port)) || (await answers('127.0.0.1', port))) continue;
    return port;
  }
  throw new Error(`渲染找不到空端口：${from}～${to} 在 ::1 或 127.0.0.1 上都有程序应答`);
};

const portTaken = (e: unknown) => e instanceof Error && e.message.includes('to be used for the HTTP server, but it is not available');

/** 挑好端口调 call；Remotion 报这个端口被抢了就换一个，最多试 3 个 */
export const withRenderPort = async <T>(call: (port: number) => Promise<T>, range: { from?: number; to?: number } = {}): Promise<T> => {
  const tried = new Set<number>();
  for (;;) {
    const port = await pickRenderPort({ ...range, skip: tried });
    try {
      return await call(port);
    } catch (e) {
      tried.add(port);
      if (!portTaken(e) || tried.size >= 3) throw e;
    }
  }
};
