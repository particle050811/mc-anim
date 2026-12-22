// S13 裂缝：间奏。黑暗的地缝底，头顶一线天光飘雪，它歪倒在碎肉和残雪里，南瓜裂了一道，旁边两格心只剩半颗红的，一亮一暗。整个是搭的布景，不用地形。
import { mixLook, redDark } from '../../手书/布光.ts';
import { fromBlack, liveCam } from '../../手书/卡点.ts';
import { defineShot } from '../../手书/镜头.ts';
import { lightCrevice } from '../../生物/补光.ts';

export default defineShot({
  key: 'S13-裂缝',
  bar: 13,
  beats: 4,
  terrain: null,
  frame: (clock) => ({
    cam: liveCam({ pos: [0.4, -5.4, 1.5], tgt: [0, 0, 0.85], lens: 38 }, clock.k, clock.film, { punch: 0.016, push: 0.12 }),
    look: fromBlack(
      lightCrevice(mixLook(redDark, {
        sky: { top: '#9fc4ff', horizon: '#6f95d8', bottom: '#04060d', strength: 0.5, stars: 0 },
        sun: { dir: [-0.35, -0.25, 0.9], color: '#bcd6ff', strength: 1.05 },
        shade: { up: '#1d2c55', down: '#0b0f22', strength: 0.34 },
        fog: { color: '#0a1226', near: 6, far: 30, max: 0.8 },
        focus: { dist: 5.4, depth: 2, blur: 7 },
        bloom: { strength: 0.6 },
      })),
      clock.sec,
      0.7,
    ),
  }),
});
