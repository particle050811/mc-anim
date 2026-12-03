// 核对-人物动作：追兵整根腿和弯膝的对比（主 Agent 转来的碰撞体检：整根腿一屈膝就插进地）。同一个姿势左右各摆一个，左边照原来整根方盒画、右边弯膝弯肘。纯函数。
// 三个姿势各停 6 帧：疾跑撑地中段（30 米/秒）、落地卸力蹲到最深、超级英雄落地砸地那一下。从南边侧面看，脚底和地面的关系最清楚。
import type { FigurePose } from '@库/角色/骨架姿势.ts';
import { sprintPose } from '@库/角色/疾跑.ts';
import { settle } from '@库/角色/着地.ts';
import { withLoc } from '../../篇/古城寻卷/借刀/动作/关键帧.ts';
import { full, poses } from '../../篇/古城寻卷/借刀/动作/姿势库.ts';
import { landAbsorb, landHero } from '../../篇/古城寻卷/借刀/动作/跑跳.ts';
import { applyMove, f } from '../../篇/古城寻卷/借刀/动作/招式.ts';
import { ARENA_X0, EAST, lane, type Actor, type View, type Who } from './场地.ts';
import { heightOf } from './视图-招式.ts';

// 第 k 个姿势摆在 x 处（loc 的 z 按姿势各自的算法：疾跑自己算髋高、落地 ground 1、超级英雄落地按最低处贴地）
const poseAt = (k: number, who: Who, x: number): FigurePose => {
  const p = lane(x);
  const h = heightOf(who);
  if (k === 0) return sprintPose(p, EAST, 0.06, 30, { height: h });
  const stand: FigurePose = { ...withLoc(full(poses.rest), p), yaw: EAST };
  if (k === 1) return applyMove(stand, landAbsorb(0), f(5));
  const m = landHero(0);
  return settle(applyMove({ ...stand, ground: 0 }, m, f(3)), 0, h);
};

const xs = [0, 1.3, 3.1, 4.4].map((d) => ARENA_X0 + 4 + d);
export const compareView: View = {
  name: '对比-追兵整根腿和弯膝', length: 0.3,
  note: '每组左边整根方盒（原来的画法）、右边弯膝弯肘；三个姿势：疾跑撑地、落地蹲到最深、超级英雄落地',
  cam: () => ({ pos: [xs[0]! + 2.2, lane(0)[1] - 4.4, 0.9], tgt: [xs[0]! + 2.2, lane(0)[1], 0.75], lens: 22 }),
  actors: (τ): Actor[] => {
    const k = Math.min(2, Math.floor(τ / 0.1));
    return (['黄叛', '黄叛', '刘心忠', '刘心忠'] as const).map((who, i) => ({ who, pose: poseAt(k, who, xs[i]!), rigid: i % 2 === 0 }));
  },
  frames: [3, 9, 15],
};
