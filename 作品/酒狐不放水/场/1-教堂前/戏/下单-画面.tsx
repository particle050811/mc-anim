// 下单那一段另外画的：按下「开始」时迎面压过来的那颗大火球。别的法术贴近镜头会淡掉（免得糊屏），这一颗就是要贴着镜头压过来，所以单独画、不淡。
import React from 'react';
import { SpellPerformance } from '@库/法术/演出/注册表.tsx';
import { nearFadeContext } from '@库/法术/演出/零件/面片.tsx';
import { ParticleNearFade } from '@库/特效/粒子面片.tsx';
import { flattenAt } from '../合成/时刻.ts';
import { wandTipAt } from '../她的演出.ts';
import { looming } from './下单.ts';

const fade = [0.2, 0.5] as const;
export const Extra: React.FC<{ t: number }> = ({ t }) => (t < looming.sec || t >= flattenAt ? null : (
  <ParticleNearFade.Provider value={fade}><nearFadeContext.Provider value={fade}>
    <SpellPerformance id={looming.id} sec={t - looming.sec} from={wandTipAt(looming.sec)} target={looming.target} seed={looming.seed} options={looming.options} />
  </nearFadeContext.Provider></ParticleNearFade.Provider>
));
