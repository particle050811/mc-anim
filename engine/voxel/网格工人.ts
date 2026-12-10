// 网格工人：在 Web Worker 里跑 sectionMesher（见 网格池.ts）。
// 不引 真实方块表.ts（零 9.1 MB JSON 打包）：启动时收一次主线程下发的紧凑二进制快照，之后直接建区段网格、四条边列与拼缝，类型数组全部转交不拷贝。
import { sectionMesher, sectionEdges, type EdgeStrip, type SectionMesh } from './网格核心.ts';
import { unpackMeshBlockTable, type MeshBlockTableSnapshot } from './方块表快照.ts';
import type { VoxelGrid } from './生成.ts';

const materialKeys = ['实心', '镂空', '实心树叶', '水', '花草', '半透明', 'shadowPlanes'] as const;

export type MeshWorkerInit = { type: '表'; snap: MeshBlockTableSnapshot };
export type MeshJob = { id: number; V: VoxelGrid; 实心树叶: boolean } | { id: number; seam: { a: EdgeStrip; b: EdgeStrip; side: number }; 实心树叶: boolean };

let mesher: ReturnType<typeof sectionMesher> | null = null;

self.onmessage = (event: MessageEvent<MeshWorkerInit | MeshJob>) => {
  const msg = event.data;
  if ('type' in msg) {
    mesher = sectionMesher(unpackMeshBlockTable(msg.snap));
    return;
  }
  if (!mesher) throw new Error('网格工人尚未收到方块表快照');
  const mesh: SectionMesh = 'seam' in msg ? mesher.buildSeamMesh(msg.seam.a, msg.seam.b, msg.seam.side, msg.实心树叶) : mesher.buildSectionMesh(msg.V, msg.实心树叶);
  const edges = 'V' in msg ? sectionEdges(msg.V) : undefined;
  // 同一块缓冲只能转交一次；空的不转交
  const transfers = new Set<ArrayBuffer>();
  for (const k of materialKeys) for (const array of [mesh[k].pos, mesh[k].uv, mesh[k].tex, mesh[k].col]) if (array.byteLength) transfers.add(array.buffer as ArrayBuffer);
  for (const e of edges ?? []) {
    transfers.add(e.vox.buffer as ArrayBuffer);
    transfers.add(e.inner.buffer as ArrayBuffer);
    if (e.raise) transfers.add(e.raise.buffer as ArrayBuffer);
  }
  (self as unknown as Worker).postMessage({ id: msg.id, m: mesh, e: edges }, [...transfers]);
};
