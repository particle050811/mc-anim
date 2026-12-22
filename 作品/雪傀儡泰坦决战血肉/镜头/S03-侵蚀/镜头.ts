// S03 侵蚀：大半是血肉，近处酸液池发绿光，天浑浊橙红。它走过的地方留下一道白雪脚印。
import { fleshLand, stages } from '../../地点/舞台表.ts';
import { clearSnow, mixLook } from '../../手书/布光.ts';
import { flashIn } from '../../手书/卡点.ts';
import { beatAt } from '../../手书/节拍.ts';
import { defineShot } from '../../手书/镜头.ts';
import { walkCam } from '../漫行机位.ts';

const start = beatAt(3);
/** 酸液池在舞台上的位置（画面右前） */
export const acidAt: [number, number, number] = [2.4, 1.3, 0];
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
    cam: walkCam(clock, start, 0.43, 0.49),
    look: flashIn(mixLook(foulDusk, { lamps: [{ pos: [acidAt[0], acidAt[1], acidAt[2] + 0.5], radius: 3.6, color: '#8dff3a', strength: 2.4, wrap: 0.5 }] }), clock.sec),
  }),
});
