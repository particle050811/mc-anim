// 古城借刀各段的碎方块（戏里的 BreakDef，全场.ts 换成了故事秒）、环境交互碎的格（环境.ts）、爆炸炸的坑（打击.ts）、音爆轰的沟（音爆.ts）、剑技撞碎炸开的（剑技.ts）合成一份崩碎计划（库/特效/方块崩碎计划.ts）：
// 整部戏一份，砸出来的洞后面几段一直在。
// 时刻都用故事秒（墙上秒）：打击停顿里碎块照样飞（方块崩碎的约定）。world、events 是模块常量，计划只算一次。画面用（引了方块格资产，不是纯模块）。
import { lerpV, norm3, sub3 } from './动作/关键帧.ts';
import { planBreaks, type BreakEvent, type BreakWorld } from '@库/特效/方块崩碎计划.ts';
import { actionAreaBlocks, actionAreaOrigin } from '../../../地点/古城4x/动作区方块.ts';
import { allBreaks, beats, storyOf } from './戏/全场.ts';
import { allEnvFx } from './环境.ts';
import { allHitFx } from './打击.ts';
import { allBoomFx } from './音爆.ts';
import { swordArtBreakEvents } from './剑技.ts';
import type { PathPoint } from '@库/特效/方块崩碎计划.ts';
import type { V3 } from '@engine/core/坐标.ts';

/** 胶囊的路径：动作秒 t → t1 从 from 走到 to；中间遇到打击停顿，停的那几帧身体不走，碎也不往前（停顿开头、结尾各插一点） */
const capsulePath = (b: Extract<(typeof allBreaks)[number], { kind: 'capsule' }>): PathPoint[] => {
  const at = (a: number) => lerpV(b.from, b.to, (a - b.t) / (b.t1 - b.t)) as V3;
  const pts: PathPoint[] = [{ sec: storyOf(b.seg, b.t), p: b.from }];
  for (const s of beats[b.seg].stops ?? []) {
    if (s.t < b.t || s.t >= b.t1) continue;
    const start = storyOf(b.seg, s.t);
    pts.push({ sec: start, p: at(s.t) }, { sec: start + s.hold, p: at(s.t) });
  }
  pts.push({ sec: storyOf(b.seg, b.t1), p: b.to });
  return pts.filter((p, i) => i === 0 || p.sec > pts[i - 1].sec);
};

const toEvent = (b: (typeof allBreaks)[number]): BreakEvent => {
  const sec = b.story;
  const look = { ...(b.smoke !== undefined ? { smoke: b.smoke } : {}), ...(b.maxDebris !== undefined ? { maxDebris: b.maxDebris } : {}) };
  switch (b.kind) {
    case 'sphere':
      return { kind: 'sphere', sec, center: b.center, radius: b.radius, seed: b.seed, ...look };
    case 'capsule': {
      // 推的方向就是走的方向；往上抬（push 的 z）换成 lift
      const lift = b.push ? Math.max(0, norm3(b.push)[2]) * 6 : undefined;
      return { kind: 'capsule', path: capsulePath(b), width: 2 * b.radius, height: b.height ?? 2 * b.radius, seed: b.seed, ...look, ...(lift ? { lift } : {}) };
    }
    case 'cone': {
      const len = Math.hypot(...sub3(b.to, b.apex));
      return { kind: 'cone', sec, from: b.apex, to: b.to, r0: b.r0, r1: b.r1, speed: len / Math.max(1e-3, storyOf(b.seg, b.t1) - sec), seed: b.seed, ...look };
    }
  }
};

const world: BreakWorld = { grid: actionAreaBlocks(), origin: actionAreaOrigin };
// 被打断没出手的音爆不轰沟
const events: readonly BreakEvent[] = [
  ...allBreaks.map(toEvent),
  ...allEnvFx.breaks,
  ...allHitFx.flatMap((f) => (f.explosion?.breakEvent ? [f.explosion.breakEvent] : [])),
  ...allBoomFx.flatMap((f) => (f.boom.cutStory === undefined ? f.plan.breakEvents : [])),
  ...swordArtBreakEvents,
];
export const storyBreakPlan = planBreaks(world, events);
