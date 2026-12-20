// 体素区段网格本机磁盘缓存的紧凑二进制编解码（纯函数，不碰 DOM/Node）：
// 把单个区段的 V（origin/cell/nz）、SectionMesh（7 组紧凑 Int16/Uint16/Uint8 面数组）与 4 条 EdgeStrip 打包进单个 4 字节对齐 ArrayBuffer。
// 解码直接用 TypedArray 视图映射原缓冲区，零逐元素拷贝与 JSON 解析；磁盘落盘时由服务端用 gzip level 1 压缩（约 5～6× 压缩比）。
import { groupCount, type EdgeStrip, type FaceGroup, type SectionMesh } from './网格.ts';
import type { PaletteEntry, VoxelGrid } from './生成.ts';

export type CachedSectionMeta = Pick<VoxelGrid, 'origin' | 'cell' | 'nz'>;
export type CachedSectionPayload = {
  V: CachedSectionMeta | null;
  mesh: SectionMesh | null;
  edges: EdgeStrip[] | null;
};

const MAGIC = 0x3243534d; // MSC2：面数最高位区分逐面与逐顶点属性。
const FLAG_EMPTY = 1;
const FLAG_GAME = 2;
const FLAG_EDGES = 4;
const FLAG_EDGE_GAME = 8;

const groupKeys = ['实心', '镂空', '实心树叶', '水', '花草', '半透明', 'shadowPlanes'] as const;
const segmentLen = groupCount + 1;
const align4 = (n: number) => (n + 3) & ~3;

