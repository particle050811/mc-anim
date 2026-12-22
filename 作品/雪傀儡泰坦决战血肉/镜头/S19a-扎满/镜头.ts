// S19a 扎满：巨山正面已经扎满冰锥，冰从伤口往外爬；近处从地里刺出一排骨刺，正朝泰坦那边捅。黑白冲击帧切入。
import { battleMountain } from '../../地点/巨山.ts';
import { fleshLand, stages } from '../../地点/舞台表.ts';
import { betweenCuts, flashIn, impactIn, inkImpact, liveCam } from '../../手书/卡点.ts';
import { beatAt } from '../../手书/节拍.ts';
import { defineShot } from '../../手书/镜头.ts';
import { battleLook } from '../决战布光.ts';
import { mountainLamps, mountainSun } from '../S18a-对峙/镜头.ts';

const [cx, , cz] = battleMountain.crown;

export default defineShot({
  key: 'S19a-扎满',
  bar: 19,
  beats: 2,
  terrain: { ...fleshLand, far: 700 },
  stage: stages.battle,
  frame: (clock) => {
    const look = battleLook(clock.film, 170, {
      sun: mountainSun,
      lamps: [{ pos: [cx - 26, -30, cz - 4], radius: 60, color: '#ff4fa6', strength: 1, wrap: 0.3, glow: 0.6 }, { pos: [cx - 92, -66, cz - 40], radius: 124, color: '#cfe4ff', strength: 1.5, wrap: 0.1 }, ...mountainLamps(clock.film, 0.7)],
      rays: { amount: 0.5, center: [0.6, 0.4], color: '#ffffff', inner: 0.66, seed: Math.floor(clock.sec / 0.3245) + 20 },
      ink: { fadeFrom: 160, fadeTo: 520 },
    }, 0.75);
    return {
      cam: liveCam({ pos: [cx - 104, -84, cz * 0.45], tgt: [cx - 13, 0, cz * 0.81], lens: 25 }, clock.k, clock.film, { punch: 0.034, weak: betweenCuts, push: 0.05, hits: [clock.film - clock.sec, beatAt(19, 2)], shake: 1.4 }),
      look: impactIn(flashIn(look, clock.sec - 0.1, { hold: 0, fade: 0.08, peak: 0.42 }), clock.sec, inkImpact),
      near: 0.5,
      far: 1200,
    };
  },
});
