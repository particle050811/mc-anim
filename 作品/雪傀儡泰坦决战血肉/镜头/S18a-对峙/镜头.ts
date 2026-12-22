// S18a 对峙：大全景，左边泰坦的背影，右边整座血肉巨山，中间是暴雪和飞起的碎块。两边反着摆。
import { battleMountain } from '../../地点/巨山.ts';
import { fleshLand, stages } from '../../地点/舞台表.ts';
import { flashIn, liveCam } from '../../手书/卡点.ts';
import { beatAt } from '../../手书/节拍.ts';
import { defineShot } from '../../手书/镜头.ts';
import { battleLook } from '../决战布光.ts';

export default defineShot({
  key: 'S18a-对峙',
  bar: 18,
  beats: 2,
  terrain: { ...fleshLand, far: 900 },
  stage: stages.battle,
  frame: (clock) => ({
    cam: liveCam({ pos: [-78, -72, 30], tgt: [battleMountain.base[0] * 0.52, 0, 62], lens: 23 }, clock.k, clock.film, { punch: 0.02, push: 0.05, hits: [beatAt(18, 2)], shake: 0.8 }),
    look: flashIn(battleLook(clock.film, 210, { fog: { far: 620 }, ink: { fadeFrom: 200, fadeTo: 620 }, focus: { dist: 180, depth: 180, blur: 2 } }, 0.8), clock.sec, { hold: 0.05, fade: 0.2 }),
    near: 0.5,
    far: 1200,
  }),
});
