// S09 血肉巨山：大全景。整座肉山就是原始血肉泰坦，山顶一圈獠牙、一只独眼。主角在画面下方只有米粒大。和 S25 同一个机位。
// 第 1 拍眼睛的光从左扫过全场，第 2 拍钉在主角身上；第 3 拍山腰的孔洞喷孢子，第 4 拍獠牙一齐张开。
import type { V3 } from '@engine/core/坐标.ts';
import { easeInOutCubic, lerp } from '@engine/core/数学.ts';
import { groundUnder } from '../../地点/脚下.ts';
import { mountainHeave } from '../../地点/巨山.ts';
import { fleshLand, stages, wideKnoll } from '../../地点/舞台表.ts';
import { mixLook, redDark, type Look } from '../../手书/布光.ts';
import { accent, flashIn, liveCam } from '../../手书/卡点.ts';
import { beatAt, hitPulse } from '../../手书/节拍.ts';
import { defineShot, type ShotClock } from '../../手书/镜头.ts';

/** S25 也用这个机位，只差慢推的快慢 */
export const wideCam = (clock: ShotClock, push = 0.05) => liveCam({ pos: [0, -22, 6], tgt: [0, 200, 92], lens: 21 }, clock.k, clock.film, { punch: 0.012, push });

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

const ground = groundUnder('wide'), caught = beatAt(9, 2);
/** 眼睛的光这一刻照在哪：从画面左边的雪原扫过来，第 2 拍钉在主角身上，之后跟着心跳微微抖 */
export const gazeSpot = (film: number): V3 => {
  const t = easeInOutCubic((film - beatAt(9, 1) - 0.12) / (caught - beatAt(9, 1) - 0.12)), [hx, hy, hz] = wideKnoll;
  const x = lerp(-74, hx, t) + 3.4 * hitPulse(film, caught, 0.09) * Math.sin((film - caught) * 46), y = lerp(64, hy, t);
  return [x, y, lerp(ground(x, y), hz, t)];
};

export default defineShot({
  key: 'S09-血肉巨山',
  bar: 9,
  beats: 4,
  terrain: { ...fleshLand, far: 900 },
  stage: stages.wide,
  frame: (clock) => {
    const [x, y, z] = gazeSpot(clock.film), held = hitPulse(clock.film, caught, 0.2);
    return {
      cam: wideCam(clock),
      look: flashIn(
        mixLook(mountainDusk, {
          heave: mountainHeave('wide', clock.film, 9, 1.4),
          lamps: [
            { pos: [x, y - 2, z + 5], radius: 17, color: '#ff4fc8', strength: 2.6 + 1.6 * held, wrap: 0.4 },
            { pos: [x, y - 1, z + 2.5], radius: 5, color: '#fff0fa', strength: 2.2 + 1.4 * held, wrap: 0.4 },
          ],
          grade: { exposure: 1 + 0.12 * accent(clock.film) },
        }),
        clock.sec,
        { hold: 0.12, fade: 0.14 },
      ),
      near: 0.3,
      far: 1200,
    };
  },
});
