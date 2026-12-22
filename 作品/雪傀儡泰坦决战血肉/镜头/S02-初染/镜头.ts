// S02 初染：雪地爬出零星血肉脉络，天变粉紫。远处的血肉牛第 3 拍转过头来。
import { lerp, smoothstep } from '@engine/core/数学.ts';
import { fleshLand, stages } from '../../地点/舞台表.ts';
import { clearSnow, mixLook } from '../../演出/布光.ts';
import { flashIn } from '../../演出/卡点.ts';
import { beatAt } from '../../演出/节拍.ts';
import { defineShot } from '../../演出/镜头.ts';
import { softWalk } from '../../生物/补光.ts';
import { walkCam } from '../漫行机位.ts';

const start = beatAt(2);
export const pinkDusk = mixLook(clearSnow, {
  sky: { top: '#5b5fd6', horizon: '#ffc4dc', bottom: '#f3b9d8', spread: 0.36, clouds: { cover: 0.3, color: '#ffd7e6', strength: 1, drift: 0.4 } },
  sun: { dir: [-0.62, -0.42, 0.5], color: '#ffd6bd', strength: 0.92 },
  shade: { up: '#b6a2f0', down: '#8b78d8', strength: 0.54 },
  fog: { color: '#e6acd8', near: 34, far: 280, max: 0.85 },
  focus: { dist: 4.3, depth: 1.8, blur: 8 },
  grade: { shadowTint: '#f4eeff', lightTint: '#fff4f2' },
});

export default defineShot({
  key: 'S02-初染',
  bar: 2,
  beats: 4,
  terrain: fleshLand,
  stage: stages.walk2,
  frame: (clock) => {
    // 牛抬头那一拍焦点往后拉，把它拉清楚
    const pull = smoothstep(beatAt(2, 3) - 0.2, beatAt(2, 3) + 0.06, clock.film);
    return { cam: walkCam(clock, start, 0.37, 0.43), look: flashIn(mixLook(softWalk(pinkDusk), { focus: { depth: lerp(3.4, 7.4, pull), blur: lerp(6, 7, pull) } }), clock.sec) };
  },
});
