// 体素区段网格本机磁盘缓存服务端（pipeline/渲/）：
// 会话期内在 127.0.0.1 临时端口提供二进制批量读写，命中时由 Node 并行 gunzip 后直接回传裸 TypedArray 字节（浏览器零解压直传 GPU）；
// 回写采用 gzip level 1 异步压缩落盘（~5～6× 压缩比，重镜头 1200 块仅占约 130～200 MB），写后自动维护硬上限 LRU 淘汰与旧版本目录清理。
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import zlib from 'node:zlib';
import { promisify } from 'node:util';
import { sectionMeshCacheEnv } from '../../engine/段/地形环境.ts';
import { codeRoot } from '../环境/路径.ts';
import { dataPath } from '../环境/配置.ts';
import { readWorkAssetLock, resolveAsset } from '../资产/资产锁.ts';
import { beforeClose } from './求解缓存收集.ts';
import type { HeadlessBrowser } from './渲染器.ts';

const gzipAsync = promisify(zlib.gzip);
const gunzipAsync = promisify(zlib.gunzip);

export const sectionMeshCacheDir = () => dataPath('cache', '区段网格');

/**
 * 区段网格磁盘缓存硬上限（默认 8 GB）：
 * 按设备调参参考：全仓 5 部作品所有 4K 体素段去重后约 3.5～4 万块、gzip-1 压缩后约 4.5～6.8 GB；
 * 默认 8 GB 可完整装下全片热缓存而不被 LRU 挤掉，同时挡住改体素核心代码后的多代膨胀；
 * 硬盘紧张（≤ 512 GB）可收到 2～4 GB，也可用环境变量 ANIM_MESH_CACHE_MAX_GB 覆盖，设为 0 关闭缓存。
 */
export const defaultSectionMeshCacheMaxBytes = 8 * 1e9;

const voxelVersionFiles = [
  'engine/voxel/网格.ts',
  'engine/voxel/真实方块表.ts',
  'engine/voxel/方块表编译.ts',
  'engine/voxel/导入地形.ts',
  'engine/voxel/航线区段包.ts',
  'engine/voxel/世界.tsx',
  'engine/voxel/导入区段.ts',
  'engine/voxel/区段数据.ts',
  'engine/voxel/区段包.ts',
  'engine/voxel/区段解码.ts',
  'engine/voxel/区段解码器.生成.ts',
  'engine/voxel/群系色.ts',
  'engine/voxel/方块发光.ts',
  'engine/voxel/方块随机.ts',
  'engine/voxel/面格式.ts',
  'engine/voxel/区段网格编解码.ts',
  'engine/voxel/真实方块图集.ts',
] as const;

/** 计算区段网格缓存版本（12 位 hex）：体素建网代码或作品方块表资产任一变化即自动换版本，杜绝命中旧网格 */
export const computeMeshCacheVersion = (workDir: string): string => {
  const h = crypto.createHash('sha256').update('msc2\0');
  const root = codeRoot();
  for (const rel of voxelVersionFiles) {
    const p = path.join(root, rel);
    h.update(rel).update('\0');
    if (fs.existsSync(p)) h.update(fs.readFileSync(p));
    h.update('\0');
  }
  try {
    const lock = readWorkAssetLock(workDir);
    const { entry } = resolveAsset('数据/场景/关键帧/方块表', lock);
    h.update(entry.sha256);
  } catch {
    // 没引方块表的作品或测试环境忽略
  }
  return h.digest('hex').slice(0, 12);
};

const safeVer = (ver: string) => /^[0-9a-f]{6,32}$/.test(ver);
const keyFilePath = (dir: string, ver: string, key: string) => {
  const hash = crypto.createHash('sha256').update(key).digest('hex').slice(0, 20);
  return path.join(dir, ver, hash.slice(0, 2), `${hash}.gz`);
};

