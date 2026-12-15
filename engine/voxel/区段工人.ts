// 区段工人：在 Web Worker 里取区段包的区段（见 区段工人池.ts）。一次活是块文件里挨着的几个区段：按 Range 一次取回、逐个解码（区段解码.ts）成 SectionData；
// 活里登记了来源的区段再换成体素块（导入区段.ts，和主线程同一份纯函数）。类型数组都转交回去，不拷贝。
// 为什么放工人：一帧要新取上百个区段，放主线程上逐个取、解会和建网格、画抢主线程（.agents/memory/优化/渲染性能.md）。
import { buildPackTables, type SectionData } from './区段包.ts';
import { readModel, modelFileName, type SectionModel } from './区段模型.ts';
import { decodeSection } from './区段解码.ts';
import { variesByPos } from './群系色.ts';
import { importedSectionVoxels, type SectionContext } from './导入区段.ts';
import type { WorkerMessage, WorkerReply } from './区段工人池.ts';
import type { VoxelGrid } from './生成.ts';

const models = new Map<string, SectionModel>();
const contexts = new Map<number, SectionContext>();

const run = async (msg: Extract<WorkerMessage, { type: '取' }>): Promise<WorkerReply> => {
  const model = models.get(new URL(modelFileName, msg.url).href);
  if (!model) throw new Error(`区段工人没有登记 ${msg.url} 的模型`);
  const res = await fetch(msg.url, { headers: { Range: `bytes=${msg.start}-${msg.start + msg.len - 1}` } });
  if (res.status !== 206) throw new Error(`按 Range 取 ${msg.url} 的 ${msg.start}～${msg.start + msg.len} 字节，回的是 ${res.status}（要 206）`);
  const bytes = new Uint8Array(await res.arrayBuffer());
  const out: { data: SectionData; voxels: VoxelGrid | null }[] = [];
  const transfers: ArrayBuffer[] = [];
  for (const part of msg.parts) {
    const data = decodeSection(bytes.subarray(part.off, part.off + part.len), part.id, model);
    transfers.push(data.palette.buffer as ArrayBuffer); // 四个数组同一块缓冲（解区段）
    if (data.seabed) transfers.push(data.seabed.buffer as ArrayBuffer);
    let voxels: VoxelGrid | null = null;
    const ctx = part.ctx === undefined ? undefined : contexts.get(part.ctx);
    if (ctx) {
      voxels = importedSectionVoxels(data, ctx);
      // 整平和群系改色会追加色板，必须完成后才能按最终索引宽度转交。烘焙和可写区段仍用 16 位。
      if (voxels.palette.length <= 256) voxels.vox = new Uint8Array(voxels.vox);
      transfers.push(voxels.vox.buffer as ArrayBuffer);
      if (voxels.carveMask) transfers.push(voxels.carveMask.buffer as ArrayBuffer);
      if (voxels.floorRaise) transfers.push(voxels.floorRaise.buffer as ArrayBuffer);
    }
    out.push({ data, voxels });
  }
  return { id: msg.id, out, transfers };
};

self.onmessage = (event: MessageEvent<WorkerMessage>) => {
  const msg = event.data;
  if (msg.type === '模型') { models.set(msg.url, readModel(msg.bytes)); return; }
  if (msg.type === '来源') {
    contexts.set(msg.ctx, { info: msg.info, tables: buildPackTables(msg.info), variesByPos: msg.info.biome.map(variesByPos), cutBoxes: msg.cutBoxes, flattenAreas: msg.flattenAreas });
    return;
  }
  run(msg).then(
    (reply) => (self as unknown as Worker).postMessage({ id: reply.id, out: reply.out }, reply.transfers),
    (err) => (self as unknown as Worker).postMessage({ id: msg.id, err: String((err as Error)?.stack ?? err) }),
  );
};
