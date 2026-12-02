// 古城借刀两场的场时间线内容：段界事件（<段键>.起、<段键>.止）、台词开口（说:<台词 id>），按场换成场时间线的秒。纯模块，场/*/时间线.ts 引。
import type { EventDef } from '@engine/段/时间线.ts';
import { sceneSpans, segmentPlan, segmentSpans, type SceneKey } from './时钟.ts';
import { allLines } from './戏/全场.ts';

const round6 = (x: number) => Math.round(x * 1e6) / 1e6;
export const lineEvent = (id: string) => `说:${id}`;

export const sceneEvents = (scene: SceneKey): Record<string, EventDef> => {
  const off = sceneSpans[scene].start;
  const out: Record<string, EventDef> = {};
  for (const s of segmentPlan) {
    if (s.scene !== scene) continue;
    out[`${s.key}.起`] = { 在: { sec: round6(segmentSpans[s.key].start - off) }, basis: '借刀/时钟.ts 的段长（Agent 按戏定）' };
    out[`${s.key}.止`] = { 在: { sec: round6(segmentSpans[s.key].end - off) }, basis: '借刀/时钟.ts 的段长（Agent 按戏定）' };
  }
  for (const l of allLines) {
    if (segmentSpans[l.seg].scene !== scene) continue;
    out[lineEvent(l.id)] = { 在: { sec: round6(l.story - off) }, basis: `借刀/戏 里 ${l.seg} 的台词开口` };
  }
  return out;
};
export const sceneDuration = (scene: SceneKey) => round6(sceneSpans[scene].end - sceneSpans[scene].start);
/** 在这一段开口的台词 id（段.ts 的声音回调拿去 说）；台词都说在段里，不跨段 */
export const segLines = (key: string) => allLines.filter((l) => l.seg === key).map((l) => l.id);
