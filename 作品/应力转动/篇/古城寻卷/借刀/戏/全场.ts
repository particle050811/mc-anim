// 古城借刀 14 段的戏汇总：按段键取 Beat，并把各段的事件（羊毛、开箱、台词、打中、碎方块、尖啸）换成故事秒排成全场的表，画面、声音、场时间线都读这里。纯函数。
import type { V3 } from '@engine/core/坐标.ts';
import { G4 } from '../../../../地点/古城4x/古城4x坐标.ts';
import { segmentPlan, segmentSpans, storyAt, type SegKey } from '../时钟.ts';
import { placePose, poses, sheathed } from '../动作/姿势库.ts';
import { smoothWeight, smoothedState } from '../动作/去跳.ts';
import type { SwordArt } from '@库/特效/拔刀剑剑技/剑技.ts';
import { actionTime, screenTime, type Beat, type BlockPos, type BoomDef, type BreakDef, type HitEvent, type LineCue, type PulseDef, type ShriekDef } from './类型.ts';
import { beat as b01 } from './01-古城无声.ts';
import { beat as b02 } from './02-追兵落城.ts';
import { beat as b03 } from './03-风矢借道.ts';
import { beat as b04 } from './04-破墙追击.ts';
import { beat as b05 } from './05-拆恼鬼.ts';
import { beat as b06 } from './06-迫击炮.ts';
import { beat as b07 } from './07-第四声.ts';
import { beat as b08 } from './08-监守者钻出.ts';
import { beat as b09 } from './09-借刀.ts';
import { beat as b10 } from './10-碎盾.ts';
import { beat as b11 } from './11-趁乱取卷.ts';
import { beat as b12 } from './12-交手.ts';
import { beat as b13 } from './13-传送脱身.ts';
import { beat as b14 } from './14-撤.ts';

// 还没排的段先放一个空镜（不进成片前都会换掉）
const placeholder = (key: SegKey): Beat => {
  const at: V3 = G4(-875.5, -50, 230.5);
  return {
    key,
    liYing: () => ({ pose: placePose(poses.guard, at, 0), blade: sheathed }),
    huangPan: () => ({ pose: placePose(poses.rest, at), hidden: true }),
    liuXinzhong: () => ({ pose: placePose(poses.rest, at), hidden: true }),
    shots: [{ name: '待排', t0: 0, t1: 1e9, cam: () => ({ pos: G4(-880, -46, 238), tgt: G4(-875.5, -49, 230.5), lens: 24 }) }],
  };
};

const authored: Partial<Record<SegKey, Beat>> = { [b01.key]: b01, [b02.key]: b02, [b03.key]: b03, [b04.key]: b04, [b05.key]: b05, [b06.key]: b06, [b07.key]: b07, [b08.key]: b08, [b09.key]: b09, [b10.key]: b10, [b11.key]: b11, [b12.key]: b12, [b13.key]: b13, [b14.key]: b14 };

const artSpan = (x: SwordArt): [number, number] => {
  if (x.kind === 'arc') return [x.arc.sec, x.arc.sec + (x.arc.sweepSec ?? 5 / 60)];
  const sec = x.kind === 'drive' ? x.drive.sec : x.kind === 'rapid' ? x.rapid.sec : x.kind === 'swords' ? x.swords.sec : x.jc.sec;
  return [sec, sec];
};
/** 三个人的关节角去突跳（动作/去跳.ts，用户 12-05 要动作接近真人）。这些时刻前后原样：段头段尾（和上下段交接的姿势）、切镜、
 *  打中（接触那一帧）、李樱砍盾和剑技从出手到扫完（刀身、斩击弧照原姿势算） */
