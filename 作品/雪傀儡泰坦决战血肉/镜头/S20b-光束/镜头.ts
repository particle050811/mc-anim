// S20b 光束：巨眼射出品红光束打在泰坦胸口，胸口的雪被削掉；泰坦踩着雪崩堆起的雪坡顶着光束往前压，一只手已经按到獠牙冠上。
import { battleMountain, mountainHeave } from '../../地点/巨山.ts';
import { fleshLand, stages } from '../../地点/舞台表.ts';
import { betweenCuts, flashIn, liveCam } from '../../手书/卡点.ts';
import { beatAt } from '../../手书/节拍.ts';
import { defineShot } from '../../手书/镜头.ts';
import { battleLook } from '../决战布光.ts';

const [cx, , cz] = battleMountain.crown;
/** 泰坦踩着雪坡逼到山顶跟前，脚下的位置 */
export const pressAt: [number, number, number] = [cx - 44, -6, cz - 40];

export default defineShot({
  key: 'S20b-光束',
  bar: 20,
  beat: 3,
  beats: 2,
  terrain: { ...fleshLand, far: 700 },
  stage: stages.battle,
  frame: (clock) => ({
    cam: liveCam({ pos: [cx - 30, -92, cz - 26], tgt: [cx - 22, 0, cz - 8], lens: 30 }, clock.k, clock.film, { punch: 0.03, weak: betweenCuts, push: 0.06, hits: [beatAt(20, 4)], shake: 1.2 }),
    look: flashIn(battleLook(clock.film, 150, { heave: mountainHeave('battle', clock.film, 2.7, 0.5), lamps: [{ pos: [pressAt[0] + 10, -18, cz - 8], radius: 26, color: '#ff5cc0', strength: 1.6, wrap: 0.15, glow: 1 }, { pos: [pressAt[0] + 2, -44, cz + 2], radius: 40, color: '#ffe9cf', strength: 0.55, wrap: 0.3 }] }), clock.sec, { hold: 0.03, fade: 0.11, color: '#ffd0ee' }),
    near: 0.5,
    far: 1200,
  }),
});
