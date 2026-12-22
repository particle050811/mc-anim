// S03 侵蚀：大半是血肉，近处酸液池发绿光，天浑浊橙红。它走过的地方留下一道白雪脚印。
import type { V3 } from '@engine/core/坐标.ts';
import { fleshLand, stages } from '../../地点/舞台表.ts';
import { clearSnow, mixLook } from '../../演出/布光.ts';
import { flashIn } from '../../演出/卡点.ts';
import { beatAt } from '../../演出/节拍.ts';
import { defineShot } from '../../演出/镜头.ts';
import { creepTop, rotLamps, softWalk } from '../../生物/补光.ts';
import { walkCam, walkX } from '../漫行机位.ts';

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

/** 主角跟着一盏白灯：天光太橙，雪身会染成肉色 */
const heroLamp = (x: number) => ({ pos: [x - 0.2, -1.5, 1.1] as V3, radius: 3.2, color: '#eaf2ff', strength: 1.5, wrap: 0.3 });
/** 右边那只眼球肉块：被橙光照得像块奶酪，补一盏偏粉的红，看着才是肉 */
const watcherLamp = { pos: [3.9, 4.4, 1.9] as V3, radius: 3.2, color: '#ff2f6a', strength: 1.5, wrap: 0.3 };

export default defineShot({
  key: 'S03-侵蚀',
  bar: 3,
  beats: 4,
  terrain: fleshLand,
  stage: stages.walk3,
  frame: (clock) => {
    // 脚下垫了一层肉皮，主角高了一截，镜头跟着抬
    const cam = walkCam(clock, start, 0.43, 0.49, true), up = ([x, y, z]: V3): V3 => [x, y, z + creepTop];
    return {
      cam: { ...cam, pos: up(cam.pos), tgt: up(cam.tgt) },
      look: flashIn(mixLook(softWalk(foulDusk), { lamps: [heroLamp(walkX(clock, start)), watcherLamp, ...rotLamps(clock.film)], focus: { depth: 4.2, blur: 5 } }), clock.sec),
    };
  },
});
