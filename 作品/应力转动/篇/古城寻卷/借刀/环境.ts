// 古城借刀的环境交互：各段戏里的 env（段内动作秒）换成故事秒，配环境交互计划（库/特效/环境交互计划.ts）的一包包 EnvFx，并成全场一包。
// 碎格的事件（breaks）交给 崩碎.ts 并进崩碎计划；烟尘、裂纹贴花、扭曲、震屏画面按故事秒接（同打中：打击停顿里照走）。纯函数。
import { shockEndSec, type Shock } from '@库/特效/冲击扭曲状态.ts';
import { footstepsFx, groundSmash, heavyLanding, mergeEnvFx, wallImpact, type EnvFx } from '@库/特效/环境交互计划.ts';
import { impactDurationSec, type Impact } from '@库/特效/震屏.ts';
import { segmentPlan, type SegKey } from './时钟.ts';
import { beats, storyOf } from './戏/全场.ts';
import type { EnvDef } from './戏/类型.ts';
import type { V3 } from '@engine/core/坐标.ts';

const fxOf = (seg: SegKey, e: EnvDef): EnvFx => {
  const sec = storyOf(seg, e.t);
  switch (e.kind) {
    case 'landing':
      return heavyLanding({ sec, at: e.at, strength: e.strength, crater: e.crater, seed: e.seed });
    case 'steps':
      return footstepsFx({ steps: e.steps.map((s) => ({ sec: storyOf(seg, s.t), at: s.at, dir: s.dir })), strong: e.strong, seed: e.seed });
    case 'wall':
      return wallImpact({ sec, at: e.at, normal: e.normal, velocity: e.velocity, width: e.width, height: e.height, penetrate: e.penetrate, depth: e.depth, crater: e.crater, seed: e.seed, clip: e.clip });
    case 'smash':
      return groundSmash({ sec, at: e.at, radius: e.radius, strength: e.strength, seed: e.seed });
  }
};

export const allEnvFx: EnvFx = mergeEnvFx(...segmentPlan.flatMap((s) => (beats[s.key].env ?? []).map((e) => fxOf(s.key, e))));

// 给声音：落地、砸地、撞墙配打中那套分层预设（力度按 strength，撞墙按撞上的速度折），踩地每一步放一声原版脚步
export type EnvImpact = { kind: 'landing' | 'smash' | 'wall'; story: number; at: V3; strength: number };
export const envImpacts: readonly EnvImpact[] = segmentPlan
  .flatMap((s) =>
    (beats[s.key].env ?? []).flatMap((e): EnvImpact[] =>
      e.kind === 'steps' ? [] : [{ kind: e.kind, story: storyOf(s.key, e.t), at: e.at, strength: e.kind === 'wall' ? Math.hypot(...e.velocity) / 12 : (e.strength ?? 1) }],
    ),
  )
  .sort((x, y) => x.story - y.story);
export const envFootsteps: readonly { story: number; at: V3; strong: boolean; warden: boolean }[] = segmentPlan
  .flatMap((s) => (beats[s.key].env ?? []).flatMap((e) => (e.kind === 'steps' ? e.steps.map((st) => ({ story: storyOf(s.key, st.t), at: st.at, strong: e.strong ?? false, warden: e.by === '监守者' })) : [])))
  .sort((x, y) => x.story - y.story);

/** 故事秒 t 还在演的扭曲、震屏（提前 1 帧取，同 hitFxAt） */
export const envShocksAt = (t: number): Shock[] => allEnvFx.shocks.filter((s) => s.sec <= t + 1 / 120 && t < shockEndSec(s));
export const envImpactsAt = (t: number): Impact[] => allEnvFx.impacts.filter((m) => m.sec <= t + 1 / 120 && t < m.sec + impactDurationSec(m));
