// 段清单：进成片的段按剪辑顺序排，anim film、注册.tsx 都读它（唯一顺序表）。纯数据。
// 段键是永久身份（<章>-<段名>），目录名、Composition id、母版缓存都用它；核对段（键以 核对- 开头）放 核对/，不进章节编号。
import type { ManifestEntry } from '@engine/段/清单条目.ts';
import { manifestTools } from '@engine/段/清单工具.ts';
export type { ManifestEntry };

export const manifest: readonly ManifestEntry[] = [
  { key: '核对-画风', 章: '核对' },
  { key: '核对-角色', 章: '核对' },
  { key: '核对-血肉', 章: '核对' },
  { key: '核对-生物', 章: '核对' },
  { key: '核对-冰雪', 章: '核对' },
  { key: '1-踏入血土', 章: 1 },
  { key: '2-血潮围猎', 章: 2 },
  { key: '3-双果', 章: 3 },
  { key: '4-风暴巨像', 章: 4 },
  { key: '5-葬雪成山', 章: 5 },
];

export const { segDir, segmentName, segmentCode } = manifestTools(manifest);
