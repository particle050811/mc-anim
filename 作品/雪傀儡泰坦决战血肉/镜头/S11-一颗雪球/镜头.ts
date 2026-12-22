// S11 一颗雪球：切入它已经抡圆了胳膊，第 1 拍刚落就把雪球甩出去，雪球拖着一串雪粒奔山顶那只眼睛飞；第 2 拍切成巨眼特写，雪球在眼边溅出一小点白；第 3 拍眼珠转过来盯住镜头。镜内自己切一刀。
import type { V3 } from '@engine/core/坐标.ts';
import { mountainHeave, mountainOn } from '../../地点/巨山.ts';
import { fleshLand, stages } from '../../地点/舞台表.ts';
import { mixLook } from '../../手书/布光.ts';
import { flashIn, liveCam } from '../../手书/卡点.ts';
import { beatAt, hitPulse } from '../../手书/节拍.ts';
import { defineShot } from '../../手书/镜头.ts';
import { mountainDusk } from '../S09-血肉巨山/镜头.ts';

/** 镜内切到巨眼的时刻 */
export const eyeCut = beatAt(11, 2);
/** 雪球脱手、打中 */
export const release = beatAt(11) + 0.15;
export const snowballHit = eyeCut + 0.05;
/** 眼珠转过来盯住镜头 */
export const stareBeat = beatAt(11, 3);
/** 巨眼特写时眼睛放在舞台上的位置（画面里单摆一只，不靠山顶那只） */
export const closeEye: V3 = [0, 60, 30];
/** 山顶那只眼睛 */
export const farEye = mountainOn('lookup').crown;

export default defineShot({
  key: 'S11-一颗雪球',
  bar: 11,
  beats: 4,
  terrain: { ...fleshLand, far: 900 },
  stage: stages.lookup,
  frame: (clock) => {
    if (clock.film < eyeCut) {
      const thrown = hitPulse(clock.film, release, 0.16);
      return {
        cam: liveCam({ pos: [-0.75, -2.75, 0.6], tgt: [-1.15, 0, 1.95], lens: 24 }, clock.k, clock.film, { punch: 0.02, push: 0.3, hits: [release], shake: 0.07, shakeSec: 0.12 }),
        look: flashIn(
          mixLook(mountainDusk, {
            lamps: [
              { pos: [0.3, -1.5, 0.4], radius: 3.6, color: '#fff4e4', strength: 3.4, wrap: 0.25 },
              { pos: [0.3, -0.9, 1.1], radius: 1.9, color: '#ffc46a', strength: 1.8, wrap: 0.3 },
              { pos: [-2.2, 2.6, 3.2], radius: 6, color: '#ff3fb4', strength: 2, wrap: 0.2 },
            ],
            heave: mountainHeave('lookup', clock.film, 5, 1),
            rays: { amount: 0.75 * thrown, center: [0.32, 0.72], color: '#ffffff', inner: 0.5, seed: Math.floor(clock.sec / 0.1) + 5 },
            focus: { dist: 100, depth: 110, blur: 1.4 },
            ink: { fadeFrom: 160, fadeTo: 500 },
          }),
          clock.sec,
          { hold: 0.03, fade: 0.05 },
        ),
        near: 0.1,
        far: 1200,
      };
    }
    const sec = clock.film - eyeCut, stare = hitPulse(clock.film, stareBeat, 0.22);
    return {
      cam: liveCam({ pos: [closeEye[0] - 4, closeEye[1] - 46, closeEye[2] - 6], tgt: closeEye, lens: 36 }, sec / 1.95, clock.film, { punch: 0.03, push: 0.12, hits: [stareBeat], shake: 0.7 }),
      look: flashIn(
        mixLook(mountainDusk, {
          lamps: [
            { pos: [closeEye[0], closeEye[1] - 14, closeEye[2] + 2], radius: 46, color: '#ff56b4', strength: 1.4 + 1.2 * stare, wrap: 0.3 },
            // 雪溅开那一下的白光
            { pos: [closeEye[0] - 8, closeEye[1] - 14, closeEye[2] + 3], radius: 15, color: '#eaf6ff', strength: 3 * hitPulse(clock.film, snowballHit, 0.12), wrap: 0.3 },
          ],
          focus: { dist: 46, depth: 24, blur: 4 },
          ink: { fadeFrom: 90, fadeTo: 300 },
        }),
        sec,
        { hold: 0, fade: 0.03, peak: 0.6 },
      ),
      near: 0.5,
      far: 1200,
    };
  },
});
