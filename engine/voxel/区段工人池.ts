// 区段工人池：几个 Web Worker 取、解区段包的区段（区段工人.ts）。导入地形.ts 把一帧要的区段按块文件里的偏移排好、挨着的并成一次活交过来；
// 活里的区段按给的先后回来，主线程照旧按体素世界要的先后建网格，画面不变。
// 来源（挖法、平整不同的同一个包）先 `登记来源` 广播给每个工人，之后的活带上它的号，工人顺手把区段换成体素块。
import type { SectionId } from './区段.ts';
import type { SectionData } from './区段数据.ts';
import type { CutBox, FlattenArea, SectionPackInfo } from './导入区段核心.ts';
import { defaultBlockTable } from './真实方块表.ts';
import { packSectionBlockTable, serializePackTables, type SectionBlockTableSnapshot, type SerializedPackTable } from './方块表快照.ts';
import type { VoxelGrid } from './生成.ts';

export type WorkerMessage =
  | { type: '表'; snap: SectionBlockTableSnapshot }
  | { type: '模型'; url: string; bytes: Uint8Array }
  | { type: '来源'; ctx: number; info: SectionPackInfo; tables: SerializedPackTable; cutBoxes: CutBox[]; flattenAreas: FlattenArea[] }
  | { type: '取'; id: number; url: string; start: number; len: number; parts: SectionTask[] };
/** 块文件里的一段：off 相对这次活的 start，id 是它在索引里的位置定的（文件里不存） */
export type SectionTask = { off: number; len: number; ctx?: number; id: SectionId };
export type SectionResult = { data: SectionData; voxels: VoxelGrid | null };
export type WorkerReply = { id: number; out: SectionResult[]; transfers: ArrayBuffer[] };

// 工人数：解码与网格池流式并行；3 个足以喂饱 5～8 个网格工人，一般无需超过 3～4（每个工人约占 150～200 MB 隔离堆）。
// 低内存设备（≤ 16 GB）可降到 2 以进一步压低峰值内存。
const workerCount = Math.max(1, Math.min(3, (navigator.hardwareConcurrency || 4) - 2));
// 每个区段工人最多同时排几批 Range 活（背压上限）：既掩盖本地 HTTP I/O 等待、保持工人满载，又防止首帧/大硬切把上千块原始体素块一次性解码堆进主线程 ready 缓存。
// 按设备调参参考：默认 2（16～24 GB 均衡）；32 GB+ 且配 7～8 网格工人时可调至 3；≤ 16 GB 极度吃紧时可降到 1（首帧会略慢）。
const maxInFlightPerWorker = 2;

type PendingJob = { worker: Worker; resolve: (out: SectionResult[]) => void; reject: (err: unknown) => void };
type QueuedFetch = { url: string; start: number; len: number; parts: SectionTask[]; resolve: (out: SectionResult[]) => void; reject: (err: unknown) => void };
let workers: Worker[] | null = null;
const pendingJobs = new Map<number, PendingJob>();
const busyCount = new Map<Worker, number>();
const fetchQueue: QueuedFetch[] = [];
let nextId = 0;
let nextCtx = 0;

const dispatchQueued = () => {
  if (!workers || !fetchQueue.length) return;
  while (fetchQueue.length) {
    let best: Worker | null = null;
    let minBusy = maxInFlightPerWorker;
    for (const w of workers) {
      const b = busyCount.get(w) ?? 0;
      if (b < minBusy) {
        minBusy = b;
        best = w;
      }
    }
    if (!best) return;
    const next = fetchQueue.shift()!;
    const id = nextId++;
    busyCount.set(best, minBusy + 1);
    pendingJobs.set(id, { worker: best, resolve: next.resolve, reject: next.reject });
    best.postMessage({ type: '取', id, url: next.url, start: next.start, len: next.len, parts: next.parts } satisfies WorkerMessage);
  }
};

const openPool = () => {
  if (workers) return workers;
  const snap = packSectionBlockTable(defaultBlockTable);
  const initMsg: WorkerMessage = { type: '表', snap };
  workers = Array.from({ length: workerCount }, () => {
    const worker = new Worker(new URL('./区段工人.ts', import.meta.url));
    worker.postMessage(initMsg);
    worker.onmessage = (event: MessageEvent<{ id: number; out?: SectionResult[]; err?: string }>) => {
      const job = pendingJobs.get(event.data.id);
      pendingJobs.delete(event.data.id);
      if (job) busyCount.set(job.worker, Math.max(0, (busyCount.get(job.worker) ?? 1) - 1));
      dispatchQueued();
      if (event.data.err !== undefined) job?.reject(new Error(`区段工人：${event.data.err}`));
      else job?.resolve(event.data.out!);
    };
    worker.onerror = (err) => {
      while (fetchQueue.length) fetchQueue.shift()!.reject(err);
      for (const job of pendingJobs.values()) job.reject(err);
      pendingJobs.clear();
      for (const w of busyCount.keys()) busyCount.set(w, 0);
    };
    busyCount.set(worker, 0);
    return worker;
  });
  return workers;
};

/** 登记一个来源，返回它的号；主线程先算好包查表与填方体素号再发给每个工人，免去工人群体重复加载 9.1 MB 方块表 */
export const registerSource = (info: SectionPackInfo, cutBoxes: CutBox[], flattenAreas: FlattenArea[]): number => {
  const ctx = nextCtx++;
  const tables = serializePackTables(info, defaultBlockTable);
  const resolvedFlattens = flattenAreas.map((area) => (area.fillVoxels ? area : { ...area, fillVoxels: area.fillBlocks.map((b) => defaultBlockTable.voxelFromState(b)) }));
  for (const w of openPool()) w.postMessage({ type: '来源', ctx, info, tables, cutBoxes, flattenAreas: resolvedFlattens } satisfies WorkerMessage);
  return ctx;
};

/** 按 Range 取 [start, start + len) 这一段，parts 是段里各区段（off 相对 start）；回来的和 parts 一一对应 */
export const fetchSectionsInPool = (url: string, start: number, len: number, parts: SectionTask[]): Promise<SectionResult[]> => {
  openPool();
  return new Promise((resolve, reject) => {
    fetchQueue.push({ url, start, len, parts, resolve, reject });
    dispatchQueued();
  });
};

/** 同一包的表只在主线程下载一次；每个 Worker 收一份，不放进逐次 Range 活的消息里。 */
export const registerModel = (url: string, bytes: Uint8Array) => {
  for (const w of openPool()) w.postMessage({ type: '模型', url, bytes } satisfies WorkerMessage);
};
