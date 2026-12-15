// 只在本次烘焙的 Node 进程和它的定稿工人间共享。外部包没有这份表，不解析 V8 数据。
// 块索引里留一个字节的占位，区段顺序不变。装不下的区段仍用原中性表编码，成品始终按正常流程压缩和回读。
import { serialize, deserialize } from 'node:v8';
import { constants, zstdCompressSync, zstdDecompressSync } from 'node:zlib';
import { padRing, type SectionData } from '../../../engine/voxel/区段数据.ts';
import { sectionKey } from '../../../engine/voxel/区段.ts';

export type TrainingSections = ReadonlyMap<string, Uint8Array>;

// 主体是 16 位行程，按奇偶位拆开能让大量相同的高字节相邻。V8 的头尾也照同样的可逆排列走。
const permute = (data: Uint8Array, unpack: boolean) => {
  const out = Buffer.allocUnsafe(data.length), n = data.length >>> 1;
  if (unpack) {
    for (let i = 0; i < n; i++) { out[2 * i] = data[i]!; out[2 * i + 1] = data[n + i]!; }
  } else {
    for (let i = 0; i < n; i++) { out[i] = data[2 * i]!; out[n + i] = data[2 * i + 1]!; }
  }
  if (data.length % 2) out[2 * n] = data[2 * n]!;
  return out;
};

export class TrainingStore {
  readonly sections = new Map<string, Uint8Array>();
  private remaining: number;
  // 体积按全部工人共用的一份算。还要限条数，避免稀疏地图里大量小段的索引占满每个工人。
  constructor(limit = 192 * 1024 * 1024) {
    this.remaining = limit;
  }

  save(d: SectionData) {
    if (!this.remaining || this.sections.size >= 8192) return false;
    // runCounts、paletteIndex、runLengths 是下一段会复用的视图，须在这里写完。
    const bytes = zstdCompressSync(permute(serialize(d), false), {
      params: { [constants.ZSTD_c_compressionLevel]: 1, [constants.ZSTD_c_checksumFlag]: 1 },
    });
    if (bytes.length > this.remaining) {
      this.remaining = 0;
      return false;
    }
    const shared = new Uint8Array(new SharedArrayBuffer(bytes.length));
    shared.set(bytes);
    this.sections.set(sectionKey(d), shared);
    this.remaining -= bytes.length;
    return true;
  }
}

export const loadTrainingSection = (raw: Uint8Array): SectionData =>
  padRing(deserialize(permute(zstdDecompressSync(raw), true)) as SectionData);
