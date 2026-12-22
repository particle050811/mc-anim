// S15 吃下：侧面大特写。第 1、3 拍各咬一口，每咬一口绿紫的光从南瓜刻孔里漏得更亮，第 4 拍光从嘴里涌出来，盖过大半个画面。搭的布景。
import { clamp01, smoothstep } from '@engine/core/数学.ts';
import { mixLook, redDark } from '../../演出/布光.ts';
import { liveCam } from '../../演出/卡点.ts';
import { beatAt, beatSec, hitPulse } from '../../演出/节拍.ts';
import { defineShot } from '../../演出/镜头.ts';
import { lightEating } from '../../生物/补光.ts';

/** 两口之间嚼那一下，第几拍 */
const chewAt = 2.08;
/** 南瓜里的光：第一口 0.26，嚼的时候亮一下，第二口冲过 1 再落到 0.8，第 4 拍涨到 1.1 */
export const innerGlow = (film: number) => {
  const first = smoothstep(beatAt(15) - 0.06, beatAt(15) + 0.22, film), second = smoothstep(beatAt(15, 3) - 0.1, beatAt(15, 3) + 0.16, film), last = clamp01((film - beatAt(15, 4)) / beatSec);
  return 0.26 * first + 0.14 * hitPulse(film, beatAt(15, chewAt), 0.3, 0.16) + 0.54 * second + 0.4 * hitPulse(film, beatAt(15, 3) + 0.06, 0.4, 0.16) + 0.3 * last;
};

/** 从嘴里、刻孔里涌出来的光：颜色，和它在画面上的位置（下一镜开头的余光也用） */
export const glowColor = '#56f0ae';
export const mouthAt: [number, number] = [0.42, 0.42];

export default defineShot({
  key: 'S15-吃下',
  bar: 15,
  beats: 4,
  terrain: null,
  frame: (clock) => {
    const g = innerGlow(clock.film);
    const rise = clamp01((clock.film - beatAt(15, 4)) / beatSec), crunch = hitPulse(clock.film, beatAt(15, 3) + 0.04, 0.35, 0.16);
    const cam = liveCam({ pos: [0.55, -1.9, 1.52], tgt: [0.32, 0, 1.55], lens: 46 }, clock.k, clock.film, { punch: 0.006, push: 0.14 });
    const look = lightEating(mixLook(redDark, {
      sky: { top: '#0a0a18', horizon: '#20123a', bottom: '#080410', stars: 0 },
      sun: { dir: [-0.5, -0.4, 0.75], color: '#cfe2ff' },
      shade: { up: '#3a3f78', down: '#1c1230', strength: 0.36 },
      fog: { color: '#120a22', near: 3, far: 16, max: 0.85 },
      focus: { dist: 1.95, depth: 0.8, blur: 9 },
      bloom: { strength: 0.8 + 1.4 * g, threshold: 0.75 },
    }), g);
    return {
      // 第二口镜头跟着震一下、往里推一点
      cam: { ...liveCam(cam, 0, clock.film, { punch: 0, push: 0, hits: [beatAt(15, 3)], shake: 0.016 }), lens: cam.lens * (1 + 0.05 * crunch) },
      // 第二口亮一下，最后一拍越涌越亮，都从嘴里出来
      look: mixLook(look, { flash: { amount: Math.max(0.75 * rise ** 2.2, 0.45 * crunch ** 3), color: glowColor, at: mouthAt, reach: 0.45 + 0.75 * rise }, grade: { exposure: look.grade.exposure + 0.4 * rise + 0.3 * crunch } }),
      near: 0.05,
    };
  },
});
