// 打过以后地上留下的东西：烧焦、结霜、刀划过、花瓣被扫开一片、重东西砸下来的坑。纯数据，画在 地痕.tsx。
// 基岩打不坏（只有世界斩劈得开），所以坑只是表皮砸裂、碎渣崩开，站人的高度不变。
import type { V3 } from '@engine/core/坐标.ts';
import { fallSec, type Pillar } from './柱群项.ts';

export type GroundMark = {
  /** 几时留下的（场里的秒）、在哪；刀痕是中点 */
  sec: number;
  at: V3;
  /** scorch 焦痕带余火、frost 冰霜、slash 刀痕（烧红的，慢慢暗下去）、sweep 花瓣被扫开、crater 砸坑（裂开、边缘发红、崩一圈碎渣） */
  kind: 'scorch' | 'frost' | 'slash' | 'sweep' | 'crater';
  /** 半径；刀痕是长度（格） */
  size: number;
  /** 刀痕往哪边、扫开往哪边 */
  dir?: V3;
  /** 留多久（秒），不给就一直在 */
  hold?: number;
  seed?: number;
};

/** 黑曜石柱自己留下的坑：顶出来时脚下裂一圈，倒下来的那截砸在哪、哪儿一个坑 */
export const pillarMarks = (items: readonly Pillar[]): GroundMark[] => items.flatMap((p) => {
  const style = p.style ?? 'burst', d = p.breakDir ?? [1, 0, 0], side = [-d[1], d[0]] as const, down = (p.breakAt ?? 0) + fallSec[style];
  const pit = (sec: number, x: number, y: number, size: number, k: number): GroundMark => ({ sec, at: [p.at[0] + x, p.at[1] + y, p.at[2]], kind: 'crater', size, seed: p.seed * 10 + k });
  const fell: Record<typeof style, GroundMark[]> = {
    slice: [pit(down, d[0] * 1.7, d[1] * 1.7, 1.3, 1)], burst: [pit(down, 0, 0, 1.6, 1)], pierce: [pit(down, -d[0] * 1.2, -d[1] * 1.2, 1.25, 1)],
    topple: [pit(down, d[0] * 2.2, d[1] * 2.2, 1.45, 1)], split: [1, -1].map((s) => pit(down, side[0] * 1.6 * s, side[1] * 1.6 * s, 1.1, 2 + s)), dice: [pit(down, d[0] * 0.9, d[1] * 0.9, 1.2, 1)],
  };
  return [pit(p.riseAt, 0, 0, 0.95, 0), ...(p.breakAt === undefined ? [] : fell[style])];
});