/** 把单块区段网格编码成 4 字节对齐的紧凑二进制 ArrayBuffer */
export const encodeCachedSection = (payload: CachedSectionPayload): ArrayBuffer => {
  if (!payload.V || !payload.mesh) {
    const ab = new ArrayBuffer(8);
    const dv = new DataView(ab);
    dv.setUint32(0, MAGIC, true);
    dv.setUint32(4, FLAG_EMPTY, true);
    return ab;
  }
  const { V, mesh, edges } = payload;
  const hasGame = mesh.game !== undefined;
  const hasEdges = !!edges && edges.length === 4;
  const hasEdgeGame = hasEdges && edges[0]!.gameOrigin !== undefined;
  let flags = 0;
  if (hasGame) flags |= FLAG_GAME;
  if (hasEdges) flags |= FLAG_EDGES;
  if (hasEdgeGame) flags |= FLAG_EDGE_GAME;

  // 计算精确字节长度（所有多字节 TypedArray 均保持 4 字节对齐）
  let size = 8 + 32 + 4 + (hasGame ? 12 : 0);
  for (const key of groupKeys) {
    const g = mesh[key];
    size += 4 + segmentLen * 4;
    if (g.n > 0) size += g.n * (g.perFace ? 52 : 88);
  }
  if (hasEdges) {
    const pal = edges[0]!.palette;
    size += 4 + align4(pal.length * 6);
    if (hasEdgeGame) size += 12;
    for (let d = 0; d < 4; d++) {
      const e = edges[d]!;
      size += 12; // len, at, hasRaise
      size += align4(e.vox.byteLength);
      size += align4(e.inner.byteLength);
      if (e.raise) size += align4(e.raise.byteLength);
    }
  }

  const ab = new ArrayBuffer(size);
  const dv = new DataView(ab);
  const u8 = new Uint8Array(ab);
  let off = 0;
  dv.setUint32(off, MAGIC, true); off += 4;
  dv.setUint32(off, flags, true); off += 4;
  dv.setFloat64(off, V.origin[0], true); off += 8;
  dv.setFloat64(off, V.origin[1], true); off += 8;
  dv.setFloat64(off, V.origin[2], true); off += 8;
  dv.setFloat64(off, V.cell, true); off += 8;
  dv.setUint32(off, V.nz, true); off += 4;
  if (hasGame) {
    dv.setInt32(off, mesh.game![0], true); off += 4;
    dv.setInt32(off, mesh.game![1], true); off += 4;
    dv.setInt32(off, mesh.game![2], true); off += 4;
  }
  for (const key of groupKeys) {
    const g = mesh[key];
    dv.setUint32(off, g.n | (g.perFace ? 0x80000000 : 0), true); off += 4;
    for (let s = 0; s < segmentLen; s++) {
      dv.setUint32(off, g.segment[s] ?? g.n, true);
      off += 4;
    }
    if (g.n > 0) {
      u8.set(new Uint8Array(g.pos.buffer, g.pos.byteOffset, g.n * 24), off); off += g.n * 24;
      u8.set(new Uint8Array(g.uv.buffer, g.uv.byteOffset, g.n * 16), off); off += g.n * 16;
      const count = g.n * (g.perFace ? 4 : 16);
      u8.set(new Uint8Array(g.tex.buffer, g.tex.byteOffset, count * 2), off); off += count * 2;
      u8.set(new Uint8Array(g.col.buffer, g.col.byteOffset, count), off); off += count;
    }
  }
  if (hasEdges) {
    const pal = edges[0]!.palette;
    dv.setUint32(off, pal.length, true); off += 4;
    const palStart = off;
    for (let i = 0; i < pal.length; i++) {
      const entry = pal[i]!;
      dv.setUint16(off, entry.v, true);
      u8[off + 2] = entry.c[0];
      u8[off + 3] = entry.c[1];
      u8[off + 4] = entry.c[2];
      off += 6;
    }
    off = palStart + align4(pal.length * 6);
    if (hasEdgeGame) {
      const g = edges[0]!.gameOrigin!;
      dv.setInt32(off, g[0], true); off += 4;
      dv.setInt32(off, g[1], true); off += 4;
      dv.setInt32(off, g[2], true); off += 4;
    }
    for (let d = 0; d < 4; d++) {
      const e = edges[d]!;
      dv.setUint32(off, e.len, true); off += 4;
      dv.setUint32(off, e.at, true); off += 4;
      dv.setUint32(off, e.raise ? 1 : 0, true); off += 4;
      u8.set(new Uint8Array(e.vox.buffer, e.vox.byteOffset, e.vox.byteLength), off); off += align4(e.vox.byteLength);
      u8.set(new Uint8Array(e.inner.buffer, e.inner.byteOffset, e.inner.byteLength), off); off += align4(e.inner.byteLength);
      if (e.raise) {
        u8.set(new Uint8Array(e.raise.buffer, e.raise.byteOffset, e.raise.byteLength), off);
        off += align4(e.raise.byteLength);
      }
    }
  }
  return ab;
};

const emptyI16 = new Int16Array(0);
const emptyU16 = new Uint16Array(0);
const emptyU8 = new Uint8Array(0);

