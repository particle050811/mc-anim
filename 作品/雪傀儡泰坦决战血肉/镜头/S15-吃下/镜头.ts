// S15 吃下：侧面大特写。第 1、3 拍各咬一口，每咬一口绿紫的光从南瓜刻孔里漏得更亮，第 4 拍光把画面吃白。搭的布景。
import { clamp01 } from '@engine/core/数学.ts';
import { mixLook, redDark } from '../../手书/布光.ts';
import { flashIn, liveCam } from '../../手书/卡点.ts';
import { beatAt, beatSec } from '../../手书/节拍.ts';
import { defineShot } from '../../手书/镜头.ts';

/** 南瓜里的光：第一口 0.35，第二口 0.75，第 4 拍冲到 1 */
export const innerGlow = (film: number) => {
  const first = clamp01((film - beatAt(15, 1)) / 0.12), second = clamp01((film - beatAt(15, 3)) / 0.12), last = clamp01((film - beatAt(15, 4)) / beatSec);
  return 0.35 * first + 0.4 * second + 0.25 * last;
};

export default defineShot({
  key: 'S15-吃下',
  bar: 15,
  beats: 4,
  terrain: null,
  frame: (clock) => {
    const g = innerGlow(clock.film);
    const rise = clamp01((clock.film - beatAt(15, 4)) / beatSec);
    return {
      cam: liveCam({ pos: [0.55, -1.9, 1.52], tgt: [0.32, 0, 1.55], lens: 46 }, clock.k, clock.film, { punch: 0.02, push: 0.14, hits: [beatAt(15, 1), beatAt(15, 3)], shake: 0.012 }),
      look: mixLook(
        flashIn(
          mixLook(redDark, {
            sky: { top: '#0a0a18', horizon: '#20123a', bottom: '#080410', stars: 0 },
            sun: { dir: [-0.5, -0.4, 0.75], color: '#cfe2ff', strength: 0.6 },
            shade: { up: '#3a3f78', down: '#1c1230', strength: 0.36 },
            lamps: [
              { pos: [0.75, -0.3, 1.5], radius: 1.8, color: '#7dffa0', strength: 0.8 + 2.6 * g, wrap: 0.4 },
              { pos: [0.7, 0.25, 1.3], radius: 1.8, color: '#b877ff', strength: 0.8 + 2.4 * g, wrap: 0.4 },
            ],
            fog: { color: '#120a22', near: 3, far: 16, max: 0.85 },
            focus: { dist: 1.95, depth: 0.8, blur: 9 },
            bloom: { strength: 0.8 + 1.4 * g, threshold: 0.75 },
          }),
          clock.sec,
          { hold: 0.03, fade: 0.2, peak: 0.7 },
        ),
        { flash: { amount: rise ** 2.4, color: '#f2fff6' }, grade: { exposure: 1 + 1.2 * rise } },
      ),
      near: 0.05,
    };
  },
});
