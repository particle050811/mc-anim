// 古城借刀各段的碎方块（戏里的 BreakDef，全场.ts 换成了故事秒）、环境交互碎的格（环境.ts）、爆炸炸的坑（打击.ts）、音爆轰的沟（音爆.ts）、剑技撞碎炸开的（剑技.ts）合成一份崩碎计划（库/特效/方块崩碎计划.ts）：
// 整部戏一份，砸出来的洞与坑沿压斜方块（rimTilt）在后面所有段里永久留存（跨段持续留痕）。炸开的羊毛不在地形里，另算（woolBreakPlans）。
// 硬保护区（protectedVoxels / isProtectedBlock）：四声尖啸体/感测体链与剧情箱子（#210、#240）及其下方承托柱在引擎层硬锁，任何爆山级破坏均自动绕开。
// 时刻都用故事秒（墙上秒）：打击停顿里碎块照样飞（方块崩碎的约定）。world、events 是模块常量，计划只算一次。画面用（引了方块格资产，不是纯模块）。
import { lerpV, norm3, sub3 } from './动作/关键帧.ts';
import { cellBrokenAt, mountainPresetCommon, planBreaks, type BreakEvent, type BreakPlan, type BreakWorld } from '@库/特效/方块崩碎计划.ts';
import { actionAreaBlocks, actionAreaOrigin } from '../../../地点/古城4x/动作区方块.ts';
import { cellCenter } from '../../../地点/古城4x/布局.ts';
import { blockGridOf } from '@engine/voxel/方块格.ts';
import type { Rgb } from '@库/特效/烟尘计划.ts';
import { spots } from './地点.ts';
import { allBreaks, allPulses, allShrieks, allWoolGone, beats, storyOf } from './戏/全场.ts';
import type { BlockPos } from './戏/类型.ts';
import { allEnvFx } from './环境.ts';
import { allHitFx } from './打击.ts';
import { allBoomFx } from './音爆.ts';
import { swordArtBreakEvents } from './剑技.ts';
import type { PathPoint } from '@库/特效/方块崩碎计划.ts';
import type { V3 } from '@engine/core/坐标.ts';

// ---------- 尖啸体 / 感测体链与剧情箱子硬保护区（Safe Zone，用户 12-04 第 7 条） ----------
// 爆山级破坏半径放大到 4～9 格后，引擎层硬锁这批剧情关键方块及其下方 2 格承托块，确保四声尖啸链与两只古卷箱子永不被炸毁或悬空
export type ProtectedStoryBlock = { label: string; cell: BlockPos };
export const PROTECTED_STORY_BLOCKS: readonly ProtectedStoryBlock[] = [
  { label: '兵营#210箱子', cell: spots.barracks.chest },
  { label: '兵营感测体', cell: spots.barracks.sensor },
  { label: '兵营尖啸体', cell: spots.barracks.shrieker },
  { label: '第一声竖井感测体A', cell: spots.shaft.sensor },
  { label: '第一声竖井感测体B', cell: [-707, -50, 239] },
  { label: '第一声竖井尖啸体', cell: spots.shaft.shrieker },
  { label: '第二声西墙感测体', cell: [-746, -51, 219] },
  { label: '第二声西墙尖啸体', cell: [-747, -51, 222] },
  { label: '第三声场子尖啸体', cell: spots.arena.thirdShrieker },
  { label: '第三声场子感测体', cell: spots.arena.thirdSensor },
  { label: '第四声场子尖啸体', cell: spots.arena.fourthShrieker },
  { label: '第四声场子感测体', cell: spots.arena.fourthSensor },
  { label: '古卷#240箱子', cell: spots.tomeChest.chest },
  { label: '古卷#240尖啸体', cell: spots.tomeChest.shrieker },
  { label: '古卷#240感测体', cell: spots.tomeChest.sensor },
];

const voxelKey = (gx: number, gy: number, gz: number) => `${gx},${gy},${gz}`;
/** 构建硬保护坐标集合：含每个核心方块自身及其正下方 supportDepth 格承托柱（默认 2 格） */
export const buildProtectedVoxelSet = (extraCells: readonly BlockPos[] = [], supportDepth = 2): ReadonlySet<string> => {
  const out = new Set<string>();
  const protectColumn = ([x, y, z]: BlockPos) => {
    for (let dy = 0; dy <= supportDepth; dy++) out.add(voxelKey(x, y - dy, z));
  };
  for (const item of PROTECTED_STORY_BLOCKS) protectColumn(item.cell);
  for (const p of allPulses) protectColumn(p.sensor);
  for (const s of allShrieks) protectColumn(s.shrieker);
  for (const c of extraCells) protectColumn(c);
  return out;
};

/** 全场硬保护坐标集合（含所有剧情箱子、尖啸体、感测体及下方承托块） */
export const protectedVoxels: ReadonlySet<string> = buildProtectedVoxelSet();
/** 某游戏格是否在硬保护白名单里 */
export const isProtectedBlock = (gx: number, gy: number, gz: number): boolean => protectedVoxels.has(voxelKey(gx, gy, gz));
/** 生成可附带额外保护格的硬保护回调（核对段或单测用） */
export const createProtectedMatcher = (extraCells: readonly BlockPos[] = []): ((gx: number, gy: number, gz: number) => boolean) => {
  if (!extraCells.length) return isProtectedBlock;
  const set = buildProtectedVoxelSet(extraCells);
  return (gx, gy, gz) => set.has(voxelKey(gx, gy, gz));
};

