// S14 双果：微距。巴掌大一片残雪上长着怡人花（翠绿）和阴郁果（紫），它的枝条手从画面边伸进来。搭的布景。
import { mixLook, redDark } from '../../演出/布光.ts';
import { glowIn, liveCam } from '../../演出/卡点.ts';
import { defineShot } from '../../演出/镜头.ts';
import { fruitGlow } from '../S13-裂缝/镜头.ts';
import { lightFruits } from '../../生物/补光.ts';

export default defineShot({
  key: 'S14-双果',
  bar: 14,
  beats: 4,
  terrain: null,
  frame: (clock) => {
    return {
      cam: liveCam({ pos: [0.15, -1.75, 0.5], tgt: [0.02, 0, 0.36], lens: 48 }, clock.k, clock.film, { punch: 0.006, push: 0.1 }),
      look: glowIn(
        lightFruits(mixLook(redDark, {
          sky: { top: '#0a0a18', horizon: '#1c1030', bottom: '#080410', stars: 0 },
          sun: { dir: [-0.4, -0.35, 0.85], color: '#cfe2ff' },
          shade: { up: '#3a3f78', down: '#1c1230', strength: 0.36 },
          fog: { color: '#120a22', near: 2, far: 14, max: 0.85 },
          focus: { dist: 1.75, depth: 0.45, blur: 11, nearBlur: 9 },
          bloom: { strength: 0.9, threshold: 0.75 },
        }), clock.film, clock.film - clock.sec),
        clock.sec,
        { fade: 0.26, color: fruitGlow, peak: 0.38, at: [0.32, 0.45], reach: 0.8 },
      ),
      near: 0.05,
    };
  },
});
