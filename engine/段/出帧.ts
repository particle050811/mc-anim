// 段在输出帧上的位置（纯数据，pipeline 也 import）：段长对齐到 1/段格 秒（段定义.ts），成片按成片档的帧率出（4K60、1080P60）。
// 第 0 个输出帧就是段起点，段内第 g 帧是第 g ÷ fps 秒，段和段之间没有零头（用户 11-06 定原生 60 帧，.agents/memory/决策/0015-原生60帧.md）。
import { segDurSec, segFrameCount, type SegmentDef } from './段定义.ts';

/** 清单顺序里各正片段的全片起帧（输出帧；核对段不进成片，各自从 0 起） */
export const filmStartFrameTable = (segments: readonly { key: string; segment: Pick<SegmentDef, 'sec'> }[], fps: number): Map<string, number> => {
  const frameMap = new Map<string, number>();
  let at = 0;
  for (const s of segments) {
    if (s.key.startsWith('核对-')) {
      frameMap.set(s.key, 0);
      continue;
    }
    frameMap.set(s.key, at);
    at += segFrameCount(s.segment, fps);
  }
  return frameMap;
};

/**
 * 各段在本场场时间线上的起秒（时间.tsx 的 useSceneClockSec：云随风这种要跨段连续走的东西用）。场窗口段取 场窗口.起秒（段画面.tsx 的 useSeg().sceneSec 同一个起点）；
 * 老段（只写段长，第 6、7 章）照 老段接续.ts 的 continueOldSeg 不给起秒时的摆法：清单里同一场的段按顺序首尾相接，接在同一场上一段的止上。核对段各自从 0 起。
 * pipeline 同一个函数算，记进闭包里有云的段的指纹（pipeline/指纹/指纹.ts 的 sceneStartSec）：前面同一场的段改长短，后面的段跟着过期
 */
export const sceneStartSecTable = (segments: readonly { key: string; segment: Pick<SegmentDef, 'sec' | 'scene' | 'sceneWindow'> }[]): Map<string, number> => {
  const startMap = new Map<string, number>();
  const sceneEnd = new Map<string, number>();
  for (const { key, segment: s } of segments) {
    if (key.startsWith('核对-')) {
      startMap.set(key, 0);
      continue;
    }
    const start = s.sceneWindow?.startSec ?? sceneEnd.get(s.scene) ?? 0;
    startMap.set(key, start);
    sceneEnd.set(s.scene, s.sceneWindow?.endSec ?? start + segDurSec(s));
  }
  return startMap;
};
