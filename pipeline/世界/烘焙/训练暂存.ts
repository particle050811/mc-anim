// 一次烘焙里把写好的行程交给训练和定稿工人。保留块的索引和物理顺序，只替换临时目录里的区段载荷。
// 仅进程和本次启动的同版 Node 工人之间使用，正式包始终走区段编码和逐段回读。读外部包不探测这种载荷。
import { serialize, deserialize } from 'node:v8';
import { constants, zstdCompressSync, zstdDecompressSync } from 'node:zlib';
import { padRing, type SectionData } from '../../../engine/voxel/区段数据.ts';

// 输入里的 runCounts、paletteIndex、runLengths 是会在下一段复用的视图，须在这里写完。
export const storeTrainingSection = (d: SectionData) => zstdCompressSync(serialize(d), {
  params: { [constants.ZSTD_c_compressionLevel]: 1, [constants.ZSTD_c_checksumFlag]: 1 },
});
export const loadTrainingSection = (raw: Uint8Array): SectionData =>
  padRing(deserialize(zstdDecompressSync(raw)) as SectionData);
