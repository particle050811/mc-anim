// 古城借刀的监守者音爆：戏里每一记（BoomDef，全场.ts 换成了故事秒）配一份音爆过程计划（库/特效/监守者音爆过程计划.ts：蓄力、出手、一串环飞过去、打中）。
// 被打断的（BoomDef.cut）到打断那一刻为止。纯函数，画面、声音都读这里。
import { sonicBoomFx, type SonicBoomFxPlan } from '@库/特效/监守者音爆过程计划.ts';
import { allBooms } from './戏/全场.ts';

export type BoomFx = { boom: (typeof allBooms)[number]; plan: SonicBoomFxPlan; end: number };
let cachedBoomFx: readonly BoomFx[] | undefined;
export const getAllBoomFx = (): readonly BoomFx[] =>
  (cachedBoomFx ??= allBooms.map((b) => {
    const plan = sonicBoomFx({ origin: b.origin, target: b.target, chargeStartSec: b.story, fireSec: b.fireStory, seed: b.seed, ...(b.overshoot !== undefined ? { overshoot: b.overshoot } : {}), ...(b.trench !== undefined ? { trench: b.trench } : {}), ...(b.chargeRadius !== undefined ? { chargeRadius: b.chargeRadius } : {}), ...(b.tier !== undefined ? { tier: b.tier } : {}) });
    return { boom: b, plan, end: b.cutStory ?? plan.endSec };
  }));
/** 故事秒 t 还在演的音爆 */
export const boomFxAt = (t: number) => getAllBoomFx().filter((f) => t >= f.plan.chargeStartSec - 1 / 120 && t < f.end);
