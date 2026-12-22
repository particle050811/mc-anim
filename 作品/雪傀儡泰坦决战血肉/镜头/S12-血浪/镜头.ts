// S12 血浪：几十米高的血肉巨浪像一张嘴，从它头顶合下来。
// 第 1 拍浪头悬着，牙一颗颗龇出来，浪里的眼睛一只接一只转过来；第 2 拍上颚往下猛地一沉，触手从浪头上探下来；第 3 拍前先往后一吸，正拍咬死，黑红冲击帧；第 4 拍全黑里那颗红心碎成半颗。
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, lerp, smoothstep } from '@engine/core/数学.ts';
import { fleshLand, stages } from '../../地点/舞台表.ts';
import { mixLook } from '../../手书/布光.ts';
import { flashIn, impactIn, liveCam, redImpact } from '../../手书/卡点.ts';
import { beatAt, beatSec, hitPulse } from '../../手书/节拍.ts';
import { defineShot } from '../../手书/镜头.ts';
import { mountainDusk } from '../S09-血肉巨山/镜头.ts';

/** 主角站的地方：舞台原点左前方的雪坎上爬着脉络，凑近了花，往后让七米 */
export const stand: V3 = [2, -7, 0];
const from = ([x, y, z]: V3): V3 => [stand[0] + x, stand[1] + y, stand[2] + z];
export const waveLunge = beatAt(12, 2), waveHit = beatAt(12, 3), heartBreak = beatAt(12, 4);
/** 浪脚离主角多远、压到哪一步：开场慢慢压过来，第 2 拍沉一截，咬之前先往回一吸，第 3 拍咬死 */
export const waveMotion = (film: number) => {
  const creep = smoothstep(beatAt(12) - 0.1, waveLunge, film), lunge = smoothstep(waveLunge - 0.13, waveLunge, film), inhale = smoothstep(waveHit - 0.3, waveHit - 0.14, film), snap = clamp01((film - waveHit + 0.14) / 0.14) ** 2.2;
  return {
    y: 66 - 3 * creep - 7 * lunge + 2.5 * inhale * (1 - snap) - 9.5 * snap,
    progress: 0.6 + 0.08 * creep + 0.26 * lunge - 0.08 * inhale * (1 - snap) + 0.14 * snap,
    bite: 0.16 * lunge * (1 - inhale) + snap,
  };
};

export default defineShot({
  key: 'S12-血浪',
  bar: 12,
  beats: 4,
  terrain: fleshLand,
  stage: stages.wave,
  frame: (clock) => {
    const hit = clock.film - waveHit, lunge = hitPulse(clock.film, waveLunge, 0.2), over = smoothstep(waveLunge - 0.1, waveHit, clock.film);
    const look = flashIn(
      mixLook(mountainDusk, {
        sun: { dir: [-0.3, -0.7, 0.5], color: '#ffb8a4', strength: 0.95 },
        shade: { strength: 0.32 },
        lamps: [
          { pos: from([0, -2.4, 0.4]), radius: 5, color: '#eef6ff', strength: 3, wrap: 0.25 },
          { pos: from([0, 34, 12]), radius: 46, color: '#ff2f8a', strength: 1.3 + 0.9 * lunge, wrap: 0.3 },
          // 喉咙深处透出来的光，嘴越合越亮
          { pos: from([0, 30, 16]), radius: 30, color: '#ff4fc0', strength: 1.2 * over, wrap: 0.2 },
        ],
        fog: { near: 60, far: 320, max: 0.4 },
        ink: { fadeFrom: 60, fadeTo: 220 },
        focus: { dist: 9, depth: 30, blur: 3 },
      }),
      clock.sec,
      { hold: 0.1, fade: 0.12 },
    );
    const struck = impactIn(look, hit, redImpact);
    return {
      cam: liveCam({ pos: from([0, -9, 0.7]), tgt: from([0, 6, lerp(6.6, 5.4, over)]), lens: 22 }, clock.k, clock.film, { punch: 0.035, weak: 0.9, push: 0.1, hits: [waveLunge, waveHit], shake: 0.4 }),
      look: hit > 7 / 60 ? mixLook(struck, { grade: { black: Math.min(1, (hit - 7 / 60) / 0.035) } }) : struck,
    };
  },
});
/** 全黑以后红心什么时候浮出来 */
export const heartFrom = waveHit + beatSec * 0.42;
