// S10 仰视：右下角主角仰着头的背影，头边两颗红心，左上是山顶那只眼睛低头盯着它（BV1rZgw6qEBn 的构图）。第 3 拍那颗头猛地往下一探。
import { mountainHeave } from '../../地点/巨山.ts';
import { fleshLand, stages } from '../../地点/舞台表.ts';
import { mixLook } from '../../手书/布光.ts';
import { accent, flashIn, liveCam } from '../../手书/卡点.ts';
import { beatAt, hitPulse } from '../../手书/节拍.ts';
import { defineShot } from '../../手书/镜头.ts';
import { mountainDusk } from '../S09-血肉巨山/镜头.ts';

/** 它往下探头的那一拍 */
export const loomBeat = beatAt(10, 3);

export default defineShot({
  key: 'S10-仰视',
  bar: 10,
  beats: 4,
  terrain: { ...fleshLand, far: 900 },
  stage: stages.lookup,
  frame: (clock) => {
    const loom = hitPulse(clock.film, loomBeat, 0.25);
    return {
      cam: liveCam({ pos: [-1.05, -3.5, 0.5], tgt: [-1.2, 0, 2.1], lens: 27 }, clock.k, clock.film, { punch: 0.02, push: 0.05, hits: [loomBeat], shake: 0.05 }),
      look: flashIn(
        mixLook(mountainDusk, {
          lamps: [
            // 主角身上的光和对峙几镜一样：贴着背后下方的白光把雪身推到近白，南瓜底下亮、顶上暗
            { pos: [0.1, -1.6, 0.35], radius: 3.4, color: '#fff4e4', strength: 3.4, wrap: 0.2 },
            { pos: [0.1, -1, 1.1], radius: 1.8, color: '#ffc46a', strength: 2, wrap: 0.3 },
            // 山顶那只眼睛的光，落在它左边肩头和南瓜左侧
            { pos: [-2.4, 2.6, 3.4], radius: 6.5, color: '#ff3fb4', strength: 2 + 1.2 * accent(clock.film) + 1.4 * loom, wrap: 0.2 },
          ],
          ink: { fadeFrom: 160, fadeTo: 500 },
          heave: mountainHeave('lookup', clock.film, 5, 1),
          focus: { dist: 100, depth: 110, blur: 1.4 },
        }),
        clock.sec,
        { hold: 0.12, fade: 0.14 },
      ),
      near: 0.1,
      far: 1200,
    };
  },
});
