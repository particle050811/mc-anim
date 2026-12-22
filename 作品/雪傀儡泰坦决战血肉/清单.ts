// 段清单：进成片的段按剪辑顺序排，anim film、注册.tsx 都读它（唯一顺序表）。纯数据。
// 段键是永久身份（<章>-<段名>），目录名、Composition id、母版缓存都用它；核对段（键以 核对- 开头）放 核对/，不进章节编号。
import type { ManifestEntry } from '@engine/段/清单条目.ts';
import { manifestTools } from '@engine/段/清单工具.ts';
export type { ManifestEntry };

export const manifest: readonly ManifestEntry[] = [
  { key: '核对-起步', 章: '核对' },
  { key: '核对-画风', 章: '核对' },
  { key: '核对-血肉', 章: '核对' },
  { key: '1-污染漫行', 章: 1 },
  { key: '2-绝境吞果', 章: 2 },
  { key: '3-暴雪破墙', 章: 3 },
  { key: '4-永冬封山', 章: 4 },
];

export const { segDir, segmentName, segmentCode } = manifestTools(manifest);
