// 拔刀剑剑技的画 `SwordArtLayer`：把 剑技.ts 的 swordArtFrame 这一秒的东西画出来（放在场景坐标那层组里，同 AncientCity4xCanvas 的 children）。
// 次元斩乙的屏幕碎裂是后期（SpaceShatter，画布里任意处挂一次）；灯（frame.lights）由画面并进 FxLightPool；冲击扭曲、碎方块由画面挂（见 剑技.ts）。
// 画的次序：减色的球最先（压暗那块空间），再月牙、幻影剑，光片、闪光片最后加上去。
import React from 'react';
import { GlowQuads } from '../光片.tsx';
import { CrescentMeshes } from './斩击弧.tsx';
import { Flares } from './闪光.tsx';
import { JcSphereMeshes } from './次元斩.tsx';
import { SummonedSwordMeshes } from './幻影剑.tsx';
import type { SwordArtFrame } from './剑技.ts';

export const SwordArtLayer: React.FC<{ frame: SwordArtFrame }> = ({ frame }) => (
  <>
    <JcSphereMeshes layers={frame.spheres} />
    <CrescentMeshes frames={frame.crescents} />
    <SummonedSwordMeshes swords={frame.swords} />
    <GlowQuads items={frame.glows} />
    <Flares items={frame.flares} />
  </>
);
