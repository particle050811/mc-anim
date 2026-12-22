// S03 侵蚀：大半是血肉，近处酸液池发绿光，天浑浊橙红。它走过的地方留下一道白雪脚印。
import { fleshLand, stages } from '../../地点/舞台表.ts';
import { clearSnow, mixLook } from '../../手书/布光.ts';
import { flashIn } from '../../手书/卡点.ts';
import { beatAt } from '../../手书/节拍.ts';
import { defineShot } from '../../手书/镜头.ts';
import { rotLamps, softWalk } from '../../生物/补光.ts';
import { walkCam } from '../漫行机位.ts';

const start = beatAt(3);
export const foulDusk = mixLook(clearSnow, {
  sky: { top: '#7a2a34', horizon: '#ff9c4c', bottom: '#b4512e', spread: 0.34, strength: 0.95, clouds: { cover: 0.42, color: '#d8643c', strength: 0.9, drift: 0.7 } },
  sun: { dir: [-0.66, -0.34, 0.42], color: '#ffb37c', strength: 0.95 },
  shade: { up: '#a8627e', down: '#6b3454', strength: 0.5 },
  fog: { color: '#c65a38', near: 12, far: 150, max: 0.9 },
  focus: { dist: 4.3, depth: 1.8, blur: 7 },
  bloom: { strength: 0.5 },
  grade: { shadowTint: '#fff0f2', lightTint: '#fff3e6', vignette: 0.68 },
});

export default defineShot({
  key: 'S03-侵蚀',
  bar: 3,
  beats: 4,
  terrain: fleshLand,
  stage: stages.walk3,
  frame: (clock) => ({
    cam: walkCam(clock, start, 0.43, 0.49, true),
    look: flashIn(mixLook(softWalk(foulDusk), { lamps: rotLamps(clock.film) }), clock.sec),
  }),
});
