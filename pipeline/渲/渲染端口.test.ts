import net from 'node:net';
import { describe, expect, it } from 'vitest';
import { pickRenderPort, withRenderPort } from './渲染端口.ts';

const listen = (host: string) =>
  new Promise<net.Server>((resolve, reject) => {
    const server = net.createServer();
    server.once('error', reject);
    server.listen({ host, port: 0 }, () => resolve(server));
  });
const portOf = (server: net.Server) => (server.address() as net.AddressInfo).port;

describe('渲染端口', () => {
  it('IPv6 上有程序应答的端口不用（12-01 讯飞听见占着 *:3000，浏览器连 localhost 连进了它）', async () => {
    const v6 = await listen('::1');
    const port = portOf(v6);
    try {
      expect(await pickRenderPort({ from: port, to: port + 3 })).not.toBe(port);
    } finally {
      v6.close();
    }
  });

  it('Remotion 报端口被抢了就换一个', async () => {
    const probe = await listen('127.0.0.1');
    const from = portOf(probe);
    probe.close();
    const seen: number[] = [];
    const got = await withRenderPort(async (port) => {
      seen.push(port);
      if (seen.length === 1) throw new Error(`You specified port ${port} to be used for the HTTP server, but it is not available. Choose a different port or remove the setting to let Remotion automatically select a free port.`);
      return port;
    }, { from, to: from + 3 });
    expect(seen).toHaveLength(2);
    expect(seen[1]).not.toBe(seen[0]);
    expect(got).toBe(seen[1]);
  });
});
