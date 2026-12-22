// S11 一颗雪球：切进来它已经把胳膊抡到身后，一甩，雪球拖着一串雪粒奔山顶那只眼睛飞；第 2 拍切成巨眼特写，雪球在眼边溅出一小点白，眼皮猛地一眨；第 3 拍眼珠转过来盯住镜头，第 4 拍瞳孔缩成一条线、獠牙全张开往前一顶。镜内自己切一刀。
import type { V3 } from '@engine/core/坐标.ts';
import { mountainHeave, mountainOn } from '../../地点/巨山.ts';
import { fleshLand, stages } from '../../地点/舞台表.ts';
import { smoothstep } from '@engine/core/数学.ts';
import { mixLook } from '../../手书/布光.ts';
import { flashIn, liveCam } from '../../手书/卡点.ts';
import { beatAt, hitPulse } from '../../手书/节拍.ts';
import { defineShot } from '../../手书/镜头.ts';
import { bodyDusk, mountainDusk } from '../S09-血肉巨山/镜头.ts';

/** 镜内切到巨眼的时刻 */
export const eyeCut = beatAt(11, 2);
/** 雪球脱手、打中 */
export const release = beatAt(11) + 0.24;
export const snowballHit = eyeCut + 0.05;
/** 眼珠转过来盯住镜头 */
export const stareBeat = beatAt(11, 3);
/** 怒了：瞳孔缩成一条线，獠牙全张开，整只眼睛往镜头前一顶 */
export const rageBeat = beatAt(11, 4);
/** 巨眼特写时眼睛放在舞台上的位置（画面里单摆一只，不靠山顶那只） */
export const closeEye: V3 = [0, 60, 30];
/** 山顶那只眼睛 */
export const farEye = mountainOn('lookup').crown;
/** 主角站的地方，和上一镜同一处 */
export const throwerAt: V3 = [-0.5, 0, 0];

export default defineShot({
  key: 'S11-一颗雪球',
  bar: 11,
  beats: 4,
  terrain: { ...fleshLand, far: 900 },
  stage: stages.lookup,
  frame: (clock) => {
    if (clock.film < eyeCut) {
      const thrown = hitPulse(clock.film, release, 0.13), [hx] = throwerAt;
      return {
        cam: liveCam({ pos: [hx - 0.75, -2.75, 0.55], tgt: [hx - 0.95, 0, 1.95], lens: 23 }, clock.k, clock.film, { punch: 0, push: 0.35, hits: [release], shake: 0.09, shakeSec: 0.12 }),
        look: flashIn(
          mixLook(mountainDusk, {
            ...bodyDusk,
            sun: { strength: 0.8 },
            grade: { vignette: 0.5 },
            lamps: [
              { pos: [hx + 0.1, -1.5, 0.35], radius: 3.4, color: '#fff4e4', strength: 3.2, wrap: 0.25 },
              { pos: [hx + 0.1, -0.9, 1.05], radius: 1.5, color: '#ff9a48', strength: 1.3, wrap: 0.3 },
              { pos: [hx - 2.2, 2.4, 3.2], radius: 6, color: '#ff3fb4', strength: 2, wrap: 0.2 },
              { pos: [farEye[0] + 5, farEye[1] - 32, farEye[2] - 12], radius: 48, color: '#ff5cc4', strength: 2.6, wrap: 0.35 },
              { pos: [farEye[0] + 62, farEye[1] - 20, farEye[2] - 40], radius: 74, color: '#b4a0ff', strength: 1.6, wrap: 0.4 },
            ],
            heave: mountainHeave('lookup', clock.film, 6, 1),
            rays: { amount: 0.8 * thrown, center: [0.36, 0.76], color: '#ffffff', inner: 0.5, seed: Math.floor(clock.sec / 0.1) + 5 },
            focus: { dist: 100, depth: 110, blur: 1.4 },
            ink: { fadeFrom: 160, fadeTo: 500 },
          }),
          clock.sec,
          { hold: 0.015, fade: 0.035 },
        ),
        near: 0.1,
        far: 1200,
      };
    }
    const sec = clock.film - eyeCut, stare = hitPulse(clock.film, stareBeat, 0.22), rage = hitPulse(clock.film, rageBeat, 0.16), lunge = smoothstep(rageBeat - 0.05, rageBeat + 0.02, clock.film);
    return {
      cam: liveCam({ pos: [closeEye[0] - 4, closeEye[1] - 46 + 7 * lunge, closeEye[2] - 6 - 1.5 * lunge], tgt: closeEye, lens: 36 }, sec / 1.95, clock.film, { punch: 0.04, weak: 0.9, push: 0.14, hits: [snowballHit, stareBeat, rageBeat], shake: 0.8 }),
      look: flashIn(
        mixLook(mountainDusk, {
          sun: { dir: [-0.6, -0.5, 0.42], strength: 0.8 },
          lamps: [
            { pos: [closeEye[0], closeEye[1] - 14, closeEye[2] + 2], radius: 46, color: '#ff56b4', strength: 1.4 + 1.2 * stare + 1.6 * rage, wrap: 0.3 },
            // 雪溅开那一下的白光
            { pos: [closeEye[0] - 8, closeEye[1] - 14, closeEye[2] + 3], radius: 17, color: '#eaf6ff', strength: 3.6 * hitPulse(clock.film, snowballHit, 0.12), wrap: 0.3 },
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
