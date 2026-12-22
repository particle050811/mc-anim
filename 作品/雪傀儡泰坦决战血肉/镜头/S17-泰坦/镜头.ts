// S17 泰坦：高潮二第一下。黑白冲击帧、白闪，然后低机位仰拍泰坦占满画面，暴风雪以它为中心一拍一圈往外炸，脚下的血肉成片结霜。
import { fleshLand, stages } from '../../地点/舞台表.ts';
import { flashIn, impactIn, inkImpact, liveCam } from '../../手书/卡点.ts';
import { beatAt } from '../../手书/节拍.ts';
import { defineShot } from '../../手书/镜头.ts';
import { battleLook } from '../决战布光.ts';

export default defineShot({
  key: 'S17-泰坦',
  bar: 17,
  beats: 4,
  terrain: { ...fleshLand, far: 600 },
  stage: stages.battle,
  frame: (clock) => {
    const look = battleLook(clock.film, 58, {
      lamps: [
        { pos: [-10, -26, 10], radius: 62, color: '#e9f1ff', strength: 0.55, wrap: 0.3 },
        { pos: [24, -10, 4], radius: 40, color: '#ff4a78', strength: 0.8, wrap: 0.25 },
      ],
      storm: { strength: 0.5 },
      sky: { horizon: '#2c4a86' },
      rays: { amount: 0.55, center: [0.5, 0.42], color: '#eaf4ff', inner: 0.62, seed: Math.floor(clock.sec / 0.3245) },
    });
    return {
      cam: liveCam({ pos: [17, -47, 2.4], tgt: [1, 0, 29], lens: 23 }, clock.k, clock.film, { punch: 0.03, push: 0.05, hits: [clock.film - clock.sec, beatAt(17, 2), beatAt(17, 3), beatAt(17, 4)], shake: 0.55 }),
      look: impactIn(flashIn(look, clock.sec - 0.1, { hold: 0.08, fade: 0.34 }), clock.sec, inkImpact),
      near: 0.4,
      far: 1200,
    };
  },
});
