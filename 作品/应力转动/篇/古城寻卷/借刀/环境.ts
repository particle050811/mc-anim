// 古城借刀的环境交互：各段戏里的 env（段内动作秒）换成故事秒，配环境交互计划（库/特效/环境交互计划.ts）的一包包 EnvFx，并成全场一包。
// 碎格的事件（breaks）交给 崩碎.ts 并进崩碎计划；烟尘、裂纹贴花、扭曲、震屏画面按故事秒接（同打中：打击停顿里照走）。纯函数。
import { shockEndSec, type Shock } from '@库/特效/冲击扭曲状态.ts';
import { footstepsFx, groundSmash, heavyLanding, mergeEnvFx, wallImpact, type EnvFx } from '@库/特效/环境交互计划.ts';
import { dustColors, dustJet, dustRing } from '@库/特效/烟尘计划.ts';
import { impactDurationSec, type Impact } from '@库/特效/震屏.ts';
import { segmentPlan, type SegKey } from './时钟.ts';
import { beats, storyOf } from './戏/全场.ts';
import type { EnvDef } from './戏/类型.ts';
import type { V3 } from '@engine/core/坐标.ts';

const fxOf = (seg: SegKey, e: EnvDef): EnvFx => {
  const sec = storyOf(seg, e.t);
  // 用户 12-04 批准（第 2 条全片推广）：古城借刀全片关闭 2D 黑条纹裂纹贴花（cracks 默认 false），
  // 地面冲击由 借刀/受压方块.ts 自动替换为 MC 风格连块受压倾斜方块与原版 destroy_stage 挖掘裂纹，撞墙由崩碎与 rimTilt 表现
  switch (e.kind) {
    case 'landing':
      return heavyLanding({ sec, at: e.at, strength: e.strength, crater: e.crater, tier: e.tier, cracks: e.cracks ?? false, seed: e.seed });
    case 'steps':
      return footstepsFx({ steps: e.steps.map((s) => ({ sec: storyOf(seg, s.t), at: s.at, dir: s.dir })), strong: e.strong, cracks: false, seed: e.seed });
    case 'wall':
      return wallImpact({ sec, at: e.at, normal: e.normal, velocity: e.velocity, width: e.width, height: e.height, penetrate: e.penetrate, depth: e.depth, crater: e.crater, tier: e.tier, cracks: e.cracks ?? false, seed: e.seed, clip: e.clip, ...(e.crack ? { crack: e.crack } : {}) });
    case 'smash':
      return groundSmash({ sec, at: e.at, radius: e.radius, strength: e.strength, tier: e.tier, cracks: e.cracks ?? false, seed: e.seed });
    case 'gust':
      return gustFx(sec, e.at, e.dir, e.strength ?? 1, e.seed);
  }
};

// 气浪贴地推出去：一圈尘贴地往外推、顺着 dir 喷一股尘，地上的碎渣朝 dir 吹起来（飞溅，不碎格）；没有裂纹、扭曲、震屏（那些跟着打中走）
const gustFx = (sec: number, at: V3, dir: V3, s: number, seed: number): EnvFx => {
  const d = Math.hypot(dir[0], dir[1]) || 1;
  const flat: V3 = [dir[0] / d, dir[1] / d, 0];
  const color = dustColors.deepslate;
  return {
    breaks: [{ kind: 'spray', sec, at, count: Math.round(30 + 40 * s), radius: 0.8 + 1.2 * s, ring: 0.2, spreadSpeed: 20, speed: 2.5 + 2 * s, cone: 0.9, size: [0.05, 0.15], kick: [flat[0] * (5 + 4 * s), flat[1] * (5 + 4 * s), 1.5], dust: 0, dustColor: color, seed: seed * 7 + 1 }],
    puffs: [
      ...dustRing({ sec, at, radius: 1.8 + 1.8 * s, height: 0.3 + 0.2 * s, count: Math.round(20 + 14 * s), color, floor: at[2], seed: seed * 7 + 3 }),
      ...dustJet({ sec, at: [at[0], at[1], at[2] + 0.25], dir: [flat[0], flat[1], 0.25], speed: 3 + 3 * s, count: Math.round(8 + 6 * s), cone: 0.7, size: 0.45 + 0.15 * s, life: 1.2, color, floor: at[2], seed: seed * 7 + 4 }),
    ],
    cracks: [],
    shocks: [],
    impacts: [],
  };
};

export const allEnvFx: EnvFx = mergeEnvFx(...segmentPlan.flatMap((s) => (beats[s.key].env ?? []).map((e) => fxOf(s.key, e))));

// 给声音：落地、砸地、撞墙配打中那套分层预设（力度按 strength，撞墙按撞上的速度折），踩地每一步放一声原版脚步
export type EnvImpact = { kind: 'landing' | 'smash' | 'wall'; story: number; at: V3; strength: number };
export const envImpacts: readonly EnvImpact[] = segmentPlan
  .flatMap((s) =>
    (beats[s.key].env ?? []).flatMap((e): EnvImpact[] =>
      e.kind === 'steps' || e.kind === 'gust' ? [] : [{ kind: e.kind, story: storyOf(s.key, e.t), at: e.at, strength: e.kind === 'wall' ? Math.hypot(...e.velocity) / 12 : (e.strength ?? 1) }],
    ),
  )
  .sort((x, y) => x.story - y.story);
export const envFootsteps: readonly { story: number; at: V3; strong: boolean; warden: boolean }[] = segmentPlan
  .flatMap((s) => (beats[s.key].env ?? []).flatMap((e) => (e.kind === 'steps' ? e.steps.map((st) => ({ story: storyOf(s.key, st.t), at: st.at, strong: e.strong ?? false, warden: e.by === '监守者' })) : [])))
  .sort((x, y) => x.story - y.story);

/** 故事秒 t 还在演的扭曲、震屏（提前 1 帧取，同 hitFxAt） */
export const envShocksAt = (t: number): Shock[] => allEnvFx.shocks.filter((s) => s.sec <= t + 1 / 120 && t < shockEndSec(s));
export const envImpactsAt = (t: number): Impact[] => allEnvFx.impacts.filter((m) => m.sec <= t + 1 / 120 && t < m.sec + impactDurationSec(m));
