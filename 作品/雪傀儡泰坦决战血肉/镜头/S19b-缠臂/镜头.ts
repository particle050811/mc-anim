// S19b 缠臂：泰坦中景，三根粗触手缠住它左臂和腰，骨刺扎进雪身；冰正沿着触手倒爬回去，第 4 拍最近那根碎成冰渣。
import { fleshLand, stages } from '../../地点/舞台表.ts';
import { flashIn, liveCam } from '../../手书/卡点.ts';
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
    cam: liveCam({ pos: [24, -56, 24], tgt: [5, 0, 30], lens: 34 }, clock.k, clock.film, { punch: 0.03, push: 0.06, hits: [beatAt(19, 4)], shake: 0.8 }),
    look: flashIn(battleLook(clock.film, 60, { lamps: [{ pos: [20, -16, 26], radius: 46, color: '#ff3d72', strength: 1.1, wrap: 0.3 }, { pos: [-8, -22, 34], radius: 40, color: '#a9e4ff', strength: 0.7, wrap: 0.3 }] }), clock.sec, { hold: 0.04, fade: 0.18, color: '#ffd9e4' }),
    near: 0.4,
    far: 1200,
  }),
});
