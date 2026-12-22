// S16 亮眼：全黑。第 1 拍左眼亮，第 2 拍右眼亮，第 3 拍嘴里透光，镜头往后退才看出是一座楼那么高的南瓜头。最后 0.17 秒全黑，接下一镜的白。
import { easeInOutCubic, lerp } from '@engine/core/数学.ts';
import { mixLook, redDark } from '../../手书/布光.ts';
import { blackOut, liveCam } from '../../手书/卡点.ts';
import { beatAt, beatSec } from '../../手书/节拍.ts';
import { defineShot } from '../../手书/镜头.ts';

/** 眼睛亮起来：先闪两下再稳住 */
const flicker = (sec: number) => (sec < 0 ? 0 : sec < 0.05 ? 1 : sec < 0.09 ? 0.15 : sec < 0.13 ? 0.8 : sec < 0.17 ? 0.3 : 1);
export const eyeGlow = (film: number) => ({ left: flicker(film - beatAt(16, 1) - 0.12), right: flicker(film - beatAt(16, 2)), mouth: flicker(film - beatAt(16, 3)) });

export default defineShot({
  key: 'S16-亮眼',
  bar: 16,
  beats: 4,
  terrain: null,
  frame: (clock) => {
    // 泰坦的头在舞台上空 33～49 米；镜头从两眼之间退到看得见整颗头，再退出肩膀
    const back = easeInOutCubic(clock.k);
    const g = eyeGlow(clock.film);
    return {
      cam: liveCam({ pos: [lerp(0, 5, back), lerp(-26, -88, back), lerp(43, 24, back)], tgt: [0, 0, lerp(43, 38, back)], lens: 34 }, 0, clock.film, { punch: 0.02, push: 0 }),
      look: blackOut(
        mixLook(redDark, {
          sky: { top: '#010103', horizon: '#02030a', bottom: '#010102', stars: 0 },
          sun: { strength: 0 },
          shade: { up: '#0d1730', down: '#050812', strength: 0.05 + 0.28 * back },
          lamps: [
            { pos: [-4, -14, 43], radius: 26, color: '#8fdcff', strength: 0.9 * g.left, wrap: 0.3 },
            { pos: [4, -14, 43], radius: 26, color: '#8fdcff', strength: 0.9 * g.right, wrap: 0.3 },
            { pos: [0, -15, 36], radius: 30, color: '#8fdcff', strength: 0.9 * g.mouth, wrap: 0.3 },
          ],
          fog: { color: '#02040a', near: 60, far: 240, max: 0.9 },
          storm: { density: 0.55 * Math.max(0, clock.k - 0.6) * 2.5, wind: 40, fall: 8, color: '#5f86c8', strength: 0.4, streak: 1, clear: 70 },
          focus: { dist: 60, depth: 80, blur: 3 },
          ink: { color: '#000104', fadeFrom: 120, fadeTo: 400, halo: 0.2 },
          bloom: { strength: 1.1, threshold: 0.7 },
        }),
        clock.left,
        { hold: 0.17, fade: beatSec * 0.25 },
      ),
      near: 0.5,
    };
  },
});
