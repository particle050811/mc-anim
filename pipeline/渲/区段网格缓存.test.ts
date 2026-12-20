import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { startSectionMeshCacheServer, trimSectionMeshCache } from './区段网格缓存.ts';

const tempDirs: string[] = [];
const makeTempDir = () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'mc-anim-mesh-cache-'));
  tempDirs.push(d);
  return d;
};

afterEach(() => {
  while (tempDirs.length) fs.rmSync(tempDirs.pop()!, { recursive: true, force: true });
});

describe('体素区段网格本机磁盘缓存服务端', () => {
  it('批量查未命中返回空；写入后 gzip 压缩落盘，再批量查原样命中裸字节', async () => {
    const dir = makeTempDir();
    const server = await startSectionMeshCacheServer(dir, { dir, ver: 'a1b2c3d4e5f6', maxBytes: 10 * 1024 * 1024 });
    try {
      const denied = await fetch(new URL('/put?ver=' + server.ver + '&key=sec_a', server.url), { method: 'POST', body: 'outside' });
      expect(denied.status).toBe(404);
      const otherVersion = await fetch(server.url + '/put?ver=000000000001&key=sec_a', { method: 'POST', body: 'outside' });
      expect(otherVersion.status).toBe(400);
      const missRes = await fetch(`${server.url}/batch-get`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ver: server.ver, keys: ['sec_a', 'sec_b'] }),
      });
      expect(missRes.status).toBe(200);
      expect((await missRes.arrayBuffer()).byteLength).toBe(0);

      // 构造重复模式数据验证 gzip 压缩落盘明显小于原始大小
      const rawA = Buffer.alloc(16384, 0x2a);
      const putRes = await fetch(`${server.url}/put?ver=${server.ver}&key=sec_a`, { method: 'POST', body: rawA });
      expect(putRes.status).toBe(204);
      await server.flush();
      expect(server.stats.writes).toBe(1);
      expect(server.stats.writeBytes).toBeLessThan(rawA.byteLength / 4);

      const hitRes = await fetch(`${server.url}/batch-get`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ver: server.ver, keys: ['sec_missing', 'sec_a'] }),
      });
      expect(hitRes.status).toBe(200);
      const buf = Buffer.from(await hitRes.arrayBuffer());
      expect(buf.readUInt32LE(0)).toBe(1);
      expect(buf.readUInt32LE(4)).toBe(rawA.byteLength);
      expect(buf.subarray(8)).toEqual(rawA);

      // 图集二进制缓存 GET / POST 往返
      const atlasMiss = await fetch(`${server.url}/atlas?ver=${server.ver}&key=atlas_test`);
      expect(atlasMiss.status).toBe(204);
      const atlasPayload = Buffer.alloc(8192, 0x5c);
      const atlasPut = await fetch(`${server.url}/atlas?ver=${server.ver}&key=atlas_test`, {
        method: 'POST',
        body: atlasPayload,
      });
      expect(atlasPut.status).toBe(204);
      await server.flush();
      const atlasHit = await fetch(`${server.url}/atlas?ver=${server.ver}&key=atlas_test`);
      expect(atlasHit.status).toBe(200);
      expect(Buffer.from(await atlasHit.arrayBuffer())).toEqual(atlasPayload);
    } finally {
      await server.close();
    }
  });

  it('trimSectionMeshCache 优先清理陈旧版本并按 LRU 压到上限 85% 以内', () => {
    const dir = makeTempDir();
    const now = Date.now();
    const mk = (ver: string, shard: string, name: string, bytes: number, ageMs: number) => {
      const p = path.join(dir, ver, shard, name);
      fs.mkdirSync(path.dirname(p), { recursive: true });
      fs.writeFileSync(p, Buffer.alloc(bytes, 1));
      const t = new Date(now - ageMs);
      fs.utimesSync(p, t, t);
      return p;
    };
    const oldVerFile = mk('000000000001', 'aa', 'old.gz', 1000, 48 * 3600 * 1000);
    const oldestCur = mk('a1b2c3d4e5f6', '01', 'a.gz', 600, 10_000);
    const midCur = mk('a1b2c3d4e5f6', '02', 'b.gz', 600, 5_000);
    const newestCur = mk('a1b2c3d4e5f6', '03', 'c.gz', 600, 1_000);

    const res = trimSectionMeshCache(dir, 1400, 'a1b2c3d4e5f6', now);
    expect(res.removed).toBe(3);
    expect(fs.existsSync(oldVerFile)).toBe(false);
    expect(fs.existsSync(oldestCur)).toBe(false);
    expect(fs.existsSync(midCur)).toBe(false);
    expect(fs.existsSync(newestCur)).toBe(true);
  });
});
