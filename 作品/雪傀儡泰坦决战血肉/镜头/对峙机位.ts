// 对峙四镜（S05～S08）的共用机位：主角背影居中，画面下半，敌人在它前方黑暗里排开（参考片 10.5 秒以后每一镜都是这个站位，敌人越换越大）。
import type { Cam } from '@engine/core/机位.ts';
import { mixLook, redDark, type Look } from '../手书/布光.ts';
import { liveCam, type CamMotion } from '../手书/卡点.ts';
import type { ShotClock } from '../手书/镜头.ts';

export const faceCam = (clock: ShotClock, motion: CamMotion = {}): Cam => liveCam({ pos: [0, -7.1, 1.15], tgt: [0, 0, 1.56], lens: 42 }, clock.k, clock.film, { punch: 0.035, weak: 0.9, push: 0.05, ...motion });

/** 主角身上的光：一盏贴着背后下方的白光，把雪身推到近白，顺带照亮脚边一圈地；南瓜底下亮、顶上暗 */
export const faceLook = (glow = 1): Look =>
  mixLook(redDark, {
    lamps: [
      { pos: [0, -1.5, 0.25], radius: 3.3, color: '#fff4e4', strength: 3.6 * glow, wrap: 0.2 },
      { pos: [0, -0.9, 1.05], radius: 1.7, color: '#ffc46a', strength: 2.2 * glow, wrap: 0.3 },
    ],
    bloom: { strength: 1.15, threshold: 0.75 },
    // 背后的肉壁压进黑里，敌人才跳得出来
    fog: { color: '#0c0409', near: 9, far: 34, max: 0.93 },
    focus: { dist: 7.6, depth: 5, blur: 5 },
  });
