// S22a 过载：裂开的巨眼里品红核心一拍涨一圈，獠牙一颗颗崩飞；泰坦的南瓜脸被光照得惨白，贴得很近。
import { battleMountain } from '../../地点/巨山.ts';
import { fleshLand, stages } from '../../地点/舞台表.ts';
import { clamp01 } from '@engine/core/数学.ts';
import { flashIn, liveCam } from '../../手书/卡点.ts';
import { beatAt, beatSec } from '../../手书/节拍.ts';
import { mixLook } from '../../手书/布光.ts';
import { defineShot } from '../../手书/镜头.ts';
import { battleLook } from '../决战布光.ts';

const [cx, , cz] = battleMountain.crown;
/** 核心涨大的进度：每拍一跳 */
export const surge = (film: number) => 0.45 * clamp01((film - beatAt(22, 1)) / 0.14) + 0.55 * clamp01((film - beatAt(22, 2)) / 0.14);

export default defineShot({
  key: 'S22a-过载',
  bar: 22,
  beats: 2,
  terrain: { ...fleshLand, far: 600 },
  stage: stages.battle,
  frame: (clock) => {
    const s = surge(clock.film);
    const end = clamp01((clock.film - beatAt(22, 3) + 0.2) / 0.2);
    return {
      cam: liveCam({ pos: [cx - 20, -58, cz - 6], tgt: [cx - 17, 0, cz + 1], lens: 32 }, clock.k, clock.film, { punch: 0.04, push: 0.12, hits: [beatAt(22, 1), beatAt(22, 2)], shake: 1 }),
      look: mixLook(
        flashIn(
          battleLook(clock.film, 60, {
            lamps: [{ pos: [cx - 14, -14, cz], radius: 30 + 16 * s, color: '#ff8ad4', strength: 0.8 + 0.7 * s, wrap: 0.2, glow: 1 }],
            bloom: { strength: 0.7 + 0.35 * s },
          }, 0.55),
          clock.sec,
          { hold: 0.04, fade: 0.18, color: '#ffd0ee' },
        ),
        { grade: { exposure: 1.05 + 0.15 * s }, flash: { amount: end ** 2, color: '#ffe6f6' } },
      ),
      near: 0.4,
      far: 1200,
    };
  },
});
