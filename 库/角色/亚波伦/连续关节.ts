// 亚波伦的连续关节（engine/model/连续弯曲.ts）：肘、膝、袍带的节与节之间弯成连续的弧，不再是两块方盒在关节处折角、露缝、互相插进去。
// 用户 12-01「关节应该是连续的，就像 Blender 里面那样应该是可以自然弯曲的」。骨骼名照 库/角色/亚波伦/说明.md 的骨骼表。
// 弯曲区半宽是 Agent 取的：肘、膝约等于肢体半粗（上臂、小腿 3～4 像素粗），袍带一节 5～8 像素长，留 1.2 像素不吃掉整节。
import type { BendChain } from '@engine/model/连续弯曲.ts';

/** 喇叭袖：挂在前臂下 xiu / xiu2 的一圈片，袖口那头靠近肘，跟着肘一起弯 */
const leftSleeve = ['xiu', 'bone', 'bone2', 'bone3', 'bone4', 'bone5', 'bone6', 'bone7', 'bone8', 'bone9', 'bone63', 'bone64', 'bone65'];
const rightSleeve = ['xiu2', 'bone66', 'bone67', 'bone68', 'bone69', 'bone70', 'bone71', 'bone72', 'bone73', 'bone74', 'bone75', 'bone76', 'bone77'];

/** 长袍：前（FrontSkirt）中、左、右，后（BackSkirt）中、左、右，右侧（RightSkirt）中、后、前，左侧（LeftSkirt）中、前、后，每条三节（腰 → 膝 → 脚踝） */
export const robeStrips: readonly (readonly string[])[] = [
  ['bone27', 'bone28', 'bone29'], ['bone30', 'bone31', 'bone32'], ['bone125', 'bone126', 'bone127'],
  ['bone128', 'bone129', 'bone130'], ['bone131', 'bone132', 'bone133'], ['bone134', 'bone135', 'bone136'],
  ['bone137', 'bone138', 'bone139'], ['bone140', 'bone141', 'bone142'], ['bone143', 'bone144', 'bone145'],
  ['bone42', 'bone52', 'bone118'], ['bone119', 'bone120', 'bone121'], ['bone122', 'bone123', 'bone124'],
];
/** 侧片的副本：挂在前片下（RightSkirt2、LeftSkirt2）、后片下（RightSkirt3、LeftSkirt3），前后片甩开时跟着张开补侧面的缝（袍摆让腿.ts） */
export const robeCopyStrips: readonly (readonly string[])[] = [
  ['bone24', 'bone54', 'bone55'], ['bone56', 'bone57', 'bone58'], ['bone59', 'bone60', 'bone61'],
  ['bone84', 'bone93', 'bone95'], ['bone96', 'bone149', 'bone150'], ['bone151', 'bone152', 'bone153'],
  ['bone154', 'bone155', 'bone156'], ['bone157', 'bone158', 'bone159'], ['bone160', 'bone161', 'bone162'],
  ['bone163', 'bone164', 'bone165'], ['bone166', 'bone167', 'bone168'], ['bone169', 'bone170', 'bone171'],
];

export const girlBendChains: readonly BendChain[] = [
  { bones: ['LeftArm', 'LeftForeArm'], extras: leftSleeve, halfWidth: 1.6 },
  { bones: ['RightArm', 'RightForeArm'], extras: rightSleeve, halfWidth: 1.6 },
  { bones: ['LeftLeg', 'LeftLowerLeg'], halfWidth: 1.8 },
  { bones: ['RightLeg', 'RightLowerLeg'], halfWidth: 1.8 },
  ...[...robeStrips, ...robeCopyStrips].map((bones): BendChain => ({ bones, halfWidth: 1.2, slices: 6 })),
  // 胸前两条长带（披风 pf1、pf2），三节
  { bones: ['bone183', 'bone182', 'bone146'], halfWidth: 1.2, slices: 6 },
  { bones: ['bone184', 'bone181', 'bone94'], halfWidth: 1.2, slices: 6 },
];
