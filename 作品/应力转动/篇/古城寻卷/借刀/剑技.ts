// 古城借刀的拔刀剑剑技：各段戏里的 swordArts（段内动作秒）把起始时刻换成故事秒，并成全场一份（库/特效/拔刀剑剑技/剑技.ts）。
// 月牙、闪光、幻影剑、次元斩的球、屏幕碎裂、灯都按故事秒画：打击停顿里照走，次元斩乙「咔」那两帧反色不会跟着停顿定住。纯函数。
import { shockEndSec, type Shock } from '@库/特效/冲击扭曲状态.ts';
import { swordArtBreaks, swordArtEvents, swordArtShocks, type SwordArt } from '@库/特效/拔刀剑剑技/剑技.ts';
import { segmentPlan, type SegKey } from './时钟.ts';
import { beats, storyOf } from './戏/全场.ts';

const toStory = (seg: SegKey, a: SwordArt): SwordArt => {
  switch (a.kind) {
    case 'arc':
      return { ...a, arc: { ...a.arc, sec: storyOf(seg, a.arc.sec) } };
    case 'rapid':
      return { ...a, rapid: { ...a.rapid, sec: storyOf(seg, a.rapid.sec) } };
    case 'swords':
      return { ...a, swords: { ...a.swords, sec: storyOf(seg, a.swords.sec) } };
    case 'jc':
      return { ...a, jc: { ...a.jc, sec: storyOf(seg, a.jc.sec) } };
    case 'drive':
      throw new Error(`段 ${seg} 用了刀气切墙：它要另算一份崩碎计划（planDriveCut），借刀的全场崩碎计划还没接`);
  }
};

// 按需惰性求值并缓存：声音.ts 在开页阶段只静态引用本模块，渲染其他段时不提前算崩碎/事件/冲击波表
let cachedSwordArts: readonly SwordArt[] | undefined;
let cachedBreakEvents: ReturnType<typeof swordArtBreaks> | undefined;
let cachedEvents: ReturnType<typeof swordArtEvents> | undefined;
let cachedShocks: readonly Shock[] | undefined;

export const getAllSwordArts = (): readonly SwordArt[] => (cachedSwordArts ??= segmentPlan.flatMap((s) => (beats[s.key].swordArts ?? []).map((a) => toStory(s.key, a))));
/** 碎方块事件（迅冲斩一路撞碎、次元斩炸坑），崩碎.ts 并进全场那份计划 */
export const getSwordArtBreakEvents = () => (cachedBreakEvents ??= swordArtBreaks(getAllSwordArts()));
/** 出手、打中、炸开的时刻（给声音对点） */
export const getAllSwordArtEvents = () => (cachedEvents ??= swordArtEvents(getAllSwordArts()));
/** 故事秒 t 还在演的扭曲（提前 1 帧取，同 hitFxAt） */
export const swordArtShocksAt = (t: number): Shock[] => (cachedShocks ??= swordArtShocks(getAllSwordArts())).filter((s) => s.sec <= t + 1 / 120 && t < shockEndSec(s));
