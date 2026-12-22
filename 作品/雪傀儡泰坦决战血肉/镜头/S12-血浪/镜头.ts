// S12 血浪：几十米高的血肉巨浪悬在它头顶，它张开两条枝条手。第 1、2 拍浪头合拢，第 3 拍黑红冲击帧砸下，第 4 拍全黑，红心碎成半颗。
import { fleshLand, stages } from '../../地点/舞台表.ts';
import { mixLook } from '../../手书/布光.ts';
import { flashIn, impactIn, liveCam, redImpact } from '../../手书/卡点.ts';
import { beatAt } from '../../手书/节拍.ts';
import { defineShot } from '../../手书/镜头.ts';
import { mountainDusk } from '../S09-血肉巨山/镜头.ts';

export const waveHit = beatAt(12, 3);

export default defineShot({
  key: 'S12-血浪',
  bar: 12,
  beats: 4,
  terrain: fleshLand,
  stage: stages.standoff,
  frame: (clock) => {
    const hit = clock.film - waveHit;
    const look = flashIn(
      mixLook(mountainDusk, {
        sun: { dir: [-0.3, -0.7, 0.5], color: '#ff7a68', strength: 0.9 },
        lamps: [
          { pos: [0, -2.4, 0.4], radius: 5, color: '#eef6ff', strength: 3, wrap: 0.25 },
          { pos: [0, 38, 14], radius: 46, color: '#ff2f8a', strength: 1.3, wrap: 0.3 },
        ],
        fog: { near: 60, far: 320, max: 0.5 },
        ink: { fadeFrom: 60, fadeTo: 220 },
        focus: { dist: 9, depth: 30, blur: 3 },
      }),
      clock.sec,
      { hold: 0.12, fade: 0.3 },
    );
    const struck = impactIn(look, hit, redImpact);
    return {
      cam: liveCam({ pos: [0, -9, 0.7], tgt: [0, 6, 6.2], lens: 24 }, clock.k, clock.film, { punch: 0.02, push: 0.08, hits: [waveHit], shake: 0.4 }),
      look: hit > 7 / 60 ? mixLook(struck, { grade: { black: Math.min(1, (hit - 7 / 60) / 0.12) } }) : struck,
    };
  },
});
