// S09 血肉巨山：大全景。整座肉山就是原始血肉泰坦，山顶一圈獠牙、一只独眼。主角在画面下方只有米粒大。和 S25 同一个机位。
import { mountainHeave } from '../../地点/巨山.ts';
import { fleshLand, stages } from '../../地点/舞台表.ts';
import { mixLook, redDark, type Look } from '../../手书/布光.ts';
import { accent, flashIn, liveCam } from '../../手书/卡点.ts';
import { defineShot, type ShotClock } from '../../手书/镜头.ts';

/** S25 也用这个机位，只差慢推的快慢 */
export const wideCam = (clock: ShotClock, push = 0.05) => liveCam({ pos: [0, -22, 6], tgt: [0, 200, 84], lens: 23.5 }, clock.k, clock.film, { punch: 0.012, push });

/** 主角站的地方（舞台坐标），机位前面不远，只有米粒大 */
export const heroAt: readonly [number, number] = [0, 6];

export const mountainDusk: Look = mixLook(redDark, {
  sky: { top: '#1c0716', horizon: '#cc3f5e', bottom: '#5a1028', spread: 0.42, strength: 1, stars: 0 },
  sun: { dir: [-0.6, -0.5, 0.42], color: '#ffc4b4', strength: 0.75 },
  shade: { up: '#5a3070', down: '#2a1030', strength: 0.5 },
  kick: { dir: [0.8, 0.5, 0.2], color: '#ff2f8a', strength: 0.5 },
  fog: { color: '#6a1838', near: 60, far: 700, max: 0.42 },
  ink: { width: 6, color: '#0a0206', fadeFrom: 220, fadeTo: 700, crease: 0.4 },
  focus: { dist: 260, depth: 260, blur: 3 },
  bloom: { strength: 0.8, threshold: 0.85 },
});

export default defineShot({
  key: 'S09-血肉巨山',
  bar: 9,
  beats: 4,
  terrain: { ...fleshLand, far: 900 },
  stage: stages.wide,
  frame: (clock) => ({
    cam: wideCam(clock),
    look: flashIn(mixLook(mountainDusk, { heave: mountainHeave('wide', clock.film, 5), grade: { exposure: 1 + 0.12 * accent(clock.film) } }), clock.sec, { hold: 0.17, fade: 0.4 }),
    near: 0.3,
    far: 1200,
  }),
});
