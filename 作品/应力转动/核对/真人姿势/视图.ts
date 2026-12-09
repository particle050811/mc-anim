// 核对-真人姿势 的视图表（纯数据，段.ts 也读）：一秒一个视图，一个视图就是拼图里的一格。分六类，每类三种格子：
//   现状 = 全片现在的姿势（现状.ts）；真人 = 真人动捕这一帧，左边画真人骨架（按方块人身高缩放）、右边换算到方块人（库/角色/动捕换算.ts，不改一个数）；
//   方块风 = 照真人改过、留着方块人味道的版本（方块风.ts）。同一类同一种机位的格子机位一样，人都面朝 −y（yaw 180）。
// 坐标照场景约定（Z 朝上，单位格）。拼图、结论见 .agents/memory/画面/方块人姿势.md。
import type { CheckShot } from '@engine/段/核对段.ts';
import { MOCAP_SETS, mocapSetOf, type MocapRef, type View, type Who } from './类型.ts';

export type { View } from './类型.ts';

type Shot = Pick<CheckShot, 'eye' | 'target' | 'fov'>;
/** 正面偏左 30°（看人的左前方）、略俯 */
const FRONT: Shot = { eye: [3.1, -5.05, 1.5], target: [0, 0, 0.95], fov: 31 };
/** 从人的右手边看侧面 */
const SIDE: Shot = { eye: [-6.0, -0.45, 1.15], target: [0, 0, 0.92], fov: 31 };
/** 封面那一镜：6-拆恼鬼 第 278 帧「封面机位」（位 [-140.7, 25.23, 7.4]、看 [-141.45, 22.4, 7.9]、22 毫米）换到李樱的身体坐标里，人朝 yaw 180 时的样子 */
const COVER: Shot = { eye: [1.937, -2.373, 0.889], target: [0.003, -0.175, 1.389], fov: 49.4 };

/** 离地的人抬高 lift 格时，机位跟着抬 */
const lifted = (s: Shot, lift: number): Shot => ({ ...s, eye: [s.eye[0], s.eye[1], s.eye[2] + lift], target: [s.target[0], s.target[1], s.target[2] + lift] });
/** 机位画面里往右挪 d 格的地面坐标（两个人并排） */
const beside = (s: Shot, d: number): [number, number] => {
  const [dx, dy] = [s.target[0] - s.eye[0], s.target[1] - s.eye[1]];
  const n = Math.hypot(dx, dy);
  return [(dy / n) * d, (-dx / n) * d];
};

const film = (cat: string, key: string, who: Who, shot: Shot, o: { lift?: number; note?: string; tag?: string } = {}): View => ({
  name: `${cat}｜现状｜${o.tag ?? key}`,
  note: o.note,
  ...lifted(shot, o.lift ?? 0),
  actors: [{ who, film: key, lift: o.lift }],
});
/** 真人这一帧：左真人骨架、右换算到方块人（离地的照换算出来的高度，lift 再整体抬）。不能进仓库的数据集在格子上写明 */
const real = (cat: string, tag: string, ref: MocapRef, who: Who, shot: Shot, o: { lift?: number; grip?: boolean; bow?: { pull: number; nocked: boolean } } = {}): View => {
  const s = lifted(shot, o.lift ?? 0);
  const set = MOCAP_SETS[mocapSetOf(ref)];
  return {
    name: `${cat}｜真人｜${tag}`,
    note: `${ref.clip} 第 ${ref.frame} 帧（${set.license}${set.repo ? '' : '，只本地看、换算的数不进仓库'}）：左 真人骨架（按身高缩放）、右 换算到方块人`,
    ...s,
    actors: [
      { mocap: ref, at: beside(s, -0.75), lift: o.lift },
      { who, mocap: ref, at: beside(s, 0.75), lift: o.lift, ...(o.grip ? { grip: true } : {}), ...(o.bow ? { bow: o.bow } : {}) },
    ],
  };
};
const blocky = (cat: string, key: string, who: Who, shot: Shot, o: { lift?: number; tag?: string } = {}): View => ({
  name: `${cat}｜方块风｜${o.tag ?? key}`,
  ...lifted(shot, o.lift ?? 0),
  actors: [{ who, blocky: key, lift: o.lift }],
});

const AIR = 0.6;
const SPIN = '空中旋斩';
const IAI = '居合横斩';
const JUMP = '起跳落地';
const RUN = '冲刺';
const BOW = '拉弓';
const HIT = '挨打击飞';
const CUT = 'BandaiNamco/dataset-1_slash_normal_001';