/** 把单个区段的独立 ArrayBuffer 零拷贝视图解码回 CachedSectionPayload；格式损坏返回 null */
export const decodeCachedSection = (ab: ArrayBuffer): CachedSectionPayload | null => {
  if (ab.byteLength < 8) return null;
  const dv = new DataView(ab);
  if (dv.getUint32(0, true) !== MAGIC) return null;
  const flags = dv.getUint32(4, true);
  if (flags & FLAG_EMPTY) return { V: null, mesh: null, edges: null };

  const hasGame = (flags & FLAG_GAME) !== 0;
  const hasEdges = (flags & FLAG_EDGES) !== 0;
  const hasEdgeGame = (flags & FLAG_EDGE_GAME) !== 0;
  let off = 8;
  if (off + 36 + (hasGame ? 12 : 0) > ab.byteLength) return null;

  const origin: [number, number, number] = [dv.getFloat64(off, true), dv.getFloat64(off + 8, true), dv.getFloat64(off + 16, true)];
  const cell = dv.getFloat64(off + 24, true);
  const nz = dv.getUint32(off + 32, true);
  off += 36;
  const V: CachedSectionMeta = { origin, cell, nz };

  let game: [number, number, number] | undefined;
  if (hasGame) {
    game = [dv.getInt32(off, true), dv.getInt32(off + 4, true), dv.getInt32(off + 8, true)];
    off += 12;
  }

  const groups: FaceGroup[] = [];
  let faceCount = 0;
  for (let g = 0; g < groupKeys.length; g++) {
    if (off + 4 + segmentLen * 4 > ab.byteLength) return null;
    const header = dv.getUint32(off, true); off += 4;
    const perFace = !!(header & 0x80000000);
    const n = header & 0x7fffffff;
    const segment: number[] = new Array(segmentLen);
    for (let s = 0; s < segmentLen; s++) {
      segment[s] = dv.getUint32(off, true);
      off += 4;
    }
    if (n > 0) {
      const count = n * (perFace ? 4 : 16);
      if (off + n * (perFace ? 52 : 88) > ab.byteLength) return null;
      const pos = new Int16Array(ab, off, n * 12); off += n * 24;
      const uv = new Int16Array(ab, off, n * 8); off += n * 16;
      const tex = new Uint16Array(ab, off, count); off += count * 2;
      const col = new Uint8Array(ab, off, count); off += count;
      groups.push({ n, pos, uv, tex, col, segment, ...(perFace ? { perFace: true } : {}) });
      faceCount += n;
    } else {
      groups.push({ n: 0, pos: emptyI16, uv: emptyI16, tex: emptyU16, col: emptyU8, segment });
    }
  }

  const mesh: SectionMesh = {
    实心: groups[0]!,
    镂空: groups[1]!,
    实心树叶: groups[2]!,
    水: groups[3]!,
    花草: groups[4]!,
    半透明: groups[5]!,
    shadowPlanes: groups[6]!,
    faceCount,
    ...(game ? { game } : {}),
  };

  let edges: EdgeStrip[] | null = null;
  if (hasEdges) {
    if (off + 4 > ab.byteLength) return null;
    const palLen = dv.getUint32(off, true); off += 4;
    const palBytes = align4(palLen * 6);
    if (off + palBytes + (hasEdgeGame ? 12 : 0) > ab.byteLength) return null;
    const u8 = new Uint8Array(ab);
    const palette: PaletteEntry[] = new Array(palLen);
    const palStart = off;
    for (let i = 0; i < palLen; i++) {
      palette[i] = { v: dv.getUint16(off, true), c: [u8[off + 2]!, u8[off + 3]!, u8[off + 4]!] };
      off += 6;
    }
    off = palStart + palBytes;
    let gameOrigin: [number, number, number] | undefined;
    if (hasEdgeGame) {
      gameOrigin = [dv.getInt32(off, true), dv.getInt32(off + 4, true), dv.getInt32(off + 8, true)];
      off += 12;
    }
    edges = [];
    for (let d = 0; d < 4; d++) {
      if (off + 12 > ab.byteLength) return null;
      const len = dv.getUint32(off, true);
      const at = dv.getUint32(off + 4, true);
      const hasRaise = dv.getUint32(off + 8, true) !== 0;
      off += 12;
      const cells = len * nz;
      const voxBytes = align4(cells * 2);
      const raiseBytes = hasRaise ? align4(len) : 0;
      if (off + voxBytes * 2 + raiseBytes > ab.byteLength) return null;
      const vox = new Uint16Array(ab, off, cells); off += voxBytes;
      const inner = new Uint16Array(ab, off, cells); off += voxBytes;
      const raise = hasRaise ? new Uint8Array(ab, off, len) : null;
      if (hasRaise) off += raiseBytes;
      edges.push({ origin, cell, nz, len, at, palette, vox, inner, raise, ...(gameOrigin ? { gameOrigin } : {}) });
    }
  }

  return { V, mesh, edges };
};
