// 网格池：几个 Web Worker 并行跑 区段出网格（纯函数，在哪个线程算结果都一样）；建好的网格交回主线程后仍按原先后建 three 网格（见 世界.tsx），画面逐像素不变。
// 体素块默认拷给工人：来源要是缓存了体素块，转交会把缓存清空；来源声明了 `转交`（生成.ts，`区段` 每次给新的）才转交。建好的网格是工人新建的数组，转交回来。
// 调度分两队：当前帧要画的进紧急队，后台预取进背景队；每个工人同时只接一件，回件时优先派紧急队，避免后台预取把当前帧堵在队尾。
import { meshFaceUpdates, type EdgeStrip, type SectionMesh } from './网格.ts';
import type { VoxelGrid } from './生成.ts';
import { defaultBlockTable } from './真实方块表.ts';
import type { MeshJob, MeshMessage } from './网格工人.ts';

// 工人数：留核给主线程、区段工人池（3 个）和 GPU 进程。
// 按设备调参参考（只影响首帧/硬切冷建速度，不影响稳态逐帧渲染）：
//   - 16～24 GB 内存、8～10 核笔记本（如 Apple Silicon 4P+6E，默认 5）：内存与温控最均衡；每多开 1 个工人约增 150～250 MB V8 隔离堆，
//     在 10 核轻薄本上开到 7～8 易与 3 个区段工人超订核数触发热节流降频。
//   - 24～32 GB、日常高频单帧静帧（anim still）调试可调至 6（首帧冷建快约 1 秒，峰值内存约增 250～350 MB）。
//   - 32 GB+ 内存且性能核 ≥ 8 的桌面机/高配本可放宽至 7～8，换取更快的超大场景首帧冷建。
const workerCount = Math.max(1, Math.min(5, (navigator.hardwareConcurrency || 4) - 2));

type Reply = { m: SectionMesh; e?: EdgeStrip[]; reverse?: SectionMesh };
type QueuedJob = { job: MeshJob; transfers: ArrayBuffer[]; tag?: string; resolve: (reply: Reply) => void; reject: (err: unknown) => void };
type WorkerSlot = { worker: Worker; update: ReturnType<typeof meshFaceUpdates>; active: QueuedJob | null };
let slots: WorkerSlot[] | null = null;
const urgentQueue: QueuedJob[] = [];
// 后台拼缝优先于后台整段建网：单条拼缝极轻（数毫秒），插在重型区段前面可避免切帧时撞上大量未建拼缝
const bgSeamQueue: QueuedJob[] = [];
const bgQueue: QueuedJob[] = [];
let nextId = 0;

const pump = () => {
  if (!slots) return;
  for (const slot of slots) {
    if (slot.active) continue;
    const next = urgentQueue.shift() ?? bgSeamQueue.shift() ?? bgQueue.shift();
    if (!next) return;
    slot.active = next;
    const { job } = next;
    const faces = 'V' in job ? slot.update.take(job.V.palette) : slot.update.take(job.seam.a.palette, job.seam.b.palette);
    try {
      slot.worker.postMessage({ job, faces } satisfies MeshMessage, next.transfers);
    } catch (err) {
      slot.update.rollback(faces);
      failAll(err);
      return;
    }
  }
};

const failAll = (err: unknown) => {
  for (const q of [urgentQueue, bgSeamQueue, bgQueue]) {
    while (q.length) q.shift()!.reject(err);
  }
  if (!slots) return;
  for (const slot of slots) {
    if (!slot.active) continue;
    const active = slot.active;
    slot.active = null;
    active.reject(err);
  }
};

const openPool = () => {
  if (slots) return slots;
  const initMsg: MeshMessage = { init: defaultBlockTable.meshData };
  slots = Array.from({ length: workerCount }, () => {
    const worker = new Worker(new URL('./网格工人.ts', import.meta.url));
    worker.postMessage(initMsg);
    const slot: WorkerSlot = { worker, update: meshFaceUpdates(defaultBlockTable), active: null };
    worker.onmessage = (event: MessageEvent<{ id: number } & Reply>) => {
      const done = slot.active;
      slot.active = null;
      pump();
      done?.resolve(event.data);
    };
    worker.onerror = (err) => failAll(err);
    return slot;
  });
  return slots;
};

/** 启动时只下发公共属性，派活时按工人补发色板用到的模型 */
export const warmMeshPool = () => void openPool();

/** 把仍在背景队里排着的指定任务提进紧急队（后台预取还没开工、当前帧已用到它时调用） */
export const promoteMeshJob = (tag: string): void => {
  let moved = false;
  for (const q of [bgSeamQueue, bgQueue]) {
    for (let i = q.length - 1; i >= 0; i--) {
      if (q[i]!.tag !== tag) continue;
      urgentQueue.push(q.splice(i, 1)[0]!);
      moved = true;
    }
  }
  if (moved) pump();
};

const send = (job: MeshJob, transfers: ArrayBuffer[], urgent: boolean, tag?: string, bgTarget = bgQueue): Promise<Reply> => {
  openPool();
  return new Promise((resolve, reject) => {
    const item: QueuedJob = { job, transfers, tag, resolve, reject };
    if (urgent) urgentQueue.push(item);
    else bgTarget.push(item);
    pump();
  });
};
// 区段网格和它的四条边列（拼缝用，网格.ts 文件头）
export const buildMeshInPool = async (voxels: VoxelGrid, solidLeaves: boolean, transfer = false, urgent = true, tag?: string): Promise<{ mesh: SectionMesh; edges: EdgeStrip[] }> => {
  const transfers: ArrayBuffer[] = [];
  if (transfer) for (const view of [voxels.vox, voxels.carveMask, voxels.floorRaise]) {
    if (view && !transfers.includes(view.buffer as ArrayBuffer)) transfers.push(view.buffer as ArrayBuffer);
  }
  const reply = await send({ id: nextId++, V: voxels, 实心树叶: solidLeaves }, transfers, urgent, tag, bgQueue);
  return { mesh: reply.m, edges: reply.e! };
};
// 拼缝：a 是本段朝 side 的边列，b 是同级邻段朝回来的（边列拷过去，两段的记录里还留着）
export const buildSeamsInPool = (a: EdgeStrip, b: EdgeStrip, side: number, solidLeaves: boolean, both: boolean, urgent = true, tag?: string) =>
  send({ id: nextId++, seam: { a, b, side, both }, 实心树叶: solidLeaves }, [], urgent, tag, bgSeamQueue);