/** 古城动作区最低可碎游戏 Y 层（底板向上留 2 层，防止半径 8～9 格的爆山级巨坑挖穿底板露虚空） */
export const CITY_MIN_BREAK_Y = actionAreaBlocks().min[1] + 2;

/** 胶囊的路径：动作秒 t → t1 从 from 走到 to；中间遇到打击停顿，停的那几帧身体不走，碎也不往前（停顿开头、结尾各插一点） */
const capsulePath = (b: Extract<(typeof allBreaks)[number], { kind: 'capsule' }>): PathPoint[] => {
  const at = (a: number) => lerpV(b.from, b.to, (a - b.t) / (b.t1 - b.t)) as V3;
  const pts: PathPoint[] = [{ sec: storyOf(b.seg, b.t), p: b.from }];
  for (const s of beats[b.seg].stops ?? []) {
    if (s.t < b.t || s.t >= b.t1) continue;
    const start = storyOf(b.seg, s.t);
    pts.push({ sec: start, p: at(s.t) }, { sec: start + s.hold, p: at(s.t + (s.rate ?? 0) * s.hold) });
  }
  pts.push({ sec: storyOf(b.seg, b.t1), p: b.to });
  return pts.filter((p, i) => i === 0 || p.sec > pts[i - 1].sec);
};

const toEvent = (b: (typeof allBreaks)[number]): BreakEvent => {
  const sec = b.story;
  const base = b.preset ? mountainPresetCommon(b.preset) : {};
  const look = {
    ...base,
    ...(b.scaleMode !== undefined ? { scaleMode: b.scaleMode } : {}),
    ...(b.ragged !== undefined ? { ragged: b.ragged } : {}),
    ...(b.maxSpeed !== undefined ? { maxSpeed: b.maxSpeed } : {}),
    ...(b.rimTilt !== undefined ? { rimTilt: b.rimTilt } : {}),
    ...(b.trails !== undefined ? { trails: b.trails } : {}),
    ...(b.maxDebris !== undefined ? { maxDebris: b.maxDebris } : {}),
    ...(b.chips !== undefined ? { chips: b.chips } : {}),
    ...(b.shatter !== undefined ? { shatter: b.shatter } : {}),
    ...(b.particles !== undefined ? { maxParticles: b.particles } : {}),
    ...(b.jitter !== undefined ? { jitter: b.jitter } : {}),
    ...(b.dust !== undefined ? { dust: b.dust } : {}),
    ...b.fling,
  };
  switch (b.kind) {
    case 'sphere':
      return {
        kind: 'sphere',
        sec,
        center: b.center,
        radius: b.radius,
        ...(b.verticalScale !== undefined ? { verticalScale: b.verticalScale } : b.preset === 'mortarBig' ? { verticalScale: 0.65 } : b.preset === 'wardenSlam' ? { verticalScale: 0.56 } : {}),
        seed: b.seed,
        ...look,
      };
    case 'capsule': {
      // 推的方向就是走的方向；往上抬（push 的 z）换成 lift
      const lift = b.push ? Math.max(0, norm3(b.push)[2]) * 6 : undefined;
      return { kind: 'capsule', path: capsulePath(b), width: 2 * b.radius, height: b.height ?? 2 * b.radius, seed: b.seed, ...look, ...(lift && look.lift === undefined ? { lift } : {}) };
    }
    case 'cone': {
      const len = Math.hypot(...sub3(b.to, b.apex));
      return { kind: 'cone', sec, from: b.apex, to: b.to, r0: b.r0, r1: b.r1, speed: len / Math.max(1e-3, storyOf(b.seg, b.t1) - sec), seed: b.seed, ...look };
    }
  }
};

/** 在古城4x 动作区（自动启用全量尖啸体/感测体/箱子硬保护与防穿底）上规划崩碎，供全场与核对段共用 */
export const planCityBreaks = (breakEvents: readonly BreakEvent[], extraProtected: readonly BlockPos[] = []): BreakPlan => {
  const cityWorld: BreakWorld = {
    grid: actionAreaBlocks(),
    origin: actionAreaOrigin,
    protected: createProtectedMatcher(extraProtected),
    minGameY: CITY_MIN_BREAK_Y,
  };
  return planBreaks(cityWorld, breakEvents);
};

const world: BreakWorld = { grid: actionAreaBlocks(), origin: actionAreaOrigin, protected: isProtectedBlock, minGameY: CITY_MIN_BREAK_Y };
// 被打断没出手的音爆不轰沟
const events: readonly BreakEvent[] = [
  ...allBreaks.map(toEvent),
  ...allEnvFx.breaks,
  ...allHitFx.flatMap((f) => (f.explosion?.breakEvent ? [f.explosion.breakEvent] : [])),
  ...allBoomFx.flatMap((f) => (f.boom.cutStory === undefined ? f.plan.breakEvents : [])),
  ...swordArtBreakEvents,
];
export const storyBreakPlan = planBreaks(world, events);

/** 跨段持续留痕查询：统计到故事秒 storySec 为止累计留存的破洞碎格、永久压斜坑沿块，并硬校验所有受保护剧情格零损伤 */
export const persistentScarsAt = (storySec: number, plan: BreakPlan = storyBreakPlan) => {
  let brokenCells = 0;
  for (const c of plan.cells) if (c.sec <= storySec) brokenCells++;
  let tiltedCells = 0;
  for (const tc of plan.tiltedCells ?? []) if (tc.sec <= storySec) tiltedCells++;
  const protectedIntact = PROTECTED_STORY_BLOCKS.every((item) => !cellBrokenAt(plan, item.cell, storySec));
  return { storySec, brokenCells, tiltedCells, protectedIntact };
};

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
