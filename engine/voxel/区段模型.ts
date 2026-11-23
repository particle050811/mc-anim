// 每包一张模型，和块文件一起进入目录指纹，不把训练结果编进解码器（改表只让使用该包的段过期）。
// 模型.bin：小端 u32[魔数 MCQM, 表格式 1, 类数, 状态跨度]，然后 u8 类[跨度]、u16 初值[类数×1371]、u16 权重[类数×跨度]。
// 类数 1、跨度 0 是 16 字节的中性表：初值 1024、未见状态权重 1。小包不必承担完整训练表的固定成本。
export type SectionModel = { classes: number; stride: number; map: Uint8Array; init: Uint16Array; weights: Uint16Array };
export const sectionFormatVersion = 5;
// 格式 6 = 格式 5 + 区段可以带海底层（区段包.ts 文件头「海底层」）：只有带海底层的包（主世界底包，世界声明 farView.coarseSeabed）写 6，别的包照旧写 5。
// 读的一边 5、6 都认；格式 5 的区段没有这层，网格照旧画格子顶。
export const seabedFormatVersion = 6;
export const isReadableFormat = (version: number) => version === sectionFormatVersion || version === seabedFormatVersion;
export const modelFileName = '模型.bin';
const magic = 0x4d51434d;
export const defaultModel = (): SectionModel => ({ classes: 1, stride: 0, map: new Uint8Array(65536), init: new Uint16Array(1371).fill(1024), weights: new Uint16Array(0) });

export const readModel = (b: Uint8Array): SectionModel => {
  const corruptError = () => new Error('地形模型表损坏或格式不对：anim assets pull，或 anim check --deep 核对地形包');
  if (b.length < 16) throw corruptError();
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const classes = v.getUint32(8, true), stride = v.getUint32(12, true);
  if (v.getUint32(0, true) !== magic || v.getUint32(4, true) !== 1) throw corruptError();
  if (classes === 1 && stride === 0 && b.length === 16) return defaultModel();
  if (classes !== 32 || stride < 1 || stride > 65536 || b.length !== 16 + stride + 2 * classes * (1371 + stride)) throw corruptError();
  const map = new Uint8Array(65536).fill(classes - 1);
  map.set(b.subarray(16, 16 + stride));
  if (map.some((c) => c >= classes)) throw corruptError();
  let off = 16 + stride;
  const u16 = (n: number) => {
    const a = new Uint16Array(n);
    for (let i = 0; i < n; i++) a[i] = v.getUint16(off + 2 * i, true);
    off += 2 * n;
    return a;
  };
  const init = u16(classes * 1371), weights = u16(classes * stride);
  if (init.some((p) => p < 15 || p > 2033) || weights.some((p) => !p)) throw corruptError();
  return { classes, stride, map, init, weights };
};

export const modelBytes = (m: SectionModel): Uint8Array => {
  const isNeutral = m.classes === 1 && m.stride === 0;
  const b = new Uint8Array(isNeutral ? 16 : 16 + m.stride + m.init.byteLength + m.weights.byteLength), v = new DataView(b.buffer);
  [magic, 1, m.classes, m.stride].forEach((n, i) => v.setUint32(i * 4, n, true));
  if (!isNeutral) {
    b.set(m.map.subarray(0, m.stride), 16);
    let off = 16 + m.stride;
    for (const a of [m.init, m.weights]) for (const n of a) { v.setUint16(off, n, true); off += 2; }
  }
  return b;
};
