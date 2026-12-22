// 配乐 BAIXO XEQUE 的拍网格，全片切点、摆动、重击都从这里取秒数。
// 实测（librosa 起音 + 逐拍低频能量核对）：92.436 拍/分，第 1 小节第 1 拍落在 0.264 秒，第 25 小节第 1 拍一收就没声，后面接的是做出来的尾声。
// 结构：前奏 1–4 小节，高潮一 5–12，间奏 13–16，高潮二 17–24，尾奏 25。
// 高潮段一小节的重音：低音踩在每一拍上，反拍（第 1.5、2.5、3.5、4.5 拍）是一声脆的拍击。切镜和重击落在拍上，别的动作照自己的快慢走，不硬卡（用户 12-22「稍微流畅连续一点」「不要硬卡点」）。
// 这里的冲量两头都是圆的，没有一帧跳上去的地方：一帧到位、接着定住，看着就是卡顿。
import { smoothstep } from '@engine/core/数学.ts';

export const beatsPerMinute = 92.436;
export const beatSec = 60 / beatsPerMinute;
export const barSec = beatSec * 4;
export const firstBeatSec = 0.264;
/** 全片总长：第 25 小节起接「远去尾声」，配乐用 6 秒淡到没有，最后只剩风声。雪山这一镜 6.4 秒，8.4 秒时用户嫌「略微有点漫长」（12-22） */
export const filmSec = 69;

/** 第 bar 小节第 beat 拍的秒数，都从 1 数，beat 可带小数（2.5 = 第 2 拍后的反拍） */
export const beatAt = (bar: number, beat = 1) => firstBeatSec + (bar - 1) * barSec + (beat - 1) * beatSec;

/** 全片秒 → 从第 1 小节第 1 拍算起过了几拍（带小数，之前是负的） */
export const beatsAt = (sec: number) => (sec - firstBeatSec) / beatSec;

/** 离上一拍过了几拍，0 ≤ x < 1 */
export const beatPhase = (sec: number) => {
  const b = beatsAt(sec);
  return b - Math.floor(b);
};

/** 每拍鼓起来一下再落回去，0～1，拍上最高。decay 越大越窄；offset 0.5 鼓在反拍上 */
export const beatPulse = (sec: number, decay = 5, offset = 0) => Math.exp(-0.32 * decay * (1 - Math.cos(2 * Math.PI * (beatsAt(sec) - offset))));

/** 某一时刻来一下，0～1：前 rise 秒涨上去，之后衰减，decaySec 是落到四成的秒数 */
export const hitPulse = (sec: number, hitSec: number, decaySec = 0.12, rise = 0.08) => {
  const t = sec - hitSec, x = (2 * t) / decaySec;
  return t < 0 ? smoothstep(-rise, 0, t) : (1 + x) * Math.exp(-x);
};
