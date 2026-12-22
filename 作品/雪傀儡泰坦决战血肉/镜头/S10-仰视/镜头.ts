// S10 仰视：右下角主角的背影仰着头，头边两颗红心，左上是山顶那只眼睛往下看（BV1rZgw6qEBn 的构图）。
import { mountainHeave } from '../../地点/巨山.ts';
import { fleshLand, stages } from '../../地点/舞台表.ts';
import { mixLook } from '../../手书/布光.ts';
import { flashIn, liveCam } from '../../手书/卡点.ts';
import { defineShot } from '../../手书/镜头.ts';
import { mountainDusk } from '../S09-血肉巨山/镜头.ts';

export default defineShot({
  key: 'S10-仰视',
  bar: 10,
  beats: 4,
  terrain: { ...fleshLand, far: 900 },
  stage: stages.lookup,
  frame: (clock) => ({
    cam: liveCam({ pos: [-0.75, -3.1, 0.35], tgt: [-0.95, 0, 1.75], lens: 40 }, clock.k, clock.film, { punch: 0.02, push: 0.05 }),
    look: flashIn(
      mixLook(mountainDusk, {
        lamps: [
          { pos: [1.2, -2.2, 0.4], radius: 4, color: '#cfe4ff', strength: 2.6, wrap: 0.25 },
          { pos: [-3, 5, 5], radius: 12, color: '#ff4aa8', strength: 1.1, wrap: 0.3 },
        ],
        ink: { fadeFrom: 160, fadeTo: 500 },
        heave: mountainHeave('lookup', clock.film, 4),
        focus: { dist: 100, depth: 110, blur: 2 },
      }),
      clock.sec,
      { hold: 0.17, fade: 0.36 },
    ),
    near: 0.1,
    far: 1200,
  }),
});
