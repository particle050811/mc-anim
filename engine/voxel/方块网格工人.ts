// 方块网格工人：在 Web Worker 里取、解 .bin，藏面补边（方块网格补面.ts）、展开顶点（方块网格展开.ts），见 方块网格工人池.ts。
// 为什么放工人：首帧主线程上这三步约 3.5 秒（穿塔、斩娜迦，.agents/memory/优化/渲染性能.md「首帧」），和主线程上别的活、别的网格并行才省得到。
// 同一个 .bin 总派给同一个工人：字节、藏面补边的结果留在这里，块出了视野再进来、拼段切到下一截时只重新展开。
import { arrangeFaces, type ArrangeFacesResult } from './方块网格补面.ts';
import { expandMeshes, meshTransfers } from './方块网格展开.ts';
import type { MeshWorkerMessage, MeshWorkerReply, ArrangeInfo } from './方块网格工人池.ts';

const infos = new Map<string, ArrangeInfo>();
const bytes = new Map<string, Promise<Uint8Array>>();
const arranged = new Map<string, ArrangeFacesResult>();

// gzip 压过的（开头两个字节 1f 8b）解开，没压过的旧文件原样用（同主线程的 loadBlockMeshBin）。解压不引 数据源.ts 的 gunzip：它带着 remotion，工人里不要
const gunzip = (buf: ArrayBuffer) => new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
const load = (bin: string) => {
  let pending = bytes.get(bin);
  if (!pending) {
    pending = (async () => {
      const res = await fetch(bin);
      if (!res.ok) throw new Error(`取不到方块网格 ${bin}（${res.status}）`);
      const buf = await res.arrayBuffer();
      const head = new Uint8Array(buf, 0, 2);
      return new Uint8Array(head[0] !== 0x1f || head[1] !== 0x8b ? buf : await gunzip(buf));
    })();
    pending.catch(() => bytes.delete(bin));
    bytes.set(bin, pending);
  }
  return pending;
};

const post = (reply: MeshWorkerReply, transfers: ArrayBuffer[] = []) => (self as unknown as Worker).postMessage(reply, transfers);
const fail = (id: number, err: unknown) => post({ id, err: String((err as Error)?.stack ?? err) });

self.onmessage = (event: MessageEvent<MeshWorkerMessage>) => {
  const msg = event.data;
  if (msg.type === '说明') {
    infos.set(msg.bin, msg.info);
    return;
  }
  if (msg.type === '放') {
    arranged.delete(msg.key);
    return;
  }
  if (msg.type === '取') {
    load(msg.bin).then(() => post({ id: msg.id }), (e) => fail(msg.id, e));
    return;
  }
  load(msg.bin).then((data) => {
    try {
      const info = infos.get(msg.bin)!;
      let faces = arranged.get(msg.key);
      if (!faces) arranged.set(msg.key, (faces = arrangeFaces(info, new DataView(data.buffer, data.byteOffset, data.byteLength), msg.params)));
      const meshes = expandMeshes(info, data, faces, { glow: msg.glow, fullbright: msg.fullbright });
      post({ id: msg.id, meshes }, meshTransfers(meshes));
    } catch (e) {
      fail(msg.id, e);
    }
  }, (e) => fail(msg.id, e));
};
