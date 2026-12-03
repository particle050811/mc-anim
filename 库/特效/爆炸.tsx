// 爆炸 `ExplosionFx`：照 爆炸计划.ts 的计划画小白热核和放射光芒、火星、余烬、发光小点（光片），核和光芒、小点的柔光（泛光光片，要画布上挂着 NightfallBloom），
// 火（烟尘团.tsx 的 FirePuffs，加色、进泛光层）、黑烟和浅色尘（DustPuffs）、铁魔法 blastwave 地面环（苦力怕迫击炮.tsx）、原版 explosion（vanilla 开着时）。放在场景那层（场景坐标）。
// 不在这里画的：扭曲 plan.shocks 交给画布上的 ShockDistortion；震屏 plan.impacts 交给机位（震屏.ts）；动态光 explosionLights(plan, 秒) 交给画布的 fxLights；
// 炸坑 plan.breakEvent 并进画布那份崩碎计划（方块崩碎计划.ts 的 planBreaks，碎块、洞壁、碎渣、拖亮线的碎渣、尘由画布的 breaks 画）。
import React, { useContext } from 'react';
import { START_EPS } from './冲击扭曲状态.ts';
import { GlowQuads } from './光片.tsx';
import { BloomGlowQuads } from './泛光光片.tsx';
import { hitSparksGlows } from './命中火花状态.ts';
import { emberGlows, explosionBloom, explosionGlows, type ExplosionPlan } from './爆炸计划.ts';
import { VanillaParticles } from './原版粒子.tsx';
import { Blastwave } from './苦力怕迫击炮.tsx';
import { DustPuffs, FirePuffs } from './烟尘团.tsx';
import { ParticleNearFade } from './粒子面片.tsx';

export const ExplosionFx: React.FC<{ plan: ExplosionPlan; sec: number; seed?: number }> = ({ plan, sec, seed = 1 }) => {
  // 画布给了 ParticleNearFade（古城借刀）：火星、余烬、发光小点贴着镜头的淡掉（一根火星长线贴镜头扫过会横贯半个画面，复看丁 12-03 7-交手 跃起）；白热核和光芒照旧
  const nearFade = useContext(ParticleNearFade);
  if (sec < plan.sec - START_EPS || sec >= plan.endSec) return null;
  return (
    <>
      {plan.particles.length > 0 && <VanillaParticles spawns={plan.particles} sec={sec} size={plan.particleScale} />}
      <Blastwave at={plan.blastwave.at} tick={(sec - plan.blastwave.sec + START_EPS) * 20} size={plan.blastwave.size} seed={seed} />
      <DustPuffs puffs={plan.puffs} sec={sec} />
      <FirePuffs puffs={plan.fire} sec={sec} />
      <GlowQuads items={explosionGlows(plan, sec)} />
      <GlowQuads items={[...emberGlows(plan.embers, sec), ...emberGlows(plan.floaters, sec), ...hitSparksGlows(plan.sparks, sec)]} nearFade={nearFade} />
      <BloomGlowQuads items={explosionBloom(plan, sec)} />
    </>
  );
};
