// 方块网格工人池：几个 Web Worker 取、解 .bin、藏面补边、展开顶点（方块网格工人.ts），回来的顶点数组转交、不拷贝，主线程只建 three 对象。
// 同一个 .bin 总派给同一个工人（第一次见到时派给手上活最少的），字节和藏面补边的结果只在那个工人里留一份。
// 藏面补边的结果什么时候放由主线程定（方块网格.tsx 的 arranged），放时发「放」。消息按发送先后到，放了再要的会重算，不会拿到放掉的。
import type { ArrangeFacesParams } from './方块网格补面.ts';
import type { BlockMeshInfo } from './方块网格信息.ts';
import type { ExpandedMesh } from './方块网格展开.ts';

export type ArrangeInfo = Pick<BlockMeshInfo, 'from' | 'to' | 'origin' | 'vertexBytes' | 'atlas' | 'layers' | 'rects'>;
export type MeshWorkerMessage =
  | { type: '说明'; bin: string; info: ArrangeInfo }
  | { type: '取'; id: number; bin: string }
  | { type: '建'; id: number; bin: string; key: string; params: ArrangeFacesParams; glow?: number[][]; fullbright?: number[][] }
  | { type: '放'; key: string };
export type MeshWorkerReply = { id: number; meshes?: ExpandedMesh[]; err?: string };

// 四个：穿塔首帧十来份网格，大的一份（城堡）单算就要一秒多，再多也分不开；区段工人、网格工人另有自己的
const workerCount = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 4) - 2));

type PendingJob = { worker: Worker; resolve: (meshes: ExpandedMesh[]) => void; reject: (err: unknown) => void };
let workers: Worker[] | null = null;
const pendingJobs = new Map<number, PendingJob>();
const owner = new Map<string, Worker>(); // bin（绝对地址）→ 管它的工人
const sentInfo = new Set<string>(); // 说明已发过的 bin
let nextId = 0;
const busy = new Map<Worker, number>(); // 各工人手上没回的活

const openPool = () => {
  if (workers) return workers;
  workers = Array.from({ length: workerCount }, () => {
    const worker = new Worker(new URL('./方块网格工人.ts', import.meta.url));
    worker.onmessage = (event: MessageEvent<MeshWorkerReply>) => {
      const job = pendingJobs.get(event.data.id);
      pendingJobs.delete(event.data.id);
      if (job) busy.set(job.worker, busy.get(job.worker)! - 1);
      if (event.data.err !== undefined) job?.reject(new Error(`方块网格工人：${event.data.err}`));
      else job?.resolve(event.data.meshes ?? []);
    };
    worker.onerror = (err) => {
      for (const job of pendingJobs.values()) job.reject(err);
      pendingJobs.clear();
    };
    busy.set(worker, 0);
    return worker;
  });
  return workers;
};

const absolute = (bin: string) => new URL(bin, location.href).href;
const workerFor = (bin: string, info?: BlockMeshInfo) => {
  let worker = owner.get(bin);
  if (!worker) {
    // 首帧十来份网格几乎同时要，轮着派的话两份大的会撞在一个工人上（穿塔 900 一个工人忙 5.7 秒、别的不到 2 秒）
    worker = openPool().reduce((a, b) => (busy.get(b)! < busy.get(a)! ? b : a));
    owner.set(bin, worker);
  }
  if (info && !sentInfo.has(bin)) {
    sentInfo.add(bin);
    const { from, to, origin, vertexBytes, atlas, layers, rects } = info;
    worker.postMessage({ type: '说明', bin, info: { from, to, origin, vertexBytes, atlas, layers, rects } } satisfies MeshWorkerMessage);
  }
  return worker;
};

const ask = (worker: Worker, msg: MeshWorkerMessage & { id: number }) =>
  new Promise<ExpandedMesh[]>((resolve, reject) => {
    pendingJobs.set(msg.id, { worker, resolve, reject });
    busy.set(worker, busy.get(worker)! + 1);
    worker.postMessage(msg);
  });

/** 先取、解一份 .bin，不藏面不展开（拼段切点前的预取） */
export const prefetchMeshBin = (binUrl: string): Promise<unknown> => {
  const bin = absolute(binUrl);
  return ask(workerFor(bin), { type: '取', id: nextId++, bin });
};

/** 取、解、藏面补边（按 key 在工人里留着）、展开；回来的网格先后同 expandMeshes */
export const buildMeshInPool = (info: BlockMeshInfo, binUrl: string, key: string, params: ArrangeFacesParams, glow?: number[][], fullbright?: number[][]) => {
  const bin = absolute(binUrl);
  return ask(workerFor(bin, info), { type: '建', id: nextId++, bin, key, params, glow, fullbright });
};

/** 放掉工人里留着的这份藏面补边结果 */
export const releaseArrangedInPool = (binUrl: string, key: string) => {
  owner.get(absolute(binUrl))?.postMessage({ type: '放', key } satisfies MeshWorkerMessage);
};