/** 清理超限与过期的区段网格缓存：优先删旧版本目录，再按最近使用时间（mtime）淘汰到上限的 85% */
export const trimSectionMeshCache = (dir: string, maxBytes: number, keepVer?: string, now = Date.now()): { removed: number; freedBytes: number } => {
  if (!fs.existsSync(dir) || maxBytes <= 0) return { removed: 0, freedBytes: 0 };
  let removed = 0;
  let freedBytes = 0;
  const staleVerAgeMs = 24 * 3600 * 1000;
  const files: { path: string; size: number; mtimeMs: number; staleVer: boolean }[] = [];
  let totalBytes = 0;

  for (const verEntry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!verEntry.isDirectory() || verEntry.name.startsWith('.')) continue;
    const verDir = path.join(dir, verEntry.name);
    const staleVer = !!keepVer && verEntry.name !== keepVer;
    for (const shard of fs.readdirSync(verDir, { withFileTypes: true })) {
      if (!shard.isDirectory()) continue;
      const shardDir = path.join(verDir, shard.name);
      for (const f of fs.readdirSync(shardDir, { withFileTypes: true })) {
        if (!f.isFile()) continue;
        const p = path.join(shardDir, f.name);
        try {
          const st = fs.statSync(p);
          if (f.name.endsWith('.tmp') && now - st.mtimeMs > 60_000) {
            fs.rmSync(p, { force: true });
            continue;
          }
          if (!f.name.endsWith('.gz')) continue;
          totalBytes += st.size;
          files.push({ path: p, size: st.size, mtimeMs: st.mtimeMs, staleVer: staleVer && now - st.mtimeMs > staleVerAgeMs });
        } catch {
          // 并发被删忽略
        }
      }
    }
  }

  // 先清超过 1 天未动的旧版本文件，再按容量上限淘汰最久未用的文件
  const targetBytes = totalBytes > maxBytes ? Math.floor(maxBytes * 0.85) : maxBytes;
  files.sort((a, b) => (a.staleVer !== b.staleVer ? (a.staleVer ? -1 : 1) : a.mtimeMs - b.mtimeMs));
  for (const f of files) {
    if (!f.staleVer && totalBytes <= targetBytes) break;
    try {
      fs.rmSync(f.path, { force: true });
      totalBytes -= f.size;
      removed++;
      freedBytes += f.size;
    } catch {
      // 忽略
    }
  }
  // 顺手删掉已空的版本/分片目录
  for (const verEntry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!verEntry.isDirectory() || verEntry.name.startsWith('.')) continue;
    const verDir = path.join(dir, verEntry.name);
    for (const shard of fs.readdirSync(verDir, { withFileTypes: true })) {
      if (!shard.isDirectory()) continue;
      const shardDir = path.join(verDir, shard.name);
      try {
        if (fs.readdirSync(shardDir).length === 0) fs.rmdirSync(shardDir);
      } catch {
        // 忽略
      }
    }
    try {
      if (fs.readdirSync(verDir).length === 0) fs.rmdirSync(verDir);
    } catch {
      // 忽略
    }
  }
  return { removed, freedBytes };
};

const readBody = (req: http.IncomingMessage): Promise<Buffer> =>
  new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });

export type SectionMeshCacheServer = {
  url: string;
  ver: string;
  env: Record<string, string>;
  stats: { hits: number; misses: number; writes: number; writeBytes: number };
  attachBrowser: (browser: HeadlessBrowser) => void;
  flush: () => Promise<void>;
  close: () => Promise<void>;
};

const resolveMaxBytes = (override?: number): number => {
  if (override !== undefined) return override;
  const raw = process.env.ANIM_MESH_CACHE_MAX_GB;
  if (raw !== undefined) {
    const n = Number(raw);
    if (Number.isFinite(n) && n >= 0) return n * 1e9;
  }
  return defaultSectionMeshCacheMaxBytes;
};

