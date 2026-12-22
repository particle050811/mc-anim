// 配乐 BAIXO XEQUE 的拍网格，全片切点、摆动、重击都从这里取秒数。
// 实测（librosa 起音 + 逐拍低频能量核对）：92.436 拍/分，第 1 小节第 1 拍落在 0.264 秒，第 25 小节第 1 拍一收就没声，后面接的是做出来的尾声。
// 结构：前奏 1–4 小节，高潮一 5–12，间奏 13–16，高潮二 17–24，尾奏 25。
// 高潮段一小节的重音：低音踩在每一拍上，反拍（第 1.5、2.5、3.5、4.5 拍）是一声脆的拍击。
// 两个钟：真实时间和「演戏的钟」。演戏的钟每拍和真实时间对齐一次，临近拍点走得快，两拍中间慢下来。人、巨山、触手的动作照匀速写，拿演戏的钟去查，就有了踩拍的顿挫；
// 镜头.ts 交给各镜的 film 都是演戏的钟。花草、风雪、孢子、眼睛不跟拍子，用 realSec 换回真实时间。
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

/**
 * 动作的顿挫几成：0 从头到尾匀着走，1 一拍一停。用户 12-22 两头都看过：全停「卡点有点太刻意了，导致画面都有点卡顿」，匀着走「卡点停顿感有点太弱了」，要「一个介于中间版本的」。
 * 按拍上最快 ÷ 拍间的倍数定的：上一版中位 7.8 倍，匀着走 2 倍，中间约 4 倍。动作表本来就踩着拍写，这里给一点就够；摇摆、走步另有自己的比例（摆动.ts 的 landing）
 */
const grip = 0.2;
/** 走得最快的那一刻比拍点早几拍：动作赶在拍点上到位 */
const early = 0.06;
/** 一拍里的快慢：均值 1 的一个窄峰，拆成几次谐波，快的那段前后各约十分之一拍 */
const peak = [1.727, 1.137, 0.59, 0.25, 0.09] as const;
const gained = (b: number) => peak.reduce((sum, a, i) => sum + (a * Math.sin(2 * Math.PI * (i + 1) * b)) / (2 * Math.PI * (i + 1)), 0);
/** 演戏的钟，按拍数 */
const actBeats = (b: number) => b + grip * (gained(b + early) - gained(early));
/** 真实的全片秒 → 演戏的钟（全片秒） */
export const actSec = (sec: number) => firstBeatSec + actBeats(beatsAt(sec)) * beatSec;
/** 演戏的钟倒着查，一拍分 256 格，格子之间连直线。一拍一个来回，存一拍就够 */
const backTable = Array.from({ length: 257 }, (_, i) => {
  let [low, high] = [-0.5, 1.5];
  for (let k = 0; k < 40; k++) actBeats((low + high) / 2) < i / 256 ? (low = (low + high) / 2) : (high = (low + high) / 2);
  return (low + high) / 2;
});
/** 演戏的钟（全片秒）→ 真实的全片秒 */
export const realSec = (act: number) => {
  const b = beatsAt(act), whole = Math.floor(b), at = (b - whole) * 256, i = Math.min(255, Math.floor(at));
  return firstBeatSec + (whole + backTable[i]! + (backTable[i + 1]! - backTable[i]!) * (at - i)) * beatSec;
};

/** 演戏的钟这一刻，真实时间里离上一拍过了几拍，0 ≤ x < 1 */
export const beatPhase = (act: number) => {
  const b = beatsAt(realSec(act));
  return b - Math.floor(b);
};

/** 每拍亮一下、随后衰减，0～1：拍前 rise 拍涨上去，拍上最高，rise 给 0 就是拍点那一帧直接跳上去。decay 是每拍衰减的快慢；offset 0.5 打在反拍上。收演戏的钟 */
export const beatPulse = (act: number, decay = 5, offset = 0, rise = 0.11) => {
  const b = beatsAt(realSec(act)) - offset, f = b - Math.floor(b);
  return Math.max(Math.exp(-decay * f), rise > 0 ? smoothstep(1 - rise, 1, f) : 0);
};

/** 某一时刻来一下，0～1：前 rise 秒涨上去，之后衰减，decaySec 是落到四成的秒数。两头都是圆的，没有一帧跳上去的地方 */
export const hitPulse = (sec: number, hitSec: number, decaySec = 0.12, rise = 0.08) => {
  const t = sec - hitSec, x = (2 * t) / decaySec;
  return t < 0 ? smoothstep(-rise, 0, t) : (1 + x) * Math.exp(-x);
};
