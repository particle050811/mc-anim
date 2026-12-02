// 爆炸 `ExplosionFx`：照 爆炸计划.ts 的计划画闪光和火花（光片）、原版 explosion / poof 粒子（原版粒子.tsx）、铁魔法 blastwave 地面环（苦力怕迫击炮.tsx）。放在场景那层（场景坐标）。
// 扭曲不在这里画：plan.shocks 交给画布上的 ShockDistortion；震屏 plan.impacts 交给机位（震屏.ts）。
import React from 'react';
import { START_EPS } from './冲击扭曲状态.ts';
import { GlowQuads } from './光片.tsx';
import { hitSparksGlows } from './命中火花状态.ts';
import { explosionGlows, type ExplosionPlan } from './爆炸计划.ts';
import { VanillaParticles } from './原版粒子.tsx';
import { Blastwave } from './苦力怕迫击炮.tsx';

export const ExplosionFx: React.FC<{ plan: ExplosionPlan; sec: number; seed?: number }> = ({ plan, sec, seed = 1 }) => (
  <>
    <VanillaParticles spawns={plan.particles} sec={sec} size={plan.particleScale} />
    <Blastwave at={plan.blastwave.at} tick={(sec - plan.blastwave.sec + START_EPS) * 20} size={plan.blastwave.size} seed={seed} />
    <GlowQuads items={[...explosionGlows(plan, sec), ...hitSparksGlows(plan.sparks, sec)]} />
  </>
);
