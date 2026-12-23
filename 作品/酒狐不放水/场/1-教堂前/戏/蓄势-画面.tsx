// 蓄势那一段自己的画面：Extra 画在画布里（三维，场景坐标），Overlay 盖在画布外面（二维，反色帧、屏幕裂纹这类）。别的段用不到的特效、道具写在这里。
import React from 'react';
import type { Cam } from '@engine/core/机位.ts';
import { ParticleNearFade } from '@库/特效/粒子面片.tsx';
import { nearFadeContext } from '@库/法术/演出/零件/面片.tsx';
import { SpellWall } from './蓄势-法术阵.tsx';
import { wallEnd } from './蓄势-法术阵项.ts';
export { SpellWall };

/** 离镜头近的面片淡掉，不糊住整屏 */
const spellFade = [1.4, 3.2] as const;
export const Extra: React.FC<{ t: number }> = ({ t }) => (
  <ParticleNearFade.Provider value={spellFade}><nearFadeContext.Provider value={spellFade}>{t < wallEnd && <SpellWall t={t} />}</nearFadeContext.Provider></ParticleNearFade.Provider>
);
export const Overlay: React.FC<{ t: number; rig: Cam }> = () => null;
