// 光体工人：在 Web Worker 里备光体要的数据（光体.ts）。主线程（光体组件.tsx）发来区段数据，这里换成体素块（导入区段.ts，和主线程、区段工人同一份纯函数）、
// 再压成格码按 来源|区段 留着（主线程记着这边有哪些、让丢哪些）；建一次按层拼窗口格码，出各层的光照级场（光体.ts 的 levelField），转交回去。
// 同一层窗口没变就不重拼格码。方块网格（光体网格.ts）的格码在主线程算好发来（'网格'），只有一层。
import { buildPackTables, type SectionData } from '../voxel/区段包.ts';
import { importedSectionVoxels, type SectionContext, type SectionPackInfo, type CutBox, type FlattenArea } from '../voxel/导入区段.ts';
import { sectionKey } from '../voxel/区段.ts';
import { emitColors, levelField, fillWindow, sectionCodes, sectionCodesFromData, stampExtra, windowKey, type ExtraCell, type LayerCodes, type LightWindow } from './光体.ts';

export type LightWorkerMessage =
  | { type: '来源'; ctx: number; info: SectionPackInfo; cutBoxes: CutBox[]; flattenAreas: FlattenArea[] }
  // extra：地形外另摆的方块（光体.ts 的 stampExtra），extraKey 是它的键（空表 = 空串）
  | { type: '建'; id: number; ctx: number; metersPerLevel: number; windows: LightWindow[]; need: boolean[]; sections: { data: SectionData }[]; drop: string[]; extra: ExtraCell[]; extraKey: string }
  | { type: '网格'; id: number; layer: LayerCodes; metersPerLevel: number };
/** layers：各层的光照级场（下标同 windows，不要的层 null） */
export type LightWorkerReply = { id: number; layers: (Float32Array | null)[]; err?: string };

const contexts = new Map<number, SectionContext>();
const codes = new Map<string, Uint8Array>(); // 来源|区段键 → 格码（区段核心 64 × 64 列，竖直同那一层的窗口）
// 上一次各层拼好的窗口格码（窗口没变就沿用）
const lastCodes: { key: string; layer: LayerCodes }[] = [];

const build = (msg: Extract<LightWorkerMessage, { type: '建' }>): (Float32Array | null)[] => {
  const ctx = contexts.get(msg.ctx);
  if (!ctx) throw new Error(`光体工人没有登记来源 ${msg.ctx}`);
  for (const k of msg.drop) codes.delete(k);
  const direct = ctx.cutBoxes.length === 0 && ctx.flattenAreas.length === 0;
  for (const { data } of msg.sections) {
    const w = msg.windows.find((x) => x.L === data.L)!;
    const secCodes = direct ? sectionCodesFromData(data, ctx.tables.value, w.z0, w.D) : sectionCodes(importedSectionVoxels(data, ctx), w.z0, w.D);
    codes.set(`${msg.ctx}|${sectionKey(data)}`, secCodes);
  }
  const layers = msg.windows.map((w, n) => {
    const key = `${msg.ctx}|${msg.extraKey}|${windowKey(w)}`;
    if (lastCodes[n]?.key !== key) {
      const filled = fillWindow(w, (i, j) => codes.get(`${msg.ctx}|${sectionKey({ L: w.L, i, j })}`) ?? null);
      lastCodes[n] = { key, layer: { w, codes: msg.extra.length ? stampExtra(w, filled, msg.extra) : filled, colors: emitColors } };
    }
    return lastCodes[n]!.layer;
  });
  return layers.map((l, n) => (msg.need[n] ? levelField(l, msg.metersPerLevel) : null));
};

// 消息按到达的顺序一条一条做完，工人里的格码表不会被下一条插进来改
let queue = Promise.resolve();
self.onmessage = (event: MessageEvent<LightWorkerMessage>) => {
  const msg = event.data;
  if (msg.type === '来源') {
    // 光体格码只读方块种类不看群系色，关闭按位置重算群系色省去逐格噪声查询
    contexts.set(msg.ctx, { info: msg.info, tables: buildPackTables(msg.info), variesByPos: msg.info.biome.map(() => false), cutBoxes: msg.cutBoxes, flattenAreas: msg.flattenAreas });
    return;
  }
  queue = queue.then(() => handle(msg));
};

const handle = async (msg: Exclude<LightWorkerMessage, { type: '来源' }>) => {
  try {
    const layers = msg.type === '建' ? build(msg) : [levelField(msg.layer, msg.metersPerLevel)];
    (self as unknown as Worker).postMessage({ id: msg.id, layers } satisfies LightWorkerReply, layers.flatMap((l) => (l ? [l.buffer as ArrayBuffer] : [])));
  } catch (err) {
    (self as unknown as Worker).postMessage({ id: msg.id, layers: [], err: String((err as Error)?.stack ?? err) } satisfies LightWorkerReply);
  }
};
