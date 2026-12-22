// S25a 雪山：和 S09 同一个机位。巨山没了，是一座干净的雪山，清晨的斜光；山顶半埋着一颗裂了的南瓜头。只给两拍，镜头一路往山顶推，踩着拍子直接切到 S25b 那张脸。
// 原来是一口气推 6.4 秒，前面一两秒就切一次，到这里节奏一下慢下来（用户 12-22「和前面切换画面来讲，节奏相对太慢了」）。
import type { V3 } from '@engine/core/坐标.ts';
import { lerp, smoothstep } from '@engine/core/数学.ts';
import { snowLand, stages } from '../../地点/舞台表.ts';
import { clearSnow, mixLook } from '../../演出/布光.ts';
import { glowIn } from '../../演出/卡点.ts';
import { beatAt, hitPulse } from '../../演出/节拍.ts';
import { defineShot } from '../../演出/镜头.ts';
import { wideCam } from '../S09-血肉巨山/镜头.ts';
import { buried } from '../S24b-埋葬/镜头.ts';
import { headAt, peakCuts } from './山顶台阶.ts';

/** 眼里那点光：切到脸上还亮着，往下暗；第 4 拍最后亮一下，下一小节第 1 拍灭掉，是全片最后一个动作。收真实的全片秒 */
export const emberAt = (sec: number) => {
  const flare = beatAt(25, 4), out = beatAt(26);
  return (lerp(1, 0.42, smoothstep(beatAt(25, 3) + 0.15, flare - 0.06, sec)) + 0.6 * hitPulse(sec, flare, 0.36, 0.13)) * (1 - smoothstep(flare + 0.14, out, sec));
};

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
/** 两镜共用的地形：山尖削平，放得下那颗头 */
export const peakLand = { ...snowLand, far: 900, cutouts: peakCuts };
/** 脸的中心（舞台坐标） */
export const face: V3 = [headAt[0], headAt[1], headAt[2] + 14];

export default defineShot({
  key: 'S25a-雪山',
  bar: 25,
  beats: 2,
  terrain: peakLand,
  stage: stages.wide,
  frame: (clock) => {
    // 开头和 S09 一模一样，越推越快。抬头要跟上，不然山顶先跑出画。这时配乐在淡，镜头不逐拍顿
    const wide = wideCam(clock, 0, { punch: 0 }), run = clock.k ** 1.4, tilt = 0.62 * run;
    return {
      cam: { ...wide, tgt: [lerp(wide.tgt[0], face[0], tilt), lerp(wide.tgt[1], face[1], tilt), lerp(wide.tgt[2], face[2], tilt)], lens: wide.lens * (1 + 0.6 * run) },
      look: glowIn(dawn, clock.sec, { fade: 0.34, ...buried }),
      near: 0.3,
      far: 1200,
    };
  },
});
