// S17 泰坦：高潮二第一下。黑白冲击帧、白闪，然后低机位仰拍泰坦占满画面，暴风雪以它为中心一拍一圈往外炸，脚下的血肉成片结霜。
import { fleshLand, stages } from '../../地点/舞台表.ts';
import { flashIn, impactIn, inkImpact, liveCam, speedLines } from '../../手书/卡点.ts';
import { beatAt, beatsAt, realSec } from '../../手书/节拍.ts';
import { defineShot } from '../../手书/镜头.ts';
import { battleLook } from '../决战布光.ts';
import { actBeats, strike } from './四拍.ts';

export default defineShot({
  key: 'S17-泰坦',
  bar: 17,
  beats: 4,
  terrain: { ...fleshLand, far: 600 },
  stage: stages.battle,
  frame: (clock) => {
    // 第 4 拍它盯过来，镜头跟着往脸上一顶
    const sec = realSec(clock.film), closer = strike(sec, actBeats.stare, 0.08, 0.25);
    const look = battleLook(clock.film, 84, {
      kick: { strength: 0.05 },
      lamps: [
        { pos: [-10, -26, 10], radius: 62, color: '#e9f1ff', strength: 0.55, wrap: 0.3 },
        { pos: [30, 6, 2], radius: 34, color: '#ff4a78', strength: 0.35, wrap: 0.1 },
      ],
      rays: speedLines(clock.film, [beatAt(17) + 0.1, actBeats.press, actBeats.sweep, actBeats.stare], { center: [0.5, 0.42], color: '#eaf4ff', inner: 0.6, seed: Math.floor(beatsAt(sec)) }),
    });
    return {
      cam: liveCam({ pos: [19, -57, 7], tgt: [1, 0, 24.5 + 2.5 * closer], lens: 18.6 * (1 + 0.12 * closer) }, clock.k, clock.film, { punch: 0.034, weak: 1, push: 0.05, hits: [sec - clock.sec, actBeats.press, actBeats.sweep, actBeats.stare], shake: 1.1, judder: true }),
      look: impactIn(flashIn(look, clock.sec - 0.1, { hold: 0, fade: 0.08, peak: 0.45 }), clock.sec, inkImpact),
      near: 0.4,
      far: 1200,
    };
  },
});
