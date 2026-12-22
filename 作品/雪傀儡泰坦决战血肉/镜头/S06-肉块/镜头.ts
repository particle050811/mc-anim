// S06 肉块：同一个站位，敌人换成十几只血肉块，正中一只房子大小的原始血肉块，第 3 拍张嘴。
import { fleshLand, stages } from '../../地点/舞台表.ts';
import { mixLook } from '../../演出/布光.ts';
import { flashIn } from '../../演出/卡点.ts';
import { beatAt } from '../../演出/节拍.ts';
import { defineShot } from '../../演出/镜头.ts';
import { lightGiant } from '../../生物/补光.ts';
import { faceCam, faceLook } from '../对峙机位.ts';

export default defineShot({
  key: 'S06-肉块',
  bar: 6,
  beats: 4,
  terrain: fleshLand,
  stage: stages.faceoff,
  frame: (clock) => ({
    cam: faceCam(clock, { hits: [beatAt(6, 3)], shake: 0.05 }),
    look: flashIn(lightGiant(mixLook(faceLook(0.8), { sun: { dir: [-0.8, 0.5, 0.35], strength: 0.62 } }), clock.film, beatAt(6, 3)), clock.sec, { hold: 0.17, fade: 0.22 }),
  }),
});
