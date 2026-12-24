// 亚波伦身上那层护甲，这一刻亮成什么样 `armorAt`：把全场的柱子、打中、她在哪、镜头几时切交给 特效/护甲项.ts 推，这里不写一个小节数。纯数据。
import type { V3 } from '@engine/core/坐标.ts';
import { smoothstep01 } from '@engine/core/数学.ts';
import type { HerFace } from '../../角色/亚波伦表情.ts';
import { planArmor } from '../../特效/护甲项.ts';
import { apollyonAt, apollyonGone, blows, foxAt, herFaces, pillars, shots, stillSec } from './全场.ts';
import { starts } from './戏/交接.ts';
import { bootPulse, footLink } from './戏/看穿.ts';
import { armorCut } from './戏/世界斩.ts';
import { herBoots, startleAt } from './戏/蓄势.ts';
import { axes, chest, mix } from './戏/小工具.ts';

/** 她摆着某个表情的那几段（0～1，两头各缓一下） */
const wearing = (face: HerFace) => {
  const spans = herFaces.flatMap((k, i) => (k.face === face ? [[k.t, herFaces[i + 1]?.t ?? k.t + 0.6] as const] : []));
  return (t: number) => spans.reduce((v, [from, to]) => Math.max(v, smoothstep01((t - from) / 0.15) * (1 - smoothstep01((t - to) / 0.25))), 0);
};
const lookingDown = wearing('down'), grinning = wearing('grin');
/** 「看穿」的镜头找到她脚边、脚底那条线露头的时刻 */
const foundAt = (() => { let t = starts.reveal; while (t < starts.order && footLink(t) <= 0) t += 1 / 60; return t; })();

export const armorAt = planArmor({
  pillars, blows, gone: apollyonGone, shotStarts: shots.map((s) => s.from), her: apollyonAt,
  contactAt: (t) => chest(mix(apollyonAt(t), foxAt(t), 0.18), 1.15),
  boots: (t) => Math.max(0.3 * lookingDown(t), 0.35 * footLink(t), bootPulse(t), herBoots(t)),
  // 呲牙是这一镜的笑点，脸要最亮、最先看到：护甲收一半，退到后面（主 Agent 12-23 看样定）
  hush: (t) => 0.5 * grinning(t),
  // 她吓得蹦起来那一刻把地底那根的力气全抽上来，世界斩才有得剥
  refill: startleAt, clock: stillSec, steadyAt: foundAt,
  // 刀从酒狐那边竖着劈过来，断面就过她身子正中
  slash: { sec: armorCut, at: chest(apollyonAt(armorCut)), normal: axes(foxAt(armorCut), apollyonAt(armorCut))[1] as V3 },
});
