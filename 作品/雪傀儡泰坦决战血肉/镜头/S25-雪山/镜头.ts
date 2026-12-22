// S25 雪山：和 S09 同一个机位。巨山没了，是一座干净的雪山，清晨的斜光；山顶半埋着一颗裂了的南瓜头，后半段镜头慢慢推上去，眼里最后一点光逐拍弱下去、灭掉。配乐收尾后风声接着，留到片尾。
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, easeInOutSine, lerp, smoothstep } from '@engine/core/数学.ts';
import { mountainOn } from '../../地点/巨山.ts';
import { snowLand, stages } from '../../地点/舞台表.ts';
import { clearSnow, mixLook } from '../../手书/布光.ts';
import { blackOut, flashIn } from '../../手书/卡点.ts';
import { beatAt, beatsAt, filmSec } from '../../手书/节拍.ts';
import { defineShot } from '../../手书/镜头.ts';
import { wideCam } from '../S09-血肉巨山/镜头.ts';

const { seat } = mountainOn('wide');
/** 山尖削掉、剩下的平台离坐面几米。原来的山尖太窄，南瓜一放两个角就悬在外面，边上还有一圈八九米高的雪疙瘩挡脸；削到这一层，平台半径十六米，四周留得下一圈雪 */
const flat = 16;
/** 削掉的那一块（游戏坐标，y = 场景 z + 63） */
const peak = [{ from: [-446, 189 + flat + 63, -4790], to: [-386, 318, -4728] }];
/** 南瓜埋在哪（舞台坐标，正下方的雪面）：脸探到平台前沿，从山下才看得见 */
export const headAt: V3 = [seat[0] - 0.5, seat[1] - 2.5, seat[2] + flat];

/** 每一拍开头还剩多亮。最后一拍灭掉，灭在压黑之前，是全片最后一个动作 */
const embers = [1, 0.94, 0.84, 0.7, 0.54, 0.38, 0.2, 0] as const;
/** 眼里那点光：每拍微微一跳，再暗下去一截 */
export const emberAt = (film: number) => {
  const b = Math.max(0, beatsAt(film) - beatsAt(beatAt(25))), i = Math.min(Math.floor(b), embers.length - 1), from = embers[i]!, to = embers[Math.min(i + 1, embers.length - 1)]!;
  return lerp(from, to, smoothstep(0.3, 0.95, b - i)) + 0.22 * from * Math.exp(-6 * (b - i));
};

export const dawn = mixLook(clearSnow, {
  // 云改用画面里那几缕远的：天空着色器的云格子固定 14 米，正头顶上太大太硬
  sky: { top: '#4f7fd0', horizon: '#ffd2a6', bottom: '#dfe8f6', spread: 0.3, strength: 1, clouds: { cover: 0 } },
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
  terrain: { ...snowLand, far: 900, cutouts: peak },
  stage: stages.wide,
  frame: (clock) => {
    // 头一秒和 S09 一模一样，之后镜头原地抬头、慢慢往山顶推，停在那张脸上。抬头要比推近快，不然头会先跑出画
    const wide = wideCam(clock, 0.1), tilt = easeInOutSine(clamp01((clock.sec - 0.9) / 1.6)), closer = easeInOutSine(clamp01((clock.sec - 1.1) / 2.5));
    const face: V3 = [headAt[0], headAt[1], headAt[2] + 3];
    const tgt: V3 = [lerp(wide.tgt[0], face[0], tilt), lerp(wide.tgt[1], face[1], tilt), lerp(wide.tgt[2], face[2], tilt)];
    return {
      cam: { ...wide, tgt, lens: wide.lens * (1 + 3.2 * closer) },
      look: blackOut(flashIn(dawn, clock.sec, { hold: 0.12, fade: 0.5 }), clock.left, { hold: 0.25, fade: 0.9 }),
      near: 0.3,
      far: 1200,
    };
  },
});
