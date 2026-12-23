// 亚波伦身上那层护甲，这一刻亮成什么样 `armorAt`：把全场的柱子、打中、她在哪、镜头几时切交给 特效/护甲项.ts 推，这里不写一个小节数。纯数据。
import type { V3 } from '@engine/core/坐标.ts';
import { smoothstep01 } from '@engine/core/数学.ts';
import { planArmor } from '../../特效/护甲项.ts';
import { apollyonAt, apollyonGone, blows, foxAt, herFaces, pillars, shots } from './全场.ts';
import { starts } from './戏/交接.ts';
import { footLink } from './戏/看穿.ts';
import { slashAt } from './戏/世界斩.ts';
import { spellSec } from './戏/蓄势.ts';
import { axes, chest, mix } from './戏/小工具.ts';

/** 她低头往脚底下瞥的那几下：几时起、几时抬眼 */
const glances = herFaces.flatMap((k, i) => (k.face === 'down' ? [[k.t, herFaces[i + 1]?.t ?? k.t + 0.6] as const] : []));
const glancing = (t: number) => glances.reduce((v, [from, to]) => Math.max(v, smoothstep01((t - from) / 0.15) * (1 - smoothstep01((t - to) / 0.25))), 0);
/** 「看穿」的镜头找到她脚边、脚底那条线露头的时刻 */
const foundAt = (() => { let t = starts.reveal; while (t < starts.order && footLink(t) <= 0) t += 1 / 60; return t; })();
const slashed = slashAt + 0.03;

export const armorAt = planArmor({
  pillars, blows, gone: apollyonGone, shotStarts: shots.map((s) => s.from), her: apollyonAt,
  contactAt: (t) => chest(mix(apollyonAt(t), foxAt(t), 0.18), 1.15),
  boots: (t) => Math.max(0.3 * glancing(t), 0.35 * footLink(t)),
  clock: spellSec, steadyAt: foundAt,
  // 刀从酒狐那边竖着劈过来，断面就过她身子正中
  slash: { sec: slashed, at: chest(apollyonAt(slashed)), normal: axes(foxAt(slashed), apollyonAt(slashed))[1] as V3 },
});
