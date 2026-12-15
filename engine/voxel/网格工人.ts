// 网格工人：在 Web Worker 里跑 区段出网格（见 网格池.ts）。收体素块，回区段网格和四条边列（拼缝用）；收两条边列，回拼缝（网格.ts 文件头）。类型数组都转交、不拷贝。
import { sectionMesher, sectionEdges, type EdgeStrip, type SectionMesh, type MeshFaceUpdate, type MeshTable } from './网格.ts';
import type { VoxelGrid } from './生成.ts';

const materialKeys = ['实心', '镂空', '实心树叶', '水', '花草', '半透明', 'shadowPlanes'] as const;
let mesher: ReturnType<typeof sectionMesher>;
const faceTable: Float32Array[] = [];

export type MeshJob = { id: number; V: VoxelGrid; 实心树叶: boolean } | { id: number; seam: { a: EdgeStrip; b: EdgeStrip; side: number }; 实心树叶: boolean };

export type MeshMessage = { init: MeshTable['meshData'] } | { job: MeshJob; faces: MeshFaceUpdate };

self.onmessage = (event: MessageEvent<MeshMessage>) => {
  const msg = event.data;
  if ('init' in msg) {
    faceTable.length = msg.init.blockId.length;
    mesher = sectionMesher({ faceTable, meshData: msg.init }, true);
    return;
  }
  const { job, faces } = msg;
  for (const [voxel, data] of faces) faceTable[voxel] = data;
  const { buildSectionMesh, buildSeamMesh } = mesher;
  const mesh: SectionMesh = 'seam' in job ? buildSeamMesh(job.seam.a, job.seam.b, job.seam.side, job.实心树叶) : buildSectionMesh(job.V, job.实心树叶);
  const edges = 'V' in job ? sectionEdges(job.V) : undefined;
  // 同一块缓冲只能转交一次；空的不转交
  const transfers = new Set<ArrayBuffer>();
  for (const k of materialKeys) for (const array of [mesh[k].pos, mesh[k].uv, mesh[k].tex, mesh[k].col]) if (array.byteLength) transfers.add(array.buffer as ArrayBuffer);
  for (const e of edges ?? []) {
    transfers.add(e.vox.buffer as ArrayBuffer);
    transfers.add(e.inner.buffer as ArrayBuffer);
    if (e.raise) transfers.add(e.raise.buffer as ArrayBuffer);
  }
  (self as unknown as Worker).postMessage({ id: job.id, m: mesh, e: edges }, [...transfers]);
};
