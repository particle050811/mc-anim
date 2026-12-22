// S13 裂缝：间奏。黑暗的地缝底，头顶一线天光飘雪，它歪倒在碎肉和残雪里，南瓜裂了一道，旁边两格心只剩半颗红的，一亮一暗。末尾右边透过来一团绿光，是下一镜那两颗果子。整个是搭的布景，不用地形。
import { smoothstep } from '@engine/core/数学.ts';
import { mixLook, redDark } from '../../演出/布光.ts';
import { fromBlack, liveCam } from '../../演出/卡点.ts';
import { defineShot } from '../../演出/镜头.ts';
import { lightCrevice } from '../../生物/补光.ts';

/** 果子的光，下一镜开头接着用 */
export const fruitGlow = '#22e58a';

export default defineShot({
  key: 'S13-裂缝',
  bar: 13,
  beats: 4,
  terrain: null,
  frame: (clock) => ({
    cam: liveCam({ pos: [0.4, -5.4, 1.5], tgt: [0, 0, 0.85], lens: 38 }, clock.k, clock.film, { punch: 0.006, push: 0.12 }),
    look: fromBlack(
      mixLook(lightCrevice(mixLook(redDark, {
        sky: { top: '#9fc4ff', horizon: '#6f95d8', bottom: '#04060d', strength: 0.5, stars: 0 },
        sun: { dir: [-0.35, -0.25, 0.9], color: '#bcd6ff', strength: 1.05 },
        shade: { up: '#1d2c55', down: '#0b0f22', strength: 0.34 },
        fog: { color: '#0a1226', near: 6, far: 30, max: 0.8 },
        focus: { dist: 5.4, depth: 2, blur: 7 },
        bloom: { strength: 0.6 },
      })), { flash: { amount: 0.4 * smoothstep(0.42, 0.02, clock.left), color: fruitGlow, at: [1, 0.66], reach: 0.45 + 0.5 * smoothstep(0.42, 0, clock.left) } }),
      clock.sec,
      0.7,
    ),
  }),
});
