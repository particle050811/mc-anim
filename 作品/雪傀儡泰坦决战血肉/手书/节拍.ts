// 配乐 BAIXO XEQUE 的拍网格，全片切点、摆动、重击都从这里取秒数。
// 实测（librosa 起音 + 逐拍低频能量核对）：92.436 拍/分，第 1 小节第 1 拍落在 0.264 秒，全长 65.41 秒，正好 25 小节出头。
// 结构：前奏 1–4 小节，高潮一 5–12，间奏 13–16，高潮二 17–24，尾奏 25。
// 高潮段一小节的重音：低频踩在每一拍上，反拍（第 1.5、2.5、3.5、4.5 拍）是中高频刺音。打击画面落在拍上，碎屑和回弹落在反拍上。
export const beatsPerMinute = 92.436;
export const beatSec = 60 / beatsPerMinute;
export const barSec = beatSec * 4;
export const firstBeatSec = 0.264;
export const musicSec = 65.41;
/** 全片总长：配乐收尾后画面和风声再留约 3 秒 */
export const filmSec = 68.5;

/** 第 bar 小节第 beat 拍的秒数，都从 1 数，beat 可带小数（2.5 = 第 2 拍后的反拍） */
export const beatAt = (bar: number, beat = 1) => firstBeatSec + (bar - 1) * barSec + (beat - 1) * beatSec;

/** 全片秒 → 从第 1 小节第 1 拍算起过了几拍（带小数，之前是负的） */
export const beatsAt = (sec: number) => (sec - firstBeatSec) / beatSec;

/** 离上一拍过了几拍，0 ≤ x < 1 */
export const beatPhase = (sec: number) => {
  const b = beatsAt(sec);
  return b - Math.floor(b);
};

/** 每拍打一下、随后衰减的冲量，1 → 0。decay 是每拍衰减的快慢；offset 0.5 打在反拍上 */
export const beatPulse = (sec: number, decay = 5, offset = 0) => {
  const b = beatsAt(sec) - offset;
  return Math.exp(-decay * (b - Math.floor(b)));
};

/** 某一时刻打一下、随后衰减。decaySec 是衰减到 1/e 的秒数，时刻之前是 0 */
export const hitPulse = (sec: number, hitSec: number, decaySec = 0.12) => (sec < hitSec ? 0 : Math.exp(-(sec - hitSec) / decaySec));
