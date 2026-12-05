// 核对-李樱关节的视图表（纯数据，段.ts 也读），一秒一个视图：李樱的肘连续弯、头仰俯时补的脖子（库/角色/李樱.tsx，用户 12-05 定）从正面、侧面、低机位仰拍各看一遍。
// 坐标照场景约定（Z 朝上：x 东、y 北、z 上，单位格），人都面朝南（−y）；一排人横排（x）给正面、低机位看，竖排（y）给侧面看。
import type { CheckShot } from '@engine/段/核对段.ts';
import { standPose, type FigurePose } from '@库/角色/骨架姿势.ts';

export type Person = { pose: FigurePose };
export type View = CheckShot & { name: string; note?: string; people: Person[] };

const SPACING = 1.8;
/** 第 i 个人（共 n 个）站在哪：横排从西到东，竖排从北到南 */
const slot = (i: number, n: number, along: 'x' | 'y'): number[] => {
  const offset = ((n - 1) / 2 - i) * SPACING;
  return along === 'x' ? [-offset, 0, 0] : [0, offset, 0];
};
const facingSouth = (loc: number[], extra: Partial<FigurePose>): FigurePose => ({ ...standPose(loc), yaw: 180, ...extra });

const ELBOWS = [0, 45, 90, 120, 150] as const;
// 上臂往前抬 15°、往外张一点，前臂往前弯（四段收刀那样肘冲前、前臂冲镜头）
const elbowRow = (along: 'x' | 'y'): Person[] =>
  ELBOWS.map((elbow, i) => ({ pose: facingSouth(slot(i, ELBOWS.length, along), { armR: 15, armL: 15, armRRoll: -8, armLRoll: -8, elbowR: elbow, elbowL: elbow }) }));
// 膝（用户 12-05 看 6-风矢借道 收刀那一镜报膝不连续）：大腿往前抬膝角的一半、小腿往后折，像蹲下那样
const KNEES = [0, 45, 90, 120, 150] as const;
const kneeRow = (along: 'x' | 'y'): Person[] =>
  KNEES.map((knee, i) => ({ pose: facingSouth(slot(i, KNEES.length, along), { legR: knee / 2, legL: knee / 2, kneeR: knee, kneeL: knee }) }));
const PITCHES = [-40, -20, 0, 20, 40] as const;
const headRow = (along: 'x' | 'y'): Person[] => PITCHES.map((headPitch, i) => ({ pose: facingSouth(slot(i, PITCHES.length, along), { headPitch }) }));
// 仰俯 ±40° 和左右转 ±25° 的四种组合，外加只转头不仰俯（脖子不画、头不缩）
const TILT_TURN = [
  [-40, -25],
  [-40, 25],
  [40, -25],
  [40, 25],
  [0, 25],
] as const;
const tiltTurnRow = (along: 'x' | 'y', twist = 0): Person[] =>
  TILT_TURN.map(([headPitch, headYaw], i) => ({ pose: facingSouth(slot(i, TILT_TURN.length, along), { headPitch, headYaw, twist }) }));
const single = (extra: Partial<FigurePose>): Person[] => [{ pose: facingSouth([0, 0, 0], extra) }];
const SHOULDER_POSES: Partial<FigurePose>[] = [
  { armR: 45, armL: 45 },
  { armR: 90, armL: 90, armRRoll: -20, armLRoll: -20 },
  { armR: 150, armL: 150, armRRoll: -10, armLRoll: -10 },
  { armR: -40, armL: -40 },
  { armR: -37, armRRoll: 14, elbowR: 116, armL: 43, armLRoll: 8, elbowL: 2, twist: 30 },
];

const front: CheckShot = { eye: [0, -16, 1.3], target: [0, 0, 1.0], fov: 30 };
const rightSide: CheckShot = { eye: [-16, 0, 1.3], target: [0, 0, 1.0], fov: 30 };
const leftSide: CheckShot = { eye: [16, 0, 1.3], target: [0, 0, 1.0], fov: 30 };
const lowFront: CheckShot = { eye: [0, -11, 0.25], target: [0, 0, 1.45], fov: 30 };
const lowRight: CheckShot = { eye: [-11, -1.5, 0.3], target: [0, 0, 1.5], fov: 30 };

