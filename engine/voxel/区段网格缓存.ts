// 体素区段网格本机磁盘缓存（浏览器客户端）：
// 通过环境变量 REMOTION_ANIM_MESH_CACHE 拿到本机缓存服务端地址，批量拉取已建好的二进制区段网格，未命中的在后台算完后异步回写。
// 服务端不可用、未配置或请求失败时静默降级为纯本地建网，绝不阻塞或打断渲染。
import { sectionMeshCacheEnv, type MeshCacheEnv } from '../段/地形环境.ts';
import { decodeCachedSection, encodeCachedSection, type CachedSectionPayload } from './区段网格编解码.ts';

const readEnv = (): MeshCacheEnv | null => {
  try {
    const raw = typeof process !== 'undefined' ? process.env?.[sectionMeshCacheEnv] : undefined;
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<MeshCacheEnv>;
    return typeof parsed.url === 'string' && typeof parsed.ver === 'string' && parsed.url ? { url: parsed.url, ver: parsed.ver } : null;
  } catch {
    return null;
  }
};

let cachedConfig: MeshCacheEnv | null | undefined;
let disabledByError = false;
const getConfig = (): MeshCacheEnv | null => {
  if (disabledByError || typeof fetch !== 'function') return null;
  if (cachedConfig === undefined) cachedConfig = readEnv();
  return cachedConfig;
};

export const sectionMeshCacheEnabled = (): boolean => getConfig() !== null;

const batchSize = 128;
const maxParallelBatches = 4;

/** 批量查询本机磁盘缓存：一次 HTTP 请求拉回最多 128 块已建好区段/拼缝的裸二进制并切片解码（返回 键 → Payload） */
export const fetchCachedSections = async (keys: readonly string[]): Promise<Map<string, CachedSectionPayload>> => {
  const out = new Map<string, CachedSectionPayload>();
  const cfg = getConfig();
  if (!cfg || !keys.length) return out;
  const chunks: string[][] = [];
  for (let i = 0; i < keys.length; i += batchSize) chunks.push(keys.slice(i, i + batchSize));
  let cursor = 0;
  const runWorker = async () => {
    while (cursor < chunks.length) {
      const batch = chunks[cursor++]!;
      try {
        const res = await fetch(`${cfg.url}/batch-get`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ver: cfg.ver, keys: batch }),
        });
        if (!res.ok) continue;
        const buf = await res.arrayBuffer();
        const dv = new DataView(buf);
        let off = 0;
        while (off + 8 <= buf.byteLength) {
          const idx = dv.getUint32(off, true);
          const len = dv.getUint32(off + 4, true);
          off += 8;
          if (off + len > buf.byteLength) break;
          // 切出每块独立的小 ArrayBuffer，让整个批缓冲尽快回收，不钉住无用内存
          const itemBuf = buf.slice(off, off + len);
          off += len;
          const key = batch[idx];
          if (!key) continue;
          const decoded = decodeCachedSection(itemBuf);
          if (decoded) out.set(key, decoded);
        }
      } catch {
        disabledByError = true;
        return;
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(maxParallelBatches, chunks.length) }, runWorker));
  return out;
};

// 控制浏览器端回写并发，避免首帧大量并发编码占满临时内存；队列容下整帧所有区段与拼缝并在页关前冲刷落盘
const maxInFlightPuts = 8;
const maxPendingPuts = 6144;
let activePuts = 0;
const pendingPuts: { key: string; payload: CachedSectionPayload }[] = [];
let idleResolvers: (() => void)[] = [];

const notifyIfIdle = () => {
  if (activePuts > 0 || pendingPuts.length > 0) return;
  const list = idleResolvers;
  idleResolvers = [];
  for (const r of list) r();
};

const pumpPuts = () => {
  const cfg = getConfig();
  if (!cfg) {
    pendingPuts.length = 0;
    notifyIfIdle();
    return;
  }
  while (activePuts < maxInFlightPuts && pendingPuts.length) {
    const item = pendingPuts.shift()!;
    activePuts++;
    let body: ArrayBuffer;
    try {
      body = encodeCachedSection(item.payload);
    } catch {
      activePuts--;
      notifyIfIdle();
      continue;
    }
    void fetch(`${cfg.url}/put?ver=${encodeURIComponent(cfg.ver)}&key=${encodeURIComponent(item.key)}`, {
      method: 'POST',
      body,
    })
      .catch(() => {
        disabledByError = true;
      })
      .finally(() => {
        activePuts--;
        pumpPuts();
        notifyIfIdle();
      });
  }
  notifyIfIdle();
};

/** 异步回写新算好的区段网格到本机磁盘缓存（不阻塞当前帧渲染） */
export const saveCachedSection = (key: string, payload: CachedSectionPayload): void => {
  if (!getConfig()) return;
  if (pendingPuts.length >= maxPendingPuts) return;
  pendingPuts.push({ key, payload });
  pumpPuts();
};

/** 等待本页所有已排队的区段网格回写请求发完（供 pipeline 关页前冲刷，防止冷建最后几块未及落盘） */
export const waitSectionMeshPuts = (): Promise<void> => {
  if (activePuts === 0 && pendingPuts.length === 0) return Promise.resolve();
  return new Promise((resolve) => idleResolvers.push(resolve));
};

/** 同步从本机缓存服务拉取二进制资源（仅浏览器主线程可用，供同步初始化路径使用；未配置或未命中返回 null） */
export const fetchCachedBinarySync = (urlPath: string): ArrayBuffer | null => {
  const cfg = getConfig();
  if (!cfg || typeof XMLHttpRequest === 'undefined') return null;
  try {
    const xhr = new XMLHttpRequest();
    xhr.open('GET', `${cfg.url}${urlPath}${urlPath.includes('?') ? '&' : '?'}ver=${encodeURIComponent(cfg.ver)}`, false);
    xhr.overrideMimeType('text/plain; charset=x-user-defined');
    xhr.send();
    if (xhr.status !== 200) return null;
    const text = xhr.responseText;
    const bytes = new Uint8Array(text.length);
    for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i) & 0xff;
    return bytes.buffer;
  } catch {
    return null;
  }
};

/** 从本机缓存服务拉取已预计算的方块图集 mip 二进制（未配置或未命中返回 null） */
export const fetchCachedAtlas = async (key: string): Promise<ArrayBuffer | null> => {
  const cfg = getConfig();
  if (!cfg || !key) return null;
  try {
    const res = await fetch(`${cfg.url}/atlas?ver=${encodeURIComponent(cfg.ver)}&key=${encodeURIComponent(key)}`);
    if (res.status !== 200) return null;
    return await res.arrayBuffer();
  } catch {
    return null;
  }
};

/** 异步回写方块图集 mip 二进制到本机缓存服务 */
export const saveCachedAtlas = (key: string, body: ArrayBuffer): void => {
  const cfg = getConfig();
  if (!cfg || !key) return;
  activePuts++;
  void fetch(`${cfg.url}/atlas?ver=${encodeURIComponent(cfg.ver)}&key=${encodeURIComponent(key)}`, { method: 'POST', body })
    .catch(() => undefined)
    .finally(() => {
      activePuts--;
      notifyIfIdle();
    });
};

if (typeof globalThis !== 'undefined') {
  const g = globalThis as { __waitSectionMeshPuts?: () => Promise<void>; __sectionMeshPutsIdle?: () => boolean };
  g.__waitSectionMeshPuts = waitSectionMeshPuts;
  g.__sectionMeshPutsIdle = () => activePuts === 0 && pendingPuts.length === 0;
}
