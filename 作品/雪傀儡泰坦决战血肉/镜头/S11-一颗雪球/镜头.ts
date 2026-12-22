// S11 一颗雪球：第 1 拍它甩出雪球；第 2 拍切成巨眼特写，雪球在眼边溅出一小点白；第 3 拍眼珠转过来盯住镜头。镜内自己切一刀。
import { fleshLand, stages } from '../../地点/舞台表.ts';
import { mixLook } from '../../手书/布光.ts';
import { flashIn, liveCam } from '../../手书/卡点.ts';
import { beatAt } from '../../手书/节拍.ts';
import { defineShot } from '../../手书/镜头.ts';
import { mountainDusk } from '../S09-血肉巨山/镜头.ts';

/** 镜内切到巨眼的时刻 */
export const eyeCut = beatAt(11, 2);
/** 巨眼特写时眼睛放在舞台上的位置（画面里单摆一只，不靠山顶那只） */
export const closeEye: [number, number, number] = [0, 60, 30];

export default defineShot({
  key: 'S11-一颗雪球',
  bar: 11,
  beats: 4,
  terrain: { ...fleshLand, far: 900 },
  stage: stages.lookup,
  frame: (clock) => {
    if (clock.film < eyeCut)
      return {
        cam: liveCam({ pos: [1.9, -2.3, 1.1], tgt: [-0.7, 1.4, 2.1], lens: 32 }, clock.k, clock.film, { punch: 0.02, push: 0.06 }),
        look: flashIn(mixLook(mountainDusk, { lamps: [{ pos: [1.5, -1.6, 0.6], radius: 4, color: '#dcebff', strength: 2.6, wrap: 0.25 }], focus: { dist: 3, depth: 3, blur: 4 } }), clock.sec, { hold: 0.12, fade: 0.3 }),
        near: 0.1,
        far: 1200,
      };
    return {
      cam: liveCam({ pos: [closeEye[0] - 4, closeEye[1] - 46, closeEye[2] - 6], tgt: closeEye, lens: 36 }, (clock.film - eyeCut) / 1.95, clock.film, { punch: 0.03, push: 0.1, hits: [beatAt(11, 3)], shake: 0.5 }),
      look: flashIn(mixLook(mountainDusk, { lamps: [{ pos: [closeEye[0], closeEye[1] - 14, closeEye[2] + 2], radius: 46, color: '#ff56b4', strength: 1.6, wrap: 0.3 }], focus: { dist: 46, depth: 24, blur: 4 }, ink: { fadeFrom: 90, fadeTo: 300 } }), clock.film - eyeCut, { hold: 0.05, fade: 0.2 }),
      near: 0.5,
      far: 1200,
    };
  },
});