const deJitter = (b: Beat, sec: number): Beat => {
  const end = actionTime(sec, b.stops);
  const keep: [number, number][] = [[0, 0], [end, end], ...b.shots.map((s): [number, number] => [s.t0, s.t0]), ...(b.hits ?? []).map((h): [number, number] => [h.t, h.t])];
  const blade = (b.shieldHits ?? []).filter((h) => h.kind === 'blade').map((h): [number, number] => [h.t, h.t]);
  const li = smoothWeight([...keep, ...blade, ...(b.swordArts ?? []).map(artSpan)]);
  const others = smoothWeight(keep);
  return {
    ...b,
    liYing: (a) => smoothedState(b.liYing, a, li(a)),
    huangPan: (a) => smoothedState(b.huangPan, a, others(a)),
    liuXinzhong: (a) => smoothedState(b.liuXinzhong, a, others(a)),
  };
};
export const beats: Readonly<Record<SegKey, Beat>> = Object.fromEntries(segmentPlan.map((s) => [s.key, deJitter(authored[s.key] ?? placeholder(s.key), s.sec)])) as Record<SegKey, Beat>;
for (const s of segmentPlan) if (beats[s.key].key !== s.key) throw new Error(`段 ${s.key} 挂的戏是 ${beats[s.key].key}`);

/** 段内动作秒 → 故事秒（画面上那一刻） */
export const storyOf = (key: SegKey, a: number) => storyAt(key, screenTime(a, beats[key].stops));

// ---------- 全场的事件表（故事秒） ----------
export type Placed<T> = T & { story: number; seg: SegKey };
const collect = <T extends { t: number }>(pick: (b: Beat) => readonly T[] | undefined): Placed<T>[] =>
  segmentPlan.flatMap((s) => (pick(beats[s.key]) ?? []).map((e) => ({ ...e, story: storyOf(s.key, e.t), seg: s.key as SegKey }))).sort((a, b) => a.story - b.story);

export const allWool = collect((b) => b.wool);
export const allWoolGone = collect((b) => b.woolGone);
export const allLines: Placed<LineCue>[] = collect((b) => b.lines);
export const allHits: Placed<HitEvent>[] = collect((b) => b.hits);
export const allBreaks: Placed<BreakDef>[] = collect((b) => b.breaks);
export const allShrieks: Placed<ShriekDef>[] = collect((b) => b.shrieks);
export const allPulses: Placed<PulseDef>[] = collect((b) => b.pulses);
export const allDeaths = collect((b) => b.deaths);
export const allCrumbs = collect((b) => b.crumbs);
export const allDamage = collect((b) => b.damage);
export const allWarps = collect((b) => b.warps);
/** 音爆：蓄力开始、出手、打断都换成故事秒 */
export const allBooms: (Placed<BoomDef> & { fireStory: number; cutStory?: number })[] = segmentPlan.flatMap((s) =>
  (beats[s.key].booms ?? []).map((b) => ({ ...b, story: storyOf(s.key, b.t), fireStory: storyOf(s.key, b.fire ?? b.t + 1.7), cutStory: b.cut === undefined ? undefined : storyOf(s.key, b.cut), seg: s.key as SegKey })),
);
export const allChests = segmentPlan.flatMap((s) =>
  (beats[s.key].chests ?? []).map((c) => ({ chestId: c.chestId, open: storyOf(s.key, c.open), close: c.close === undefined ? undefined : storyOf(s.key, c.close), seg: s.key as SegKey })),
);

/** 故事秒 t 时地上有的羊毛（放下的、还没拆的），正在长的那几块带进度 */
export const woolAt = (t: number, growSec = 0.1) => {
  const placed: BlockPos[] = [];
  const growing: { w: BlockPos; k: number }[] = [];
  for (const w of allWool) {
    if (w.story > t) continue;
    if (allWoolGone.some((g) => g.story <= t && g.cell.every((v, i) => v === w.cell[i]))) continue;
    const k = (t - w.story) / growSec;
    if (k < 1) growing.push({ w: w.cell, k });
    else placed.push(w.cell);
  }
  return { placed, growing };
};
/** 故事秒 t 时开过的箱子号，和正开着的那一只 */
export const chestsAt = (t: number) => {
  const opened = allChests.filter((c) => c.open < t).map((c) => c.chestId);
  const current = allChests.find((c) => c.open - 0.6 <= t && (c.close === undefined || t <= c.close + 0.6));
  return { opened, current };
};
export const segStart = (key: SegKey) => segmentSpans[key].start;
