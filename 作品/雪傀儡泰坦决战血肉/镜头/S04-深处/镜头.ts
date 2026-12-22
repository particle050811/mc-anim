// S04 深处：全是血肉，近处肉柱剪影，远处一双双红眼。只有主角身上是白的。第 3 拍起压暗，最后 0.17 秒全黑。
import { fleshLand, stages } from '../../地点/舞台表.ts';
import { mixLook, redDark } from '../../手书/布光.ts';
import { blackOut, flashIn } from '../../手书/卡点.ts';
import { beatAt } from '../../手书/节拍.ts';
import { defineShot } from '../../手书/镜头.ts';
import { softWalk } from '../../生物/补光.ts';
import { walkCam, walkX } from '../漫行机位.ts';

const start = beatAt(4);
export const deepNight = mixLook(redDark, {
  sky: { top: '#0c0618', horizon: '#561338', bottom: '#1c0716', spread: 0.3, strength: 0.9, stars: 0 },
  sun: { dir: [0.7, 0.55, 0.35], color: '#ff4a62', strength: 0.6 },
  shade: { up: '#4b3a92', down: '#241236', strength: 0.36 },
  fog: { color: '#3a0f2c', near: 5, far: 70, max: 0.94 },
  focus: { dist: 4.3, depth: 1.8, blur: 7 },
});

export default defineShot({
  key: 'S04-深处',
  bar: 4,
  beats: 4,
  terrain: fleshLand,
  stage: stages.walk4,
  frame: (clock) => ({
    cam: walkCam(clock, start, 0.49, 0.6),
    look: blackOut(
      flashIn(mixLook(softWalk(deepNight), { lamps: [{ pos: [walkX(clock, start) + 0.4, -1.7, 0.9], radius: 3.2, color: '#f2f0ff', strength: 2.1, wrap: 0.25 }] }), clock.sec),
      clock.left,
      { hold: 0.17, fade: 1.1 },
    ),
  }),
});