export const views: readonly View[] = [
  // ---- 空中旋斩：封面那一下、旋斩、团身，和真人原地转体跳、旋踢、旋子、后空翻 ----
  film(SPIN, '封面278', '李樱', COVER, { lift: AIR, tag: '封面278（封面机位）', note: '6-拆恼鬼 第 278 帧的姿势，封面机位（没有特效、场景）' }),
  film(SPIN, '封面278', '李樱', SIDE, { lift: AIR, tag: '封面278（侧面）' }),
  film(SPIN, '旋斩蓄215', '李樱', FRONT, { lift: AIR }),
  film(SPIN, '旋斩出手220', '李樱', FRONT, { lift: AIR }),
  film(SPIN, '空中旋身斩', '李樱', FRONT, { lift: AIR }),
  film(SPIN, '团身', '李樱', FRONT, { lift: AIR }),
  film(SPIN, '团身', '李樱', SIDE, { lift: AIR, tag: '团身（侧面）' }),
  real(SPIN, '转体跳 360·空中', { clip: 'CMU/105_60', frame: 184 }, '李樱', FRONT, { lift: 0.3 }),
  real(SPIN, '旋踢 540·空中', { clip: 'CMU/90_05', frame: 272 }, '李樱', FRONT, { lift: 0.3 }),
  real(SPIN, '旋踢 540·空中（封面机位）', { clip: 'CMU/90_05', frame: 272 }, '李樱', COVER, { lift: 0.3 }),
  real(SPIN, '旋子转体·空中', { clip: 'CMU/85_01', frame: 592 }, '李樱', FRONT, { lift: 0.3 }),
  real(SPIN, '转身踢·空中', { clip: 'CMU/87_01', frame: 248 }, '李樱', FRONT, { lift: 0.3 }),
  real(SPIN, '后空翻·团最紧', { clip: 'CMU/88_01', frame: 68 }, '李樱', SIDE, { lift: 0.3 }),
  blocky(SPIN, '封面278', '李樱', COVER, { lift: AIR, tag: '封面278（封面机位）' }),
  blocky(SPIN, '封面278', '李樱', SIDE, { lift: AIR, tag: '封面278（侧面）' }),
  blocky(SPIN, '旋斩蓄215', '李樱', FRONT, { lift: AIR }),
  blocky(SPIN, '团身', '李樱', FRONT, { lift: AIR }),
  blocky(SPIN, '团身', '李樱', SIDE, { lift: AIR, tag: '团身（侧面）' }),
  // ---- 居合拔刀、横斩：真人是双手刀上步斩（Bandai Namco）、剑道切返（SFU） ----
  film(IAI, '居合预备', '李樱', FRONT),
  film(IAI, '居合蓄', '李樱', FRONT),
  film(IAI, '居合蓄', '李樱', SIDE, { tag: '居合蓄（侧面）' }),
  film(IAI, '居合出手', '李樱', FRONT),
  film(IAI, '横斩预备', '李樱', FRONT),
  film(IAI, '横斩出手', '李樱', FRONT),
  real(IAI, '持刀架势', { clip: CUT, frame: 0 }, '李樱', FRONT, { grip: true }),
  real(IAI, '持刀架势（侧面）', { clip: CUT, frame: 0 }, '李樱', SIDE, { grip: true }),
  real(IAI, '举刀过头', { clip: CUT, frame: 54 }, '李樱', FRONT, { grip: true }),
  real(IAI, '劈下', { clip: CUT, frame: 68 }, '李樱', FRONT, { grip: true }),
  real(IAI, '劈完定住', { clip: CUT, frame: 84 }, '李樱', FRONT, { grip: true }),
  real(IAI, '剑道切返·劈到底（SFU）', { clip: 'SFU/0015_Kirikaeshi001', frame: 800 }, '李樱', FRONT, { grip: true }),
  blocky(IAI, '居合预备', '李樱', FRONT),
  blocky(IAI, '居合预备', '李樱', SIDE, { tag: '居合预备（侧面）' }),
  blocky(IAI, '居合出手', '李樱', FRONT),
  blocky(IAI, '横斩出手', '李樱', FRONT),
  // ---- 起跳、腾空、落地缓冲 ----
  film(JUMP, '起跳蹲', '李樱', SIDE),
  film(JUMP, '起跳蹬', '李樱', SIDE),
  film(JUMP, '腾空跨步', '李樱', SIDE, { lift: AIR }),
  film(JUMP, '腾空舒展', '李樱', SIDE, { lift: AIR }),
  film(JUMP, '腾空舒展', '李樱', FRONT, { lift: AIR, tag: '腾空舒展（正面）' }),
  film(JUMP, '下落', '李樱', SIDE, { lift: AIR }),
  film(JUMP, '落地触地', '李樱', SIDE),
  film(JUMP, '落地最深', '李樱', SIDE),
  film(JUMP, '超级英雄落地', '李樱', SIDE),
  real(JUMP, '纵跳·蹲到底', { clip: 'CMU/16_01', frame: 100 }, '李樱', SIDE),
  real(JUMP, '立定跳远·蹲', { clip: 'CMU/16_07', frame: 208 }, '李樱', SIDE),
  real(JUMP, '纵跳·蹬离地', { clip: 'CMU/16_01', frame: 128 }, '李樱', SIDE),
  real(JUMP, '立定跳远·最高', { clip: 'CMU/16_07', frame: 268 }, '李樱', SIDE),
  real(JUMP, '跳下台·空中', { clip: 'CMU/82_04', frame: 282 }, '李樱', SIDE),
  real(JUMP, '纵跳·触地', { clip: 'CMU/16_01', frame: 180 }, '李樱', SIDE),
  real(JUMP, '立定跳远·缓冲最深', { clip: 'CMU/16_07', frame: 324 }, '李樱', SIDE),
  real(JUMP, '跳下台·缓冲最深', { clip: 'CMU/82_04', frame: 330 }, '李樱', SIDE),
  blocky(JUMP, '起跳蹲', '李樱', SIDE),
  blocky(JUMP, '腾空', '李樱', SIDE, { lift: AIR }),
  blocky(JUMP, '腾空', '李樱', FRONT, { lift: AIR, tag: '腾空（正面）' }),
  blocky(JUMP, '落地缓冲', '李樱', SIDE),
  // ---- 冲刺 ----
  film(RUN, '起跑压', '李樱', SIDE),
  film(RUN, '起跑蹬', '李樱', SIDE),
  film(RUN, '疾跑落地', '李樱', SIDE),
  film(RUN, '疾跑撑地中', '李樱', SIDE),
  film(RUN, '疾跑腾空', '李樱', SIDE),
  film(RUN, '冲刺前倾', '李樱', SIDE),
  real(RUN, '起跑·第一步蹬', { clip: 'CMU/143_03', frame: 162 }, '李樱', SIDE),
  real(RUN, '起跑·第二步', { clip: 'CMU/143_03', frame: 180 }, '李樱', SIDE),
  real(RUN, '全速·撑地', { clip: 'CMU/143_01', frame: 12 }, '李樱', SIDE),
  real(RUN, '全速·腾空', { clip: 'CMU/143_01', frame: 24 }, '李樱', SIDE),
  real(RUN, '加速·蹬地（LaFAN1）', { clip: 'LaFAN1/sprint1_subject2', frame: 2915 }, '李樱', SIDE),
  real(RUN, '加速·腾空（LaFAN1）', { clip: 'LaFAN1/sprint1_subject2', frame: 2918 }, '李樱', SIDE),
  blocky(RUN, '起跑', '李樱', SIDE),
  blocky(RUN, '疾跑·蹬地', '李樱', SIDE),
  blocky(RUN, '疾跑·腾空', '李樱', SIDE),
  blocky(RUN, '疾跑·落地', '李樱', SIDE),
  // ---- 拉弓（黄叛左手弓） ----
  film(BOW, '搭箭', '黄叛', FRONT),
  film(BOW, '拉满', '黄叛', FRONT),
  film(BOW, '拉满', '黄叛', SIDE, { tag: '拉满（侧面）' }),
  film(BOW, '放箭', '黄叛', FRONT),
  real(BOW, '举弓', { clip: 'CMU/79_86', frame: 300 }, '黄叛', FRONT, { bow: { pull: 0.2, nocked: true } }),
  real(BOW, '拉满', { clip: 'CMU/79_86', frame: 432 }, '黄叛', FRONT, { bow: { pull: 1, nocked: true } }),
  real(BOW, '拉满（侧面）', { clip: 'CMU/79_86', frame: 432 }, '黄叛', SIDE, { bow: { pull: 1, nocked: true } }),
  blocky(BOW, '拉满', '黄叛', FRONT),
  blocky(BOW, '拉满', '黄叛', SIDE, { tag: '拉满（侧面）' }),
  // ---- 挨打后仰、被击飞 ----
  film(HIT, '轻击', '黄叛', SIDE),
  film(HIT, '重击后仰', '黄叛', SIDE),
  film(HIT, '后仰', '黄叛', SIDE),
  film(HIT, '打飞出手', '黄叛', SIDE, { lift: AIR }),
  film(HIT, '打飞翻滚', '黄叛', SIDE, { lift: AIR }),
  film(HIT, '背后挨抽', '黄叛', SIDE, { lift: AIR }),
  real(HIT, '被推·往后仰（LaFAN1）', { clip: 'LaFAN1/pushAndFall1_subject1', frame: 4746 }, '黄叛', SIDE),
  real(HIT, '脚下被抽走·往后倒', { clip: 'CMU/90_18', frame: 100 }, '黄叛', SIDE),
  real(HIT, '往后摔·着地前', { clip: 'CMU/90_18', frame: 124 }, '黄叛', SIDE),
  real(HIT, '踩滑·两脚飞起', { clip: 'CMU/90_17', frame: 404 }, '黄叛', SIDE),
  blocky(HIT, '重击后仰', '黄叛', SIDE),
  blocky(HIT, '打飞', '黄叛', SIDE, { lift: AIR }),
];
