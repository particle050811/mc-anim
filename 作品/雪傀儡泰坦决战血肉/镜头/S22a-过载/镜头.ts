// S22a 过载：裂开的巨眼里品红核心一拍涨一圈，獠牙一颗颗崩飞；泰坦的南瓜脸被光照得惨白，贴得很近。
import { battleMountain, mountainHeave } from '../../地点/巨山.ts';
import { fleshLand, stages } from '../../地点/舞台表.ts';
import { clamp01 } from '@engine/core/数学.ts';
import { flashIn, liveCam } from '../../演出/卡点.ts';
import { beatAt } from '../../演出/节拍.ts';
import { mixLook } from '../../演出/布光.ts';
import { defineShot } from '../../演出/镜头.ts';
import { battleLook } from '../决战布光.ts';
import { ramAt } from './动作.ts';

const [cx, , cz] = battleMountain.crown;
/** 核心涨大的进度：一路往外撑，越撑越快 */
export const surge = (film: number) => {
  const u = clamp01((film - beatAt(22) + 0.1) / (beatAt(22, 3) - beatAt(22)));
  return 0.45 * u + 0.55 * u * u;
};

export default defineShot({
  key: 'S22a-过载',
  bar: 22,
  beats: 2,
  terrain: { ...fleshLand, far: 600 },
  stage: stages.battle,
  frame: (clock) => {
    const s = surge(clock.film);
    // 切入的闪和末尾涨满的闪取大的那个
    const look = flashIn(
      battleLook(clock.film, 60, {
        heave: mountainHeave('battle', clock.film, 1.2, 0.4),
        lamps: [{ pos: [cx - 14, -14, cz], radius: 30 + 16 * s, color: '#ff8ad4', strength: 0.8 + 0.7 * s, wrap: 0.2, glow: 1 }],
        bloom: { strength: 0.7 + 0.35 * s },
        grade: { exposure: 1.05 + 0.15 * s },
      }, 0.55),
      clock.sec,
      { hold: 0.03, fade: 0.16, color: '#ffd0ee' },
    );
    const full = clamp01((clock.film - beatAt(22, 3) + 0.3) / 0.3) ** 2;
    return {
      cam: liveCam({ pos: [cx - 20, -58, cz - 6], tgt: [cx - 17, 0, cz + 1], lens: 32 }, clock.k, clock.film, { push: 0.12, hits: [ramAt], shake: 1 }),
      look: full > (look.flash?.amount ?? 0) ? mixLook(look, { flash: { amount: full, color: '#ffe6f6' } }) : look,
      near: 0.4,
      far: 1200,
    };
  },
});
