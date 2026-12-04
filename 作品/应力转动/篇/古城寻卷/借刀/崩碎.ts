// 古城借刀各段的碎方块（戏里的 BreakDef，全场.ts 换成了故事秒）、环境交互碎的格（环境.ts）、爆炸炸的坑（打击.ts）、音爆轰的沟（音爆.ts）、剑技撞碎炸开的（剑技.ts）合成一份崩碎计划（库/特效/方块崩碎计划.ts）：
// 整部戏一份，砸出来的洞后面几段一直在。炸开的羊毛不在地形里，另算（woolBreakPlans）。
// 时刻都用故事秒（墙上秒）：打击停顿里碎块照样飞（方块崩碎的约定）。world、events 是模块常量，计划只算一次。画面用（引了方块格资产，不是纯模块）。
import { lerpV, norm3, sub3 } from './动作/关键帧.ts';
import { planBreaks, type BreakEvent, type BreakWorld } from '@库/特效/方块崩碎计划.ts';
import { actionAreaBlocks, actionAreaOrigin } from '../../../地点/古城4x/动作区方块.ts';
import { cellCenter } from '../../../地点/古城4x/布局.ts';
import { blockGridOf } from '@engine/voxel/方块格.ts';
import type { Rgb } from '@库/特效/烟尘计划.ts';
import { allBreaks, allWoolGone, beats, storyOf } from './戏/全场.ts';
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
  const look = { ...(b.maxDebris !== undefined ? { maxDebris: b.maxDebris } : {}), ...(b.chips !== undefined ? { chips: b.chips } : {}), ...(b.shatter !== undefined ? { shatter: b.shatter } : {}), ...(b.particles !== undefined ? { maxParticles: b.particles } : {}), ...(b.jitter !== undefined ? { jitter: b.jitter } : {}), ...(b.dust !== undefined ? { dust: b.dust } : {}), ...b.fling };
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

// 炸开的羊毛（戏里的 woolGone）：羊毛不在地形里（古城画面.tsx 的 PlacedWool 另画），上面那份计划碎不到它。同一时刻拆的几格单算一份只有羊毛的计划，碎块贴原版 white_wool（PlacedWool 画的也是白羊毛）；
// 炸点取那一刻的爆炸（打击.ts），没有就取这几格的中心；半径够到最远那格，世界里只有这几格实心，碎不到别的。拆的那一刻 PlacedWool 不画了，这份计划从同一刻接着画（方块崩碎：碎的格从事件开头起由它补画到碎）
const WOOL = 'minecraft:white_wool';
const woolDust: Rgb = [0.86, 0.86, 0.84];
// 羊毛碎块撞、落在真地形上（那一刻上面那份计划已碎的格当空气）：羊毛的格只有那几格加一圈空气，不给的话碎块穿过那圈空气陷进地面一格、在格边上撞空气墙弹回来（转组 12-04 查的）
const terrain = world.grid;
const terrainSolid = (gx: number, gy: number, gz: number, sec: number) => {
  const idx = terrain.indexOf(gx, gy, gz);
  if (idx < 0) return true;
  if (terrain.paletteSolid[terrain.cells[idx]!] !== 1) return false;
  const broke = storyBreakPlan.breakSecOf.get(idx);
  return broke === undefined || broke > sec;
};
export const woolBreakPlans = [...new Set(allWoolGone.map((g) => g.story))].map((story, i) => {
  const group = allWoolGone.filter((g) => g.story === story);
  const cells = group.map((g) => g.cell);
  const centers = cells.map(cellCenter);
  const mid = centers.reduce<V3>((s, c) => [s[0] + c[0] / centers.length, s[1] + c[1] / centers.length, s[2] + c[2] / centers.length], [0, 0, 0]);
  // 碎法：这几格里给了 look 的那一格（戏里同一刻的几格写同一份）。给了 from 就从那一点往外崩，几格同一刻碎（离 from 远的格不晚几帧碎：PlacedWool 在拆的那一刻就不画了，晚碎的格中间那几帧空着）
  const { from, particles, ...speeds } = group.find((g) => g.look)?.look ?? {};
  const center = from ?? allHitFx.find((f) => f.explosion && Math.abs(f.hit.story - story) < 1e-3)?.hit.at ?? mid;
  const radius = Math.max(...centers.map((c) => Math.hypot(...sub3(c, center)))) + 0.9;
  const woolWorld: BreakWorld = { grid: blockGridOf(cells.map((at) => ({ at, state: WOOL }))), origin: actionAreaOrigin, collide: terrainSolid };
  return planBreaks(woolWorld, [{ kind: 'sphere', sec: story, center, radius, seed: 5200 + i, dustColor: woolDust, ...(from ? { spreadSpeed: 1e6 } : {}), ...(particles !== undefined ? { maxParticles: particles } : {}), ...speeds }]);
});
