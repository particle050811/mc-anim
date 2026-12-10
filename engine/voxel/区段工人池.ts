// 区段工人池：几个 Web Worker 取、解区段包的区段（区段工人.ts）。导入地形.ts 把一帧要的区段按块文件里的偏移排好、挨着的并成一次活交过来；
// 活里的区段按给的先后回来，主线程照旧按体素世界要的先后建网格，画面不变。
// 来源（挖法、平整不同的同一个包）先 `登记来源` 广播给每个工人，之后的活带上它的号，工人顺手把区段换成体素块。
import type { SectionId } from './区段.ts';
import type { SectionData } from './区段包.ts';
import type { CutBox, FlattenArea, SectionPackInfo } from './导入区段.ts';
import type { VoxelGrid } from './生成.ts';

export type WorkerMessage =
  | { type: '模型'; url: string; bytes: Uint8Array }
  | { type: '来源'; ctx: number; info: SectionPackInfo; cutBoxes: CutBox[]; flattenAreas: FlattenArea[] }
  | { type: '取'; id: number; url: string; start: number; len: number; parts: SectionTask[] };
/** 块文件里的一段：off 相对这次活的 start，id 是它在索引里的位置定的（文件里不存） */
export type SectionTask = { off: number; len: number; ctx?: number; id: SectionId };
export type SectionResult = { data: SectionData; voxels: VoxelGrid | null };
export type WorkerReply = { id: number; out: SectionResult[]; transfers: ArrayBuffer[] };

// 工人数：解码与网格池流式并行，3 个工人足以喂饱网格池，同时少占一份工人隔离堆内存
const workerCount = Math.max(1, Math.min(3, (navigator.hardwareConcurrency || 4) - 2));

type PendingJob = { worker: Worker; resolve: (out: SectionResult[]) => void; reject: (err: unknown) => void };
let workers: Worker[] | null = null;
const pendingJobs = new Map<number, PendingJob>();
const busyCount = new Map<Worker, number>();
let nextId = 0;
let nextCtx = 0;

const openPool = () => {
  if (workers) return workers;
  workers = Array.from({ length: workerCount }, () => {
    const worker = new Worker(new URL('./区段工人.ts', import.meta.url));
    worker.onmessage = (event: MessageEvent<{ id: number; out?: SectionResult[]; err?: string }>) => {
      const job = pendingJobs.get(event.data.id);
      pendingJobs.delete(event.data.id);
      if (job) busyCount.set(job.worker, (busyCount.get(job.worker) ?? 1) - 1);
      if (event.data.err !== undefined) job?.reject(new Error(`区段工人：${event.data.err}`));
      else job?.resolve(event.data.out!);
    };
    worker.onerror = (err) => {
      for (const job of pendingJobs.values()) job.reject(err);
      pendingJobs.clear();
      for (const w of busyCount.keys()) busyCount.set(w, 0);
    };
    busyCount.set(worker, 0);
    return worker;
  });
  return workers;
};

/** 登记一个来源，返回它的号；每个工人都收到（消息按发送先后到，之后带这个号的活一定在它后面） */
export const registerSource = (info: SectionPackInfo, cutBoxes: CutBox[], flattenAreas: FlattenArea[]): number => {
  const ctx = nextCtx++;
  for (const w of openPool()) w.postMessage({ type: '来源', ctx, info, cutBoxes, flattenAreas } satisfies WorkerMessage);
  return ctx;
};

/** 按 Range 取 [start, start + len) 这一段，parts 是段里各区段（off 相对 start）；回来的和 parts 一一对应 */
export const fetchSectionsInPool = (url: string, start: number, len: number, parts: SectionTask[]): Promise<SectionResult[]> => {
  const ws = openPool();
  const id = nextId++;
  let worker = ws[0]!;
  let minBusy = busyCount.get(worker) ?? 0;
  for (let i = 1; i < ws.length; i++) {
    const b = busyCount.get(ws[i]!) ?? 0;
    if (b < minBusy) {
      minBusy = b;
      worker = ws[i]!;
    }
  }
  busyCount.set(worker, minBusy + 1);
  return new Promise((resolve, reject) => {
    pendingJobs.set(id, { worker, resolve, reject });
    worker.postMessage({ type: '取', id, url, start, len, parts } satisfies WorkerMessage);
  });
};

/** 同一包的表只在主线程下载一次；每个 Worker 收一份，不放进逐次 Range 活的消息里。 */
export const registerModel = (url: string, bytes: Uint8Array) => {
  for (const w of openPool()) w.postMessage({ type: '模型', url, bytes } satisfies WorkerMessage);
};
