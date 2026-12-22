// S14 双果：微距。巴掌大一片残雪上长着怡人花（翠绿）和阴郁果（紫），它的枝条手从画面边伸进来。搭的布景。
import { mixLook, redDark } from '../../手书/布光.ts';
import { accent, flashIn, liveCam } from '../../手书/卡点.ts';
import { defineShot } from '../../手书/镜头.ts';

export default defineShot({
  key: 'S14-双果',
  bar: 14,
  beats: 4,
  terrain: null,
  frame: (clock) => {
    const glow = 1 + 0.35 * accent(clock.film);
    return {
      cam: liveCam({ pos: [0.15, -1.75, 0.5], tgt: [0.02, 0, 0.36], lens: 48 }, clock.k, clock.film, { punch: 0.012, push: 0.1 }),
      look: flashIn(
        mixLook(redDark, {
          sky: { top: '#0a0a18', horizon: '#1c1030', bottom: '#080410', stars: 0 },
          sun: { dir: [-0.4, -0.35, 0.85], color: '#cfe2ff', strength: 0.75 },
          shade: { up: '#3a3f78', down: '#1c1230', strength: 0.36 },
          lamps: [
            { pos: [-0.3, -0.25, 0.45], radius: 1.7, color: '#6dff8a', strength: 2.4 * glow, wrap: 0.45 },
            { pos: [0.34, -0.2, 0.4], radius: 1.7, color: '#b06bff', strength: 2.4 * glow, wrap: 0.45 },
          ],
          fog: { color: '#120a22', near: 2, far: 14, max: 0.85 },
          ink: { fadeFrom: 3, fadeTo: 9 },
          focus: { dist: 1.75, depth: 0.45, blur: 11, nearBlur: 9 },
          bloom: { strength: 0.9, threshold: 0.75 },
        }),
        clock.sec,
        { hold: 0.05, fade: 0.25, color: '#eafff0', peak: 0.85 },
      ),
      near: 0.05,
    };
  },
});
