// 试看「光体」：给还没开光体的地点临时接上，或改已开地点的强，看开了是什么样（用户 11-17「其他的要不先看一下对比图片 我再决定开不开」「给我开一个连续的对比，我看一下什么档位合适」）。
// 没开试看返回 undefined，接的地方照原样：着色器、程序键、画面都不变。没给的参数照 base（各地点自己那套；不给 base 是强 1、米每级 1）。「强: 0」等于关。
import { trialParams } from '../core/试看.ts';
import type { LightVolumeParams } from './光体.ts';

type Trial = Partial<{ '强': number; '米每级': number }>;

export const trialLightVolume = (base: LightVolumeParams = { strength: 1 }): LightVolumeParams | undefined => {
  const t = trialParams<Trial>('光体');
  if (t === undefined) return undefined;
  return { strength: t['强'] ?? base.strength, metersPerLevel: t['米每级'] ?? base.metersPerLevel };
};
