// 原声（抖音 7704882515224457321《我参加了我的葬礼》去杂音版，从原片 2.980 秒截起，17.639 秒）的节拍网格与 8 句歌词时间表。纯模块。
// 出处：beat_this 实测（33 拍线性拟合最大残差 15.6 ms）+ Qwen3-ForcedAligner 逐句对齐，2026-12-07。秒数均相对去杂音 wav 文件头（0 = 文件头）。
// 整曲恰好 8 个 4/4 拍整小节（每拍 0.55003 秒，每小节 2.200 秒），1 句歌词占 1 个整小节，小节下拍即是换句与换镜的自然卡点。

export const beatGrid = {
  /** 第 0 拍（第一个强拍） */
  firstBeat: 0.035,
  beatSec: 0.55003,
  beatsPerBar: 4,
  bpm: 109.09,
} as const;

/** 去杂音成品音频时长（秒） */
export const songDurSec = 17.639;

export type LyricSentence = {
  序: number;
  text: string;
  /** 本句分成前后两个短语，用于双行/竖排歌词动效与半小节节奏强调 */
  phrases: readonly [string, string];
  leadIn?: number;
  起: number;
  止: number;
};

export const sentences: readonly LyricSentence[] = [
  { 序: 1, text: '我参加了我的葬礼', phrases: ['我参加了', '我的葬礼'], 起: 0.12, 止: 2.24 },
  { 序: 2, text: '我凝视着我的身体', phrases: ['我凝视着', '我的身体'], 起: 2.44, 止: 4.32 },
  { 序: 3, text: '她静静地躺在那里', phrases: ['她静静地', '躺在那里'], 起: 4.64, 止: 6.56 },
  { 序: 4, text: '像说一切都毫无意义', phrases: ['像说一切', '都毫无意义'], 起: 6.60, 止: 8.79 },
  { 序: 5, text: '窗外有孩童在嬉戏', phrases: ['窗外有', '孩童在嬉戏'], 起: 9.04, 止: 10.96 },
  { 序: 6, text: '他多年后也会在这里', phrases: ['他多年后', '也会在这里'], 起: 11.02, 止: 13.24 },
  { 序: 7, text: '会不会有人能记得', phrases: ['会不会有人', '能记得'], 起: 13.40, 止: 15.40 },
  { 序: 8, text: '终点前风景多么靓丽', phrases: ['终点前风景', '多么靓丽'], 起: 15.44, 止: 17.60 },
];
