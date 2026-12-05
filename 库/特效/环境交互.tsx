// 环境交互的画 `EnvFxLayer`：环境交互计划.ts 那一包里的烟尘团（烟尘团.tsx）和裂纹贴花（裂纹.tsx）；碎块、碎渣、洞壁由画布的 breaks（崩碎计划）画，扭曲、震屏交给画布和机位。
import React from 'react';
import type { EnvFx } from './环境交互计划.ts';
import { CrackDecals } from './裂纹.tsx';
import { DustPuffs } from './烟尘团.tsx';

export { emptyEnvFx, footstepsFx, groundSmash, heavyLanding, mergeEnvFx, wallImpact, type EnvFx, type EnvTier, type Footstep } from './环境交互计划.ts';

export const EnvFxLayer: React.FC<{ fx: EnvFx; sec: number }> = ({ fx, sec }) => (
  <>
    {fx.puffs.length > 0 && <DustPuffs puffs={fx.puffs} sec={sec} />}
    {fx.cracks.length > 0 && <CrackDecals decals={fx.cracks} sec={sec} />}
  </>
);
