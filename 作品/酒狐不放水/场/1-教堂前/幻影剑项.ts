// 幻影剑这一刻各在哪（纯函数）：各段写的 phantoms（戏/类型.ts）换成一把把剑的位置、朝向、多亮。扎在翅膀上、攥在她手里那两种要用她的骨骼，所以不放在 全场.ts。画在 幻影剑.tsx。
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, lerpV, rad } from '@engine/core/数学.ts';
import type { SwordState } from '@库/特效/拔刀剑剑技/幻影剑状态.ts';
import { vAddScaled, vNorm, vSub } from '@库/特效/拔刀剑剑技/共用.ts';
import { toScene, wandLine } from '../../角色/亚波伦骨架.ts';
import { girlAt, limbTipsAt } from './她的演出.ts';
import type { BladePose, BladeStage, Phantom } from './戏/类型.ts';

/** 模型缩到一半：整把约 1.9 格，她拿在手里、扎在翅膀上才不嫌大。剑尖离护手 tip 格，扎进去 sink 格 */
const size = 0.5, tip = 2.25 * size, sink = 0.35;
const turned = ([x, y, z]: V3, deg: number): V3 => { const c = Math.cos(rad(deg)), s = Math.sin(rad(deg)); return [x * c - y * s, x * s + y * c, z]; };
/** 剑尖扎进 at 时护手在哪 */
const planted = (at: V3, dir: V3): BladePose => { const d = vNorm(dir); return { at: vAddScaled(at, d, sink - tip), dir: d }; };
/** 她一扇翅膀上挨剑的那一点：背上到中间那根翅骨的梢，靠外一点 */
const wingSpot = (side: 'L' | 'R', t: number): V3 => { const { loc } = girlAt(t).pose; return lerpV([loc[0]!, loc[1]!, loc[2]! + 1.35], limbTipsAt(t)[side].middle, 0.55); };

/** 第 i 条在 t 这一刻：扎穿翅膀的记着扎上去时的方向，跟着她转 */
const poseOf = (stages: readonly BladeStage[], i: number, t: number): BladePose => {
  const s = stages[i]!;
  switch (s.how) {
    case 'free': return s.pose(t);
    case 'stuck': return planted(s.at, s.dir);
    case 'wing': {
      const before = i > 0 ? poseOf(stages, i - 1, s.from - 1e-4).dir : ([0, 0, -1] as V3), yaw = girlAt(t).pose.yaw - girlAt(s.from).pose.yaw, d = vNorm(turned(before, yaw));
      return { at: vAddScaled(wingSpot(s.side, t), d, 0.45 - tip), dir: d };
    }
    case 'hand': { const { bonePose, pose } = girlAt(t), bones = bonePose ?? {}; return { at: toScene(wandLine(bones).left, bones, pose), dir: vNorm([0.1, 0.1, 1]) }; }
    case 'fly': {
      const next = stages[i + 1], from = i > 0 ? poseOf(stages, i - 1, s.from) : undefined, start = from?.at ?? ([0, 0, 0] as V3), until = next?.from ?? s.from + 0.3;
      const goal = s.to ? (typeof s.to === 'function' ? s.to(t) : s.to) : next?.how === 'wing' ? wingSpot(next.side, until) : next?.how === 'stuck' ? next.at : start, d = vNorm(vSub(goal, start));
      return { at: lerpV(start, vAddScaled(goal, d, sink - tip), clamp01((t - s.from) / Math.max(1e-6, until - s.from))), dir: d };
    }
  }
};
/** 从 born 到 end 之间在哪；不在场就是 null */
export const phantomPose = (p: Phantom, t: number): BladePose | null => {
  if (t < p.born || t >= p.end) return null;
  let i = 0;
  while (i + 1 < p.stages.length && p.stages[i + 1]!.from <= t) i++;
  return poseOf(p.stages, i, t);
};
/** 亮起来几成：从 glints 那一刻起，一刻钟到顶再退 */
export const glintAt = (p: Phantom, t: number) => (p.glints ?? []).reduce((v, g) => Math.max(v, t < g ? 0 : Math.min(1, (t - g) / 0.12) * Math.exp(-Math.max(0, t - g - 0.2) * 9)), 0);
export const phantomStates = (items: readonly Phantom[], t: number): SwordState[] => items.flatMap((p): SwordState[] => {
  const pose = phantomPose(p, t);
  return pose ? [{ ...pose, roll: pose.roll ?? 0, scale: size * (p.scale ?? 1) * Math.min(1, 0.2 + (t - p.born) / 0.07), alpha: 1 + 2.4 * glintAt(p, t), phase: 'hover' }] : [];
});
