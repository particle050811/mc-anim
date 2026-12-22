// S15 吃下：侧面大特写。第 1、3 拍各咬一口，每咬一口绿紫的光从南瓜刻孔里漏得更亮，第 4 拍光把画面吃白。搭的布景。
import { clamp01, smoothstep } from '@engine/core/数学.ts';
import { mixLook, redDark } from '../../手书/布光.ts';
import { flashIn, liveCam } from '../../手书/卡点.ts';
import { beatAt, beatSec, hitPulse } from '../../手书/节拍.ts';
import { defineShot } from '../../手书/镜头.ts';
import { lightEating } from '../../生物/补光.ts';

/** 两口之间嚼那一下，第几拍 */
const chewAt = 2.08;
/** 南瓜里的光：第一口 0.26，嚼的时候亮一下，第二口冲过 1 再落到 0.8，第 4 拍涨到 1.1 */
export const innerGlow = (film: number) => {
  const first = smoothstep(beatAt(15) - 0.06, beatAt(15) + 0.22, film), second = smoothstep(beatAt(15, 3) - 0.1, beatAt(15, 3) + 0.16, film), last = clamp01((film - beatAt(15, 4)) / beatSec);
  return 0.26 * first + 0.14 * hitPulse(film, beatAt(15, chewAt), 0.3, 0.16) + 0.54 * second + 0.4 * hitPulse(film, beatAt(15, 3) + 0.06, 0.4, 0.16) + 0.3 * last;
};

export default defineShot({
  key: 'S15-吃下',
  bar: 15,
  beats: 4,
  terrain: null,
  frame: (clock) => {
    const g = innerGlow(clock.film);
    const rise = clamp01((clock.film - beatAt(15, 4)) / beatSec), crunch = hitPulse(clock.film, beatAt(15, 3) + 0.04, 0.35, 0.16);
    const cam = liveCam({ pos: [0.55, -1.9, 1.52], tgt: [0.32, 0, 1.55], lens: 46 }, clock.k, clock.film, { punch: 0.016, push: 0.14, });
    const look = flashIn(
      lightEating(mixLook(redDark, {
        sky: { top: '#0a0a18', horizon: '#20123a', bottom: '#080410', stars: 0 },
        sun: { dir: [-0.5, -0.4, 0.75], color: '#cfe2ff' },
        shade: { up: '#3a3f78', down: '#1c1230', strength: 0.36 },
        fog: { color: '#120a22', near: 3, far: 16, max: 0.85 },
        focus: { dist: 1.95, depth: 0.8, blur: 9 },
        bloom: { strength: 0.8 + 1.4 * g, threshold: 0.75 },
      }), g),
      clock.sec,
      { hold: 0.03, fade: 0.2, peak: 0.7 },
    );
    return {
      // 第二口镜头跟着震一下、往里推一点
      cam: { ...liveCam(cam, 0, clock.film, { punch: 0.016, push: 0, hits: [beatAt(15, 3)], shake: 0.016 }), lens: cam.lens * (1 + 0.05 * crunch) },
      // 切入的白闪、第二口的闪、最后吃白，谁亮听谁的
      look: mixLook(look, { flash: { amount: Math.max(look.flash?.amount ?? 0, rise ** 2.4, 0.75 * crunch ** 3), color: '#f2fff6' }, grade: { exposure: look.grade.exposure + 1.2 * rise + 0.35 * crunch } }),
      near: 0.05,
    };
  },
});