export const views: readonly View[] = [
  { name: '肘-正面', ...front, people: elbowRow('x'), note: '从左到右肘 0、45、90、120、150°（两臂同角）' },
  { name: '肘-右侧', ...rightSide, people: elbowRow('y'), note: '从他右手边看，左到右肘 0～150°' },
  { name: '肘-左侧', ...leftSide, people: elbowRow('y'), note: '从他左手边看（铜管、钢箍、齿轮那边），右到左肘 0～150°' },
  { name: '肘-低机位仰拍', ...lowFront, people: elbowRow('x') },
  { name: '肘-近看90-右前斜', eye: [-2.6, -3.4, 1.5], target: [0, 0, 1.15], fov: 30, people: single({ armR: 15, armL: 15, armRRoll: -8, armLRoll: -8, elbowR: 90, elbowL: 90 }) },
  { name: '肘-近看150-左前低', eye: [2.4, -3.2, 0.6], target: [0, 0, 1.2], fov: 30, people: single({ armR: 15, armL: 15, armRRoll: -8, armLRoll: -8, elbowR: 150, elbowL: 150 }) },
  { name: '肘-近看120-背后', eye: [1.6, 3.4, 1.7], target: [0, 0, 1.15], fov: 30, people: single({ armR: 15, armL: 15, armRRoll: -8, armLRoll: -8, elbowR: 120, elbowL: 120 }), note: '肘外侧（后面）的弧' },
  { name: '头仰俯-正面低机位', ...lowFront, people: headRow('x'), note: '从左到右头仰俯 −40、−20、0、20、40°（负 = 低头）' },
  { name: '头仰俯-右侧', ...rightSide, people: headRow('y') },
  { name: '头仰俯-右侧低机位', ...lowRight, people: headRow('y') },
  { name: '仰俯加转头-正面低机位', ...lowFront, people: tiltTurnRow('x'), note: '仰俯/转头：−40/−25、−40/25、40/−25、40/25、0/25' },
  { name: '仰俯加转头-右侧低机位', ...lowRight, people: tiltTurnRow('y') },
  { name: '仰俯加转头-胸扭30-正面低机位', ...lowFront, people: tiltTurnRow('x', 30), note: '同上，胸再扭 30°（头、胳膊跟着胸转）' },
  { name: '近看-仰40转-25-低机位', eye: [1.2, -2.6, 0.9], target: [0, 0, 1.6], fov: 30, people: single({ headPitch: 40, headYaw: -25 }), note: '6-迫击炮 519 那样从下往上拍' },
  // 肩块（用户 12-05 看 1034 帧报肩和胳膊错开）：胳膊往前抬、往外张、往后摆，各从前斜、后斜看
  { name: '肩-抬臂一排-右前斜', eye: [-9, -11, 2.6], target: [0, 0, 1.2], fov: 30, people: SHOULDER_POSES.map((extra, i) => ({ pose: facingSouth(slot(i, SHOULDER_POSES.length, 'x'), extra) })), note: '左到右：前抬 45、前抬 90 外张 20、上举 150、后摆 −40、6-风矢借道 211 收刀' },
  { name: '肩-抬臂一排-左后斜', eye: [9, 11, 2.6], target: [0, 0, 1.2], fov: 30, people: SHOULDER_POSES.map((extra, i) => ({ pose: facingSouth(slot(i, SHOULDER_POSES.length, 'x'), extra) })) },
  { name: '肩-近看-收刀', eye: [-2.4, -2.6, 1.9], target: [0, 0, 1.4], fov: 30, people: single(SHOULDER_POSES[4]!), note: '6-风矢借道 211 的胳膊：右臂 −37/roll 14/肘 116，左臂 43/roll 8' },
  { name: '近看-俯40-低机位侧', eye: [-2.2, -2.2, 0.9], target: [0, 0, 1.6], fov: 30, people: single({ headPitch: -40, armL: 15, armLRoll: 8, elbowL: 15 }), note: '6-古城无声 383 那样低头、从下往上拍头和肩' },
  { name: '膝-右侧', ...rightSide, people: kneeRow('y'), note: '从他右手边看，左到右膝 0、45、90、120、150°（大腿前抬膝角一半）' },
  { name: '膝-左前斜低机位', eye: [9, -11, 0.4], target: [0, 0, 0.6], fov: 30, people: kneeRow('x'), note: '左大腿外侧的齿轮那边' },
  { name: '膝-近看120-右后斜', eye: [-2.4, 2.8, 0.7], target: [0, 0, 0.5], fov: 30, people: single({ legR: 60, legL: 60, kneeR: 120, kneeL: 120 }), note: '膝窝' },
];
