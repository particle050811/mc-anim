// S19b 缠臂：泰坦中景，三根粗触手缠住它左臂和腰，骨刺扎进雪身；冰正沿着触手倒爬回去，第 4 拍最近那根碎成冰渣。
import { mountainHeave } from '../../地点/巨山.ts';
import { fleshLand, stages } from '../../地点/舞台表.ts';
import { betweenCuts, flashIn, liveCam } from '../../手书/卡点.ts';
import { beatAt } from '../../手书/节拍.ts';
import { defineShot } from '../../手书/镜头.ts';
import { battleLook } from '../决战布光.ts';

export default defineShot({
  key: 'S19b-缠臂',
  bar: 19,
  beat: 3,
  beats: 2,
  terrain: { ...fleshLand, far: 600 },
  stage: stages.battle,
  frame: (clock) => ({
    cam: liveCam({ pos: [20, -66, 24], tgt: [8.5, 0, 32.5], lens: 31 }, clock.k, clock.film, { punch: 0.03, weak: betweenCuts, push: 0.06, hits: [beatAt(19, 4)], shake: 0.8 }),
    look: flashIn(battleLook(clock.film, 88, { heave: mountainHeave('battle', clock.film, 1.6, 0.4), lamps: [{ pos: [30, 2, 18], radius: 34, color: '#ff3d72', strength: 0.5, wrap: 0.1 }, { pos: [-8, -22, 34], radius: 40, color: '#a9e4ff', strength: 0.7, wrap: 0.3 }] }), clock.sec, { hold: 0.03, fade: 0.11, color: '#ffd9e4' }),
    near: 0.4,
    far: 1200,
  }),
});
