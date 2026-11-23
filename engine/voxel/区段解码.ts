// 格式 4、5（编码同格式 3，区段每边 66 列；格式 5 只换了块文件的容器）：每包一个模型，在每个线程各有一个 WASM 实例；区段之间只复用内存，不复用概率，Range 顺序不影响结果。
// 格式 3 的冻结解码器在 pipeline/世界/烘焙/格式3解码.ts，只给转码用。
// 格式 6 的海底层（engine/voxel/区段包.ts「海底层」）不进 WASM：先从区段末尾切下来，用这里的 decodeSeabed 解（JS，几千个数）。
import { wasmBase64 } from './区段解码器.生成.ts';
import { paddedSectionCols } from './区段.ts';
import type { SectionModel } from './区段模型.ts';
import type { SectionData } from './区段包.ts';
import { base64Bytes } from '../core/base64.ts';

const columnCount = paddedSectionCols * paddedSectionCols; // 要和 wasm/区段解码.ts 的 sectionSide 一致

export const sectionHeaderLength = 6;
type DecodeFn = (inPtr: number, inLength: number, tablePtr: number, workPtr: number, treeOff: number, cm: number, runOffset: number, countsOffset: number, idsOffset: number, runLengthsPtr: number, nz: number, paletteSize: number, L: number, pal: number, map: number, weights: number, scratch: number, classes: number, stride: number) => number;
type SectionDecoder = (raw: Uint8Array, id: { L: number; i: number; j: number }) => SectionData;
let wasmModule: WebAssembly.Module | undefined;
const decoderCache = new WeakMap<SectionModel, SectionDecoder>();

/**
 * 海底层的解码半边，编码半边是 pipeline/世界/烘焙/区段编码.ts 的 encodeSeabed，两边逐条对应。区间编码同 wasm/区段解码.ts（LZMA 那一种），
 * 流正好读完才算对（截断、错位都报错）。返回 列数 个 0～15，null = 流坏了
 */
export const decodeSeabed = (raw: Uint8Array, side: number): Uint8Array | null => {
  let at = 0, range = 0xffffffff, code = 0;
  const byte = () => {
    const b = at < raw.length ? raw[at]! : 0;
    at++;
    return b;
  };
  for (let i = 0; i < 4; i++) code = ((code << 8) | byte()) >>> 0;
  const bit = (ps: Uint16Array, i: number) => {
    const p = ps[i]!, bound = (range >>> 11) * p;
    let o: number;
    if (code < bound) { range = bound; ps[i] = p + ((2048 - p) >> 4); o = 0; }
    else { code -= bound; range -= bound; ps[i] = p - (p >> 4); o = 1; }
    while (range < 0x1000000) { code = ((code << 8) | byte()) >>> 0; range = (range * 256) >>> 0; }
    return o;
  };
  const same = new Uint16Array(4).fill(1024), above = new Uint16Array(2).fill(1024), tree = new Uint16Array(32).fill(1024);
  const out = new Uint8Array(side * side);
  for (let c = 0; c < out.length; c++) {
    const x = c % side, a = x ? out[c - 1]! : c >= side ? out[c - side]! : 0, b = c >= side ? out[c - side]! : a, nonzero = a ? 1 : 0;
    if (bit(same, nonzero + (b === a ? 2 : 0))) { out[c] = a; continue; }
    if (b !== a && bit(above, nonzero)) { out[c] = b; continue; }
    let node = 1;
    for (let n = 0; n < 4; n++) node = node * 2 + bit(tree, nonzero * 16 + node);
    out[c] = node - 16;
  }
  return at === raw.length ? out : null;
};

