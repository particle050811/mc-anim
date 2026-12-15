// 网格池：几个 Web Worker 并行跑 区段出网格（纯函数，在哪个线程算结果都一样）；建好的网格交回主线程后仍按原先后建 three 网格（见 世界.tsx），画面逐像素不变。
// 体素块默认拷给工人：来源要是缓存了体素块，转交会把缓存清空；来源声明了 `转交`（生成.ts，`区段` 每次给新的）才转交。建好的网格是工人新建的数组，转交回来。
import { meshFaceUpdates, type EdgeStrip, type SectionMesh } from './网格.ts';
import { defaultBlockTable } from './真实方块表.ts';
import type { VoxelGrid } from './生成.ts';
import type { MeshJob, MeshMessage } from './网格工人.ts';

// 工人数：留两个核给主线程和 GPU 进程。Remotion 开几个并发标签页就有几个池，几个池抢同一批核，并发 1（remotion.config.ts）时正合适
const workerCount = Math.max(1, Math.min(8, (navigator.hardwareConcurrency || 4) - 2));

type Reply = { m: SectionMesh; e?: EdgeStrip[]; reverse?: SectionMesh };
type PendingJob = { resolve: (reply: Reply) => void; reject: (err: unknown) => void };
let workers: { worker: Worker; update: ReturnType<typeof meshFaceUpdates> }[] | null = null;
const pendingJobs = new Map<number, PendingJob>();
let nextId = 0;
let nextWorker = 0;

const openPool = () => {
  if (workers) return workers;
  workers = Array.from({ length: workerCount }, () => {
    const worker = new Worker(new URL('./网格工人.ts', import.meta.url));
    worker.onmessage = (event: MessageEvent<{ id: number } & Reply>) => {
      const job = pendingJobs.get(event.data.id);
      pendingJobs.delete(event.data.id);
      job?.resolve(event.data);
    };
    worker.onerror = (err) => {
      for (const job of pendingJobs.values()) job.reject(err);
      pendingJobs.clear();
    };
    worker.postMessage({ init: defaultBlockTable.meshData } satisfies MeshMessage);
    return { worker, update: meshFaceUpdates(defaultBlockTable) };
  });
  return workers;
};

/** 取区段时同步启动工人并发送共用属性。模型面等看到实际色板再发。 */
export const warmMeshPool = () => void openPool();
// 交给下一个工人（轮流派，不按忙闲挑：12-02 试过主线程排队、谁闲给谁，2-开盘、6-斩娜迦 的首帧交替各测四轮没有稳定差别，首帧卡在区段和建 three 网格上）
const send = (job: MeshJob, transfers: ArrayBuffer[]): Promise<Reply> => {
  const ws = openPool();
  const { worker, update } = ws[nextWorker++ % ws.length];
  return new Promise((resolve, reject) => {
    const faces = 'V' in job ? update.take(job.V.palette) : update.take(job.seam.a.palette, job.seam.b.palette);
    try {
      worker.postMessage({ job, faces } satisfies MeshMessage, transfers);
    } catch (err) {
      update.rollback(faces);
      reject(err);
      return;
    }
    pendingJobs.set(job.id, { resolve, reject });
  });
};
// 区段网格和它的四条边列（拼缝用，网格.ts 文件头）
export const buildMeshInPool = async (voxels: VoxelGrid, solidLeaves: boolean, transfer = false): Promise<{ mesh: SectionMesh; edges: EdgeStrip[] }> => {
  const transfers: ArrayBuffer[] = [];
  if (transfer) for (const view of [voxels.vox, voxels.carveMask, voxels.floorRaise]) {
    if (view && !transfers.includes(view.buffer as ArrayBuffer)) transfers.push(view.buffer as ArrayBuffer);
  }
  const reply = await send({ id: nextId++, V: voxels, 实心树叶: solidLeaves }, transfers);
  return { mesh: reply.m, edges: reply.e! };
};
// 拼缝：a 是本段朝 side 的边列，b 是同级邻段朝回来的（边列拷过去，两段的记录里还留着）
export const buildSeamsInPool = (a: EdgeStrip, b: EdgeStrip, side: number, solidLeaves: boolean, both: boolean) =>
  send({ id: nextId++, seam: { a, b, side, both }, 实心树叶: solidLeaves }, []);
