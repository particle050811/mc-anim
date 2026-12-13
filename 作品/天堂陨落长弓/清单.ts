// 段清单：进成片的段按剪辑顺序排，anim film、注册.tsx 都读它（唯一顺序表）。纯数据。
// 段键是永久身份（<章>-<段名>），目录名、Composition id、母版缓存都用它；核对段（键以 核对- 开头）放 核对/，不进章节编号。
import type { ManifestEntry } from '@engine/段/清单条目.ts';
import { manifestTools } from '@engine/段/清单工具.ts';
export type { ManifestEntry };

export const manifest: readonly ManifestEntry[] = [
  { key: '核对-天陨卡点', 章: '核对' },
  { key: '1-无尽锻造', 章: 1 },
  { key: '1-星之魔女', 章: 1 },
  { key: '1-击穿血月', 章: 1 },
  { key: '1-下界燃烧', 章: 1 },
  { key: '1-末地沸腾', 章: 1 },
  { key: '1-外岛坠星', 章: 1 },
  { key: '1-天堂陨落', 章: 1 },
  { key: '1-重见天日', 章: 1 },
];

export const { segDir, segmentName, segmentCode } = manifestTools(manifest);
