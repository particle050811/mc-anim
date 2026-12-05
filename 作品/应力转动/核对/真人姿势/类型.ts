// 核对-真人姿势 的视图怎么写（类型、认的数据集）：视图表、现状表、方块风表共用，放在这里免得互相引。纯数据，段.ts 经 视图.ts 也读到这里。
import type { CheckShot } from '@engine/段/核对段.ts';
import type { FigurePose } from '@库/角色/骨架姿势.ts';

/**
 * 认的真人动捕数据集：BVH 在数据根 game/缓存/人体动作/ 下哪个目录、许可、署名。
 * repo：换算出来的数能不能进仓库（方块风.ts 引的数、单测的样本帧、docs 里引的数）。LaFAN1（CC BY-NC-ND，禁改编）、SFU（只许研究）
 * 只出本地对比图、格子上写明来源，换算产物不进仓库（12-05 派活时定的许可边界）。
 */
export const MOCAP_SETS = {
  CMU: { dir: 'CMU/bvh', license: 'CMU 动捕库条款', credit: 'CMU Graphics Lab Motion Capture Database（mocap.cs.cmu.edu，NSF EIA-0196217），BVH 由 Bruce Hahne（cgspeed）转换', repo: true },
  BandaiNamco: { dir: 'BandaiNamco/dataset-1/data', license: 'CC BY-NC 4.0', credit: '© 2022 Bandai Namco Research Inc.，Bandai-Namco-Research-Motiondataset', repo: true },
  ACCAD: { dir: 'ACCAD/bvh', license: 'CC BY 3.0', credit: 'Open Motion Project by ACCAD / The Ohio State University', repo: true },
  LaFAN1: { dir: 'LaFAN1/bvh', license: 'CC BY-NC-ND 4.0', credit: 'Ubisoft La Forge LaFAN1', repo: false },
  SFU: { dir: 'SFU/bvh', license: 'SFU 动捕库条款（只许研究）', credit: 'SFU Motion Capture Database（mocap.cs.sfu.ca）', repo: false },
} as const;
export type MocapSet = keyof typeof MOCAP_SETS;

/** 真人动捕的一帧：clip 是「数据集/片名」（片名 = BVH 在该数据集目录下的相对路径去掉 .bvh），frame 是原文件的帧号（从 0 数） */
export type MocapRef = { clip: string; frame: number };
export const mocapSetOf = (ref: MocapRef): MocapSet => {
  const name = ref.clip.slice(0, ref.clip.indexOf('/'));
  if (!(name in MOCAP_SETS)) throw new Error(`核对-真人姿势：不认识数据集「${name}」（${ref.clip}），在 MOCAP_SETS 里登记`);
  return name as MocapSet;
};

export type Who = '李樱' | '黄叛' | '刘心忠';
/** 拿在手里的：刀（身体坐标的 angle、side，同 骨架.tsx 的 bladeInHand）、拉着的弓 */
export type Held = { blade?: { angle: number; side: number }; bow?: { pull: number; nocked: boolean } };
/** 摆好的一个人：姿势、侧倾（Banked，度，正 = 往左倒；转轴离脚底 bankPivot 格）、手里的东西 */
export type Posed = { pose: FigurePose; bank?: number; bankPivot?: number } & Held;

/**
 * 场上的一个人。pose 三选一：
 * - mocap：真人这一帧直接换算（库/角色/动捕换算.ts），who 不写就只画真人骨架（按方块人身高缩放）；grip：双手握刀，刀顺着两手的连线摆
 * - film：全片现在的姿势，现状.ts 里登记的名字
 * - blocky：方块风调过的，方块风.ts 里登记的名字
 * 人都摆在 at（脚底，场景坐标 x、y），朝 yaw（不给 180 = 面朝 −y，对着默认机位）；离地的按姿势自己的 loc 高度画，再整体抬 lift
 */
export type Actor = { who?: Who; at?: readonly [number, number]; yaw?: number; lift?: number } & (
  | { mocap: MocapRef; grip?: boolean; bow?: { pull: number; nocked: boolean } }
  | { film: string }
  | { blocky: string }
);
export type View = CheckShot & { name: string; note?: string; actors: readonly Actor[] };
