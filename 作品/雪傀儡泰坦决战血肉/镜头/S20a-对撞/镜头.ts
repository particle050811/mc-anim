// S20a 对撞：画面从中间劈开，左边几十米高的方块雪崩，右边同样高的血肉浪张着嘴，浪头撞在一起，白和红的碎块冲上天。
// 第 1 拍撞上，红浪的触手扑过去抓住雪；反拍红的往左顶一下；第 2 拍白的猛地往右压过去半步，抓着雪的触手全冻碎。
import { clamp01, easeOutCubic, smoothstep } from '@engine/core/数学.ts';
import { battleMountain } from '../../地点/巨山.ts';
import { fleshLand, stages } from '../../地点/舞台表.ts';
import { betweenCuts, flashIn, liveCam } from '../../手书/卡点.ts';
import { beatAt, hitPulse } from '../../手书/节拍.ts';
import { defineShot } from '../../手书/镜头.ts';
import { battleLook } from '../决战布光.ts';

/** 两浪相撞的地方：泰坦脚前。山脚有六十米宽，再往右，红浪一退就陷进山里看不见了 */
export const clashX = battleMountain.base[0] * 0.14;
export const crash = beatAt(20), shoveBeat = beatAt(20, 2);
/** 接缝这一刻往右偏了几米：反拍被红的顶回来一点，第 2 拍白的压过去，冲过头再落回 */
export const seamShift = (film: number) => {
  const t = film - shoveBeat;
  return -6 * smoothstep(crash + 0.2, crash + 0.42, film) * (1 - smoothstep(shoveBeat - 0.04, shoveBeat + 0.06, film)) + 16 * easeOutCubic(clamp01((t + 0.05) / 0.17)) + (t > 0.12 ? 3 * Math.exp(-(t - 0.12) / 0.12) * Math.sin((t - 0.12) * 20) : 0);
};

export default defineShot({
  key: 'S20a-对撞',
  bar: 20,
  beats: 2,
  terrain: { ...fleshLand, far: 800 },
  stage: stages.battle,
  frame: (clock) => {
    const shoved = hitPulse(clock.film, shoveBeat, 0.16);
    return {
      cam: liveCam({ pos: [clashX, -132, 15], tgt: [clashX + 5, 0, 39], lens: 23.5 }, clock.k, clock.film, { punch: 0.03, weak: betweenCuts, push: 0.07, hits: [crash, shoveBeat], shake: 2 }),
      look: flashIn(
        battleLook(clock.film, 150, {
          rays: { amount: 0.35 + 0.5 * shoved, center: [0.5, 0.52], color: '#ffffff', inner: 0.7, seed: Math.floor(clock.sec / 0.3245) + 40 },
          ink: { fadeFrom: 160, fadeTo: 500 },
          lamps: [
            // 红浪自己的光：浪面从下往上打亮，浪头的牙才跳得出来
            { pos: [clashX + 34, -62, 30], radius: 88, color: '#ff4468', strength: 2.3, wrap: 0.35 },
            { pos: [clashX + 30, -14, 26], radius: 44, color: '#ff3fc0', strength: 1.5, wrap: 0.3 },
            { pos: [clashX + 2, -30, 52], radius: 46, color: '#eaf4ff', strength: 1.2 + 2 * shoved, wrap: 0.3 },
          ],
        }, 0.8),
        clock.sec,
        { hold: 0.03, fade: 0.11 },
      ),
      near: 0.5,
      far: 1200,
    };
  },
});
