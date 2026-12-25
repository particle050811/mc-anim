// 段清单：进成片的段按剪辑顺序排，anim film、注册.tsx 都读它（唯一顺序表）。纯数据。
// 段键是永久身份（<章>-<段名>），目录名、Composition id、母版缓存都用它；核对段（键以 核对- 开头）放 核对/，不进章节编号。
import type { ManifestEntry } from '@engine/段/清单条目.ts';
import { manifestTools } from '@engine/段/清单工具.ts';
export type { ManifestEntry };

export const manifest: readonly ManifestEntry[] = [
  { key: '核对-起步', 章: '核对' },
  { key: '核对-基地', 章: '核对' },
  { key: '核对-双刀', 章: '核对' },
  { key: '核对-战场', 章: '核对' },
  { key: '核对-酒狐动作', 章: '核对' },
  { key: '核对-柱群', 章: '核对' },
  { key: '核对-亚波伦招式', 章: '核对' },
  { key: '1-交手', 章: 1 },
  { key: '2-双刀', 章: 2 },
  { key: '3-看穿', 章: 3 },
  { key: '4-合成', 章: 4 },
  { key: '5-锻刀', 章: 5 },
  { key: '6-蓄势', 章: 6 },
  { key: '7-世界斩', 章: 7 },
  { key: '8-结算', 章: 8 },
  { key: '核对-特效', 章: '核对' },
  { key: '核对-裂缝', 章: '核对' },
  { key: '核对-抽刀', 章: '核对' },
  { key: '核对-开头酒狐', 章: '核对' },
  { key: '核对-开头亚波伦', 章: '核对' },
  { key: '核对-封面', 章: '核对' },
];

export const { segDir, segmentName, segmentCode } = manifestTools(manifest);
