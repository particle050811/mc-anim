// S17 泰坦：高潮二第一下。黑白冲击帧、白闪，然后低机位仰拍泰坦占满画面，暴风雪以它为中心一拍一圈往外炸，脚下的血肉成片结霜。
import { fleshLand, stages } from '../../地点/舞台表.ts';
import { smoothstep } from '@engine/core/数学.ts';
import { flashIn, impactIn, inkImpact, liveCam, speedLines } from '../../手书/卡点.ts';
import { beatAt } from '../../手书/节拍.ts';
import { defineShot } from '../../手书/镜头.ts';
import { battleLook } from '../决战布光.ts';
import { actBeats } from './四拍.ts';

export default defineShot({
  key: 'S17-泰坦',
  bar: 17,
  beats: 4,
  terrain: { ...fleshLand, far: 600 },
  stage: stages.battle,
  frame: (clock) => {
    // 它低头盯过来，镜头跟着慢慢往脸上推
    const closer = smoothstep(actBeats.sweep, beatAt(18), clock.film);
    const look = battleLook(clock.film, 84, {
      kick: { strength: 0.05 },
      lamps: [
        { pos: [-10, -26, 10], radius: 62, color: '#e9f1ff', strength: 0.55, wrap: 0.3 },
        { pos: [30, 6, 2], radius: 34, color: '#ff4a78', strength: 0.35, wrap: 0.1 },
      ],
      rays: speedLines(clock.film, [beatAt(17) + 0.1, actBeats.press], { center: [0.5, 0.42], color: '#eaf4ff', inner: 0.6, seed: 1 }),
    });
    return {
      cam: liveCam({ pos: [19, -57, 7], tgt: [1, 0, 24.5 + 2.5 * closer], lens: 18.6 * (1 + 0.12 * closer) }, clock.k, clock.film, { push: 0.05, hits: [beatAt(17), actBeats.press], shake: 0.9 }),
      look: impactIn(flashIn(look, clock.sec - 0.1, { hold: 0, fade: 0.08, peak: 0.45 }), clock.sec, inkImpact),
      near: 0.4,
      far: 1200,
    };
  },
});
