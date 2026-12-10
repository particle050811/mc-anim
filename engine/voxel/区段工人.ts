// 区段工人：在 Web Worker 里取区段包的区段（见 区段工人池.ts）。一次活是块文件里挨着的几个区段：按 Range 一次取回、逐个解码（区段解码.ts）成 SectionData；
// 活里登记了来源的区段再换成体素块（导入区段核心.ts，和主线程同一份纯函数）。类型数组都转交回去，不拷贝。
// 不引 真实方块表.ts（零 9.1 MB JSON 打包）：启动时收主线程下发的极小方块表快照，来源注册时收主线程预解析好的包查表与填方体素号。
import type { SectionData } from './区段数据.ts';
import { readModel, modelFileName, type SectionModel } from './区段模型.ts';
import { decodeSection } from './区段解码.ts';
import { variesByPos } from './群系色.ts';
import { importedSectionVoxelsCore, type SectionContext } from './导入区段核心.ts';
import { hydratePackTables, unpackSectionBlockTable, type SectionBlockLookup } from './方块表快照.ts';
import type { WorkerMessage, WorkerReply } from './区段工人池.ts';
import type { VoxelGrid } from './生成.ts';

const models = new Map<string, SectionModel>();
const contexts = new Map<number, SectionContext>();
let blockLookup: SectionBlockLookup | null = null;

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
      if (!blockLookup) throw new Error('区段工人尚未收到方块表快照');
      voxels = importedSectionVoxelsCore(data, ctx, blockLookup);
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
  if (msg.type === '表') {
    blockLookup = unpackSectionBlockTable(msg.snap);
    return;
  }
  if (msg.type === '模型') {
    models.set(msg.url, readModel(msg.bytes));
    return;
  }
  if (msg.type === '来源') {
    if (!blockLookup) throw new Error('区段工人尚未收到方块表快照');
    contexts.set(msg.ctx, {
      info: msg.info,
      tables: hydratePackTables(msg.tables, blockLookup.blockProps.tint),
      variesByPos: msg.info.biome.map(variesByPos),
      cutBoxes: msg.cutBoxes,
      flattenAreas: msg.flattenAreas,
    });
    return;
  }
  run(msg).then(
    (reply) => (self as unknown as Worker).postMessage({ id: reply.id, out: reply.out }, reply.transfers),
    (err) => (self as unknown as Worker).postMessage({ id: msg.id, err: String((err as Error)?.stack ?? err) }),
  );
};