/** 启动会话级本机区段网格二进制缓存 HTTP 端点 */
export const startSectionMeshCacheServer = async (workDir: string, o: { dir?: string; ver?: string; maxBytes?: number } = {}): Promise<SectionMeshCacheServer> => {
  const dir = o.dir ?? sectionMeshCacheDir();
  const ver = o.ver ?? computeMeshCacheVersion(workDir);
  const maxBytes = resolveMaxBytes(o.maxBytes);
  const stats = { hits: 0, misses: 0, writes: 0, writeBytes: 0 };
  const pendingWrites = new Set<Promise<void>>();
  const browserFlushes = new Set<Promise<void>>();
  const touchThresholdMs = 3600 * 1000;
  let writtenSinceTrim = 0;
  // 限制后台 gzip 压缩并发为 2：避免首次冷建大量区段时和浏览器网格工人抢 CPU，仍能在关页前迅速写完
  const maxGzipConcurrency = 2;
  let activeGzips = 0;
  const gzipQueue: (() => void)[] = [];
  const runGzipLimited = async (fn: () => Promise<void>) => {
    if (activeGzips >= maxGzipConcurrency) await new Promise<void>((r) => gzipQueue.push(r));
    activeGzips++;
    try {
      await fn();
    } finally {
      activeGzips--;
      const next = gzipQueue.shift();
      if (next) next();
    }
  };

  // 页面和缓存服务端口不同。随机路径只随本次渲染传给页面，避免任意网页向本机写缓存。
  const prefix = '/' + crypto.randomBytes(24).toString('hex');
  const server = http.createServer((req, res) => {
    if (!req.url?.startsWith(prefix + '/')) {
      res.writeHead(404);
      res.end();
      return;
    }
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }
    const parsed = new URL(req.url.slice(prefix.length), 'http://127.0.0.1');
    if (req.method === 'POST' && parsed.pathname === '/batch-get') {
      void (async () => {
        try {
          const body = JSON.parse((await readBody(req)).toString('utf8')) as { ver?: string; keys?: string[] };
          if (body.ver !== ver || !safeVer(ver) || !Array.isArray(body.keys) || body.keys.length > 128) {
            res.writeHead(400);
            res.end();
            return;
          }
          const now = Date.now();
          const entries = await Promise.all(
            body.keys.map(async (key, idx): Promise<{ idx: number; raw: Buffer } | null> => {
              if (typeof key !== 'string' || !key) return null;
              const fp = keyFilePath(dir, body.ver!, key);
              try {
                const st = await fs.promises.stat(fp);
                const compressed = await fs.promises.readFile(fp);
                const raw = await gunzipAsync(compressed);
                if (now - st.mtimeMs > touchThresholdMs) {
                  void fs.promises.utimes(fp, new Date(now), new Date(now)).catch(() => {});
                }
                return { idx, raw };
              } catch {
                return null;
              }
            }),
          );
          const parts: Buffer[] = [];
          for (const item of entries) {
            if (!item) {
              stats.misses++;
              continue;
            }
            stats.hits++;
            const header = Buffer.allocUnsafe(8);
            header.writeUInt32LE(item.idx, 0);
            header.writeUInt32LE(item.raw.byteLength, 4);
            parts.push(header, item.raw);
          }
          const payload = Buffer.concat(parts);
          res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Length': payload.byteLength });
          res.end(payload);
        } catch {
          res.writeHead(500);
          res.end();
        }
      })();
      return;
    }
    if (req.method === 'POST' && parsed.pathname === '/put') {
      const reqVer = parsed.searchParams.get('ver') ?? '';
      const key = parsed.searchParams.get('key') ?? '';
      if (reqVer !== ver || !safeVer(reqVer) || !key) {
        res.writeHead(400);
        res.end();
        return;
      }
      void (async () => {
        try {
          const raw = await readBody(req);
          // 立刻响应 204 不阻塞浏览器，压缩和落盘在后台完成
          res.writeHead(204);
          res.end();
          const fp = keyFilePath(dir, reqVer, key);
          const task = runGzipLimited(async () => {
            if (fs.existsSync(fp)) return;
            const compressed = await gzipAsync(raw, { level: 1 });
            await fs.promises.mkdir(path.dirname(fp), { recursive: true });
            const tmp = `${fp}.${process.pid}.${Math.random().toString(16).slice(2, 8)}.tmp`;
            await fs.promises.writeFile(tmp, compressed);
            await fs.promises.rename(tmp, fp);
            stats.writes++;
            stats.writeBytes += compressed.byteLength;
            writtenSinceTrim += compressed.byteLength;
          }).catch(() => {});
          pendingWrites.add(task);
          void task.finally(() => pendingWrites.delete(task));
        } catch {
          if (!res.headersSent) {
            res.writeHead(500);
            res.end();
          }
        }
      })();
      return;
    }
    if (parsed.pathname === '/atlas') {
      const reqVer = parsed.searchParams.get('ver') ?? '';
      const key = parsed.searchParams.get('key') ?? '';
      if (reqVer !== ver || !safeVer(reqVer) || !key) {
        res.writeHead(400);
        res.end();
        return;
      }
      const fp = keyFilePath(dir, reqVer, `atlas:${key}`);
      if (req.method === 'GET') {
        void (async () => {
          try {
            const compressed = await fs.promises.readFile(fp);
            const raw = await gunzipAsync(compressed);
            res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Length': raw.byteLength });
            res.end(raw);
          } catch {
            res.writeHead(204);
            res.end();
          }
        })();
        return;
      }
      if (req.method === 'POST') {
        void (async () => {
          try {
            const raw = await readBody(req);
            res.writeHead(204);
            res.end();
            const task = runGzipLimited(async () => {
              if (fs.existsSync(fp)) return;
              const compressed = await gzipAsync(raw, { level: 1 });
              await fs.promises.mkdir(path.dirname(fp), { recursive: true });
              const tmp = `${fp}.${process.pid}.${Math.random().toString(16).slice(2, 8)}.tmp`;
              await fs.promises.writeFile(tmp, compressed);
              await fs.promises.rename(tmp, fp);
              writtenSinceTrim += compressed.byteLength;
            }).catch(() => {});
            pendingWrites.add(task);
            void task.finally(() => pendingWrites.delete(task));
          } catch {
            if (!res.headersSent) {
              res.writeHead(500);
              res.end();
            }
          }
        })();
        return;
      }
    }
    res.writeHead(404);
    res.end();
  });

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve());
  });
  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;
  const url = `http://127.0.0.1:${port}${prefix}`;
  const env = { [sectionMeshCacheEnv]: JSON.stringify({ url, ver }) };

  const attachBrowser = (browser: HeadlessBrowser) => {
    beforeClose(browser, browserFlushes, async (evaluate) => {
      // beforeClose 的 Runtime.evaluate 不开 awaitPromise：短轮询浏览器端待发队列直至清空（封顶 5 秒，容下冷帧整批区段与拼缝）
      const deadline = Date.now() + 5000;
      while (Date.now() < deadline) {
        const idle = await evaluate('typeof globalThis.__sectionMeshPutsIdle === "function" ? (globalThis.__sectionMeshPutsIdle() ? "1" : "0") : "1"');
        if (idle === '1') break;
        await new Promise((r) => setTimeout(r, 25));
      }
    });
  };

  const flush = async () => {
    await Promise.all([...browserFlushes]);
    while (pendingWrites.size) await Promise.all([...pendingWrites]);
    if (writtenSinceTrim > 0 && maxBytes > 0) {
      writtenSinceTrim = 0;
      trimSectionMeshCache(dir, maxBytes, ver);
    }
  };

  const close = async () => {
    try {
      await flush();
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  };

  return { url, ver, env, stats, attachBrowser, flush, close };
};