const createDecoder = (m: SectionModel): SectionDecoder => {
  wasmModule ??= new WebAssembly.Module(base64Bytes(wasmBase64));
  const { decodeSection: decode, memory } = new WebAssembly.Instance(wasmModule).exports as { decodeSection: DecodeFn; memory: WebAssembly.Memory };
  const align = (x: number) => (x + 7) & ~7;
  const T = 65536, W = align(T + m.init.byteLength), M = align(W + m.init.byteLength), F = align(M + 65536), D = align(F + m.weights.byteLength);
  const grow = (end: number) => { if (memory.buffer.byteLength < end) memory.grow(Math.ceil((end - memory.buffer.byteLength) / 65536)); };
  grow(D);
  new Uint16Array(memory.buffer, T, m.init.length).set(m.init);
  new Uint8Array(memory.buffer, M, 65536).set(m.map);
  new Uint16Array(memory.buffer, F, m.weights.length).set(m.weights);
  return (raw, id) => {
    const unreadableError = () => new Error(`区段 ${id.L}/${id.i}/${id.j} 只有 ${raw.length} 字节，读不出`);
    if (raw.length < 6) throw unreadableError();
    const dv = new DataView(raw.buffer, raw.byteOffset, raw.byteLength), nzField = dv.getUint16(0, true), nz = nzField & 0x7fff, kBottom = dv.getInt16(2, true), P = dv.getUint16(4, true);
    let seabed: Uint8Array | undefined;
    if (nzField & 0x8000) {
      // 带海底层（格式 6）：末尾 u32 是海底层的字节数，海底层在它前面
      const seabedLen = raw.length >= 10 ? dv.getUint32(raw.length - 4, true) : -1;
      if (seabedLen < 0 || raw.length - 4 - seabedLen < 6 + P * 4) throw unreadableError();
      const decoded = decodeSeabed(raw.subarray(raw.length - 4 - seabedLen, raw.length - 4), paddedSectionCols);
      if (!decoded) throw new Error(`区段 ${id.L}/${id.i}/${id.j} 的海底层坏了：anim check --deep 核对地形包`);
      seabed = decoded;
      raw = raw.subarray(0, raw.length - 4 - seabedLen);
    }
    const h = 6 + P * 4, len = raw.length - h;
    if (!P || len < 4) throw unreadableError();
    const n = 1 << Math.max(1, Math.ceil(Math.log2(P))), tree = D, scratch = tree + m.classes * n * 2;
    const input = align(scratch + 8 * n + P), cm = align(input + raw.length + 16), runs = cm + 2 * nz * columnCount, counts = runs + 2 * nz * columnCount, values = counts + 2 * columnCount, lengths = values + 2 * nz * columnCount;
    grow(lengths + 2 * nz * columnCount);
    const mem = new Uint8Array(memory.buffer);
    mem.set(raw, input);
    mem.fill(0, input + raw.length, input + raw.length + 16);
    const R = decode(input + h, len, T, W, tree, cm, runs, counts, values, lengths, nz, P, id.L, input + 6, M, F, scratch, m.classes, m.stride);
    if (R < 0) throw new Error(`区段 ${id.L}/${id.i}/${id.j} 的编码流坏了（${len} 字节没有正好读完）：anim check --deep 核对地形包`);
    const ab = new ArrayBuffer((2 * P + columnCount + 2 * R) * 2), palette = new Uint16Array(ab, 0, 2 * P), runCounts = new Uint16Array(ab, 4 * P, columnCount), paletteIndex = new Uint16Array(ab, 4 * P + 2 * columnCount, R), runLengths = new Uint16Array(ab, 4 * P + 2 * columnCount + 2 * R, R);
    new Uint8Array(ab, 0, 4 * P).set(raw.subarray(6, h));
    runCounts.set(new Uint16Array(memory.buffer, counts, columnCount));
    paletteIndex.set(new Uint16Array(memory.buffer, values, R));
    runLengths.set(new Uint16Array(memory.buffer, lengths, R));
    return { ...id, kBottom, nz, palette, runCounts, paletteIndex, runLengths, ...(seabed ? { seabed } : {}) };
  };
};

/** 返回的四个数组同一块缓冲，可直接转交给主线程；模型必须来自正在读的包，不能偷偷退回全局表。 */
export const decodeSection = (raw: Uint8Array, id: { L: number; i: number; j: number }, sectionModel: SectionModel): SectionData => {
  let decoder = decoderCache.get(sectionModel);
  if (!decoder) { decoder = createDecoder(sectionModel); decoderCache.set(sectionModel, decoder); }
  return decoder(raw, id);
};
