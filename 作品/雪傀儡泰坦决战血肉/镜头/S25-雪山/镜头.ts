// S25 雪山：和 S09 同一个机位。巨山没了，是一座干净的雪山，清晨的斜光；山顶半埋着一颗裂了的南瓜头，眼里最后一点光慢慢灭掉。配乐收尾后风声接着，留到片尾。
import { clamp01 } from '@engine/core/数学.ts';
import { snowLand, stages } from '../../地点/舞台表.ts';
import { clearSnow, mixLook } from '../../手书/布光.ts';
import { blackOut, flashIn } from '../../手书/卡点.ts';
import { filmSec } from '../../手书/节拍.ts';
import { defineShot } from '../../手书/镜头.ts';
import { wideCam } from '../S09-血肉巨山/镜头.ts';

/** 南瓜眼里那点光：前 3.2 秒慢慢暗，之后灭掉 */
export const emberAt = (sec: number) => (1 - clamp01((sec - 1.2) / 2.2)) ** 1.5;

export const dawn = mixLook(clearSnow, {
  // 云改用画面里那几缕远的：天空着色器的云格子固定 14 米，正头顶上太大太硬
  sky: { top: '#4f7fd0', horizon: '#ffd2a6', bottom: '#dfe8f6', spread: 0.3, strength: 1, clouds: { cover: 0 } },
  // 太阳压得很低、偏暖，山脊一道一道拉出长影子
  sun: { dir: [-0.88, -0.1, 0.24], color: '#ffc07e', strength: 1.45 },
  shade: { up: '#8ea9ea', down: '#6f83cc', strength: 0.46 },
  fog: { color: '#d9d6ea', near: 80, far: 800, max: 0.62 },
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
  terrain: { ...snowLand, far: 900 },
  stage: stages.wide,
  frame: (clock) => ({
    cam: wideCam(clock, 0.1),
    look: blackOut(flashIn(dawn, clock.sec, { hold: 0.12, fade: 0.8 }), clock.left, { hold: 0.25, fade: 0.9 }),
    near: 0.3,
    far: 1200,
  }),
});
