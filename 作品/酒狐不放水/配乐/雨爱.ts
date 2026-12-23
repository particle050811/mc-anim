// 战斗曲《雨爱》DJ 版（用户 12-23 选）的拍网格和段落。纯模块，场时间线从这里推时刻。秒都是音频文件里的秒，片子从 0 秒起放，两边同一个钟。
// 出处：12-23 用 35～130 Hz 的底鼓起音拟合，0～110 秒 244/250 个鼓点落在这张网格上，残差均方根 6 毫秒；beat_this 另认了一遍，强拍落在第 2、6、10… 拍。
// 110 秒以后错开半拍，这部片用不到，没记。歌词是 whisper 分窗认的，只用来认位置（±0.3 秒），不当字幕。
import type { BeatGrid } from '@engine/段/歌网格.ts';

const beatSec = 0.42612;
/** 前两拍是弱起：第 0 小节第一拍 = 文件里第 2 拍（0.877 秒）。140.8 BPM，一小节 1.7045 秒 */
export const beatGrid: BeatGrid = { firstBeat: 0.025 + 2 * beatSec, beatSec, beatsPerBar: 4 };
export const barSec = beatSec * beatGrid.beatsPerBar;

/** 小节、拍（都从 0 数，可带小数）→ 秒 */
export const barAt = (bar: number, beat = 0) => beatGrid.firstBeat + barSec * bar + beatSec * beat;

/** 段落（小节）。人声副歌正好 32 小节；第 32 小节只有头一下底鼓，随后鼓和低频全抽空，第 33 小节第一拍（57.126 秒）重拍砸回来，之后是没有人声的舞曲段 */
export const sections = { chorusA: 0, chorusB: 16, gap: 32, drop: 33 } as const;

/** 各句唱到哪（秒，约数）：排「雨」「透明」「储存」「彩虹」这几处的戏用 */
export const lyricCues = { rainKeepsFalling: 10.0, transparent: 17.4, raindrops: 27.7, storing: 32.0, rainAgain: 37.4, rainbow: 52.0 } as const;
