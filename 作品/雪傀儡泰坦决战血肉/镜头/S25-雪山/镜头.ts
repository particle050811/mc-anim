// S25 雪山：和 S09 同一个机位。巨山没了，是一座干净的雪山，清晨的斜光；山顶半埋着一颗裂了的南瓜头，镜头一路慢慢推上去，眼里最后一点光跟着配乐一起弱下去、灭掉，最后只剩风声。
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, easeInOutSine, lerp } from '@engine/core/数学.ts';
import { snowLand, stages } from '../../地点/舞台表.ts';
import { clearSnow, mixLook } from '../../演出/布光.ts';
import { blackOut, flashIn } from '../../演出/卡点.ts';
import { beatAt, beatPulse, filmSec } from '../../演出/节拍.ts';
import { defineShot } from '../../演出/镜头.ts';
import { wideCam } from '../S09-血肉巨山/镜头.ts';
import { headAt, peakCuts } from './山顶台阶.ts';

/** 眼里那点光：一路弱下去，每拍微微亮一下。灭在压黑之前，是全片最后一个动作 */
export const emberAt = (film: number) => (1 - clamp01((film - beatAt(25) - 0.6) / (filmSec - 1.95 - beatAt(25)))) ** 0.75 * (0.88 + 0.26 * beatPulse(film, 3));

export const dawn = mixLook(clearSnow, {
  // 云改用画面里那几缕远的：天空着色器的云格子固定 14 米，正头顶上太大太硬
  sky: { top: '#4f7fd0', horizon: '#ffd2a6', bottom: '#dfe8f6', spread: 0.5, strength: 1, clouds: { cover: 0 } },
  // 太阳压得很低、偏暖，从左前方斜着打：山脊一道一道拉出长影子，南瓜的脸也照得着
  sun: { dir: [-0.82, -0.46, 0.27], color: '#ffc284', strength: 1.45 },
  shade: { up: '#8ea9ea', down: '#6f83cc', strength: 0.46 },
  fog: { color: '#d9d6ea', near: 240, far: 900, max: 0.62 },
  ink: { fadeFrom: 220, fadeTo: 700, crease: 0.3 },
  focus: { dist: 260, depth: 260, blur: 3 },
  bloom: { strength: 0.45 },
  grade: { saturation: 1.12, vignette: 0.55 },
});

export default defineShot({
  key: 'S25-雪山',
  bar: 25,
  beats: 0,
  end: filmSec,
  terrain: { ...snowLand, far: 900, cutouts: peakCuts },
  stage: stages.wide,
  frame: (clock) => {
    // 开头和 S09 一模一样，镜头原地抬头、一路往山顶推，推到那张脸上还在很慢地往前。抬头要比推近快，不然头会先跑出画。
    // 这时配乐已经淡了，每拍再顿一下看着就是卡，punch 要关掉
    const wide = wideCam(clock, 0.1, { punch: 0 }), tilt = easeInOutSine(clamp01((clock.sec - 0.3) / 2.4)), closer = easeInOutSine(clamp01((clock.sec - 0.4) / 4.2));
    const face: V3 = [headAt[0], headAt[1], headAt[2] + 14];
    const tgt: V3 = [lerp(wide.tgt[0], face[0], tilt), lerp(wide.tgt[1], face[1], tilt), lerp(wide.tgt[2], face[2], tilt)];
    return {
      cam: { ...wide, tgt, lens: wide.lens * 5 ** closer * (1 + 0.012 * clock.sec) },
      look: blackOut(flashIn(dawn, clock.sec, { hold: 0, fade: 0.36 }), clock.left, { hold: 0.25, fade: 1.05 }),
      near: 0.3,
      far: 1200,
    };
  },
});
