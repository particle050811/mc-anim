// 亚波伦这一场的动作：什么时候摆什么姿势（姿势库在 库/角色/亚波伦/动作/亚波伦演出.ts），杖尖一直指着酒狐，每次出手抖一下杖。
// 她站着飞（用户在上一部定的，不坐缺口环）。双刀那一段她懒得躲：照样挪位置、放法术，挨着砍还低头看一眼。
import type { V3 } from '@engine/core/坐标.ts';
import { definePerformance, type PerformanceBar, type PoseName } from '@库/角色/亚波伦/动作/亚波伦演出.ts';
import { withCastingHem } from '@库/角色/亚波伦/空中施法袍摆.ts';
import { casts } from './出手表.ts';
import { actionSec } from './动作.ts';
import { apollyonAt, apollyonCuts, apollyonYaw, b, foxAt, vanishSec } from './走位.ts';

const bar = (bars: number, beat: number, pose: PoseName, sec = 0.28, ease?: '线性'): PerformanceBar => ({ start: b(bars, beat), dest: b(bars, beat) + sec, pose, ease });
const timeline: PerformanceBar[] = [
  { start: -1, pose: '悬停' }, bar(0, 0.6, '蓄势', 0.4), bar(0, 2, '开盘', 0.12, '线性'), bar(0, 3, '指向'),
  bar(1, 0.5, '侧飞'), bar(1, 1.6, '连射', 0.16), bar(1, 3, '侧飞'), bar(2, 0, '指向', 0.2), bar(2, 1.4, '回拉', 0.2), bar(2, 2, '开盘', 0.12, '线性'),
  bar(2, 3.2, '侧身定杖', 0.2), bar(3, 1.1, '甩杖', 0.16), bar(3, 2, '贴地滑', 0.2), bar(3, 3.02, '后仰闪', 0.08, '线性'), bar(3, 3.6, '回拉', 0.14), bar(4, 0, '甩杖', 0.06, '线性'), bar(4, 0.9, '连射', 0.2),
  bar(4, 2.6, '升空', 0.3), bar(5, 0, '后仰闪', 0.08, '线性'), bar(5, 0.6, '升指', 0.3), bar(5, 2, '蓄势', 0.3), bar(5, 3, '开盘', 0.12, '线性'), bar(6, 0, '蓄势', 0.3), bar(6, 1, '开盘', 0.12, '线性'), bar(6, 2, '指向', 0.3), bar(6, 3.3, '回拉', 0.25),
  bar(7, 1, '后仰闪', 0.07, '线性'), bar(7, 2.05, '瞬移收', 0.14), { start: vanishSec + 0.03, dest: vanishSec + 0.05, pose: '收盘' }, bar(8, 1, '开盘', 0.2, '线性'), bar(8, 3.4, '悬停', 0.6),
  bar(10, 0, '指向', 0.3), bar(11, 0, '连射', 0.2), bar(11, 1.6, '悬停', 0.4), bar(13, 1.2, '指向', 0.3), bar(13, 2.4, '悬停', 0.3), bar(13, 3, '连射', 0.2), bar(14, 0, '低头', 0.4), bar(14, 1.2, '指向', 0.25), bar(14, 2.8, '悬停', 0.4),
  bar(16, 0.8, '回腕', 0.35), bar(16, 2.6, '悬停', 0.4), bar(19, 3.6, '指向', 0.3), bar(20, 2, '连射', 0.2), bar(21, 0, '开盘', 0.15), bar(21, 1, '指向', 0.3), bar(24, 1, '蓄势', 0.3), bar(24, 2, '开盘', 0.12, '线性'), bar(24, 3, '连射', 0.3), bar(26, 0, '指向', 0.3), bar(27, 0, '侧飞', 0.3), bar(27, 2, '连射', 0.2), bar(28, 2, '侧飞', 0.3), bar(29, 0, '指向', 0.3),
  bar(30, 0.4, '后仰闪', 0.16), bar(31, 0, '蓄势', 0.2), bar(31, 1.2, '开盘', 0.12, '线性'), bar(33, 1.1, '后仰闪', 0.12, '线性'), bar(35, 0, '低头', 0.6), bar(35, 3, '后仰闪', 0.4),
];
const perform = definePerformance({
  timeline, 位: apollyonAt, yaw: apollyonYaw, breakpoints: apollyonCuts, swingTimes: casts.map((c) => c.sec),
  target: (t): V3 => { const p = foxAt(Math.min(t, b(33, 0))); return [p[0], p[1], p[2] + 1]; },
  lean: { perSpeed: 0.7, perAccel: 0.09, limit: 24, 窗: 0.12 }, dragSettings: { perSpeed: 1.5, perAccel: 0.12, limit: 34, jitterPerSpeed: 0.4, shakeMax: 5, shakeFreq: 5, 窗: 0.12 },
});
/** 这一刻她的样子，摊给 <GirlYaBoLun holdWand /> */
export const girlAt = (t: number) => {
  const { props } = perform.在(actionSec(t));
  return { ...props, bonePose: withCastingHem(props) };
};
export const wandTipAt = (t: number): V3 => perform.杖(actionSec(t)).tip as V3;
