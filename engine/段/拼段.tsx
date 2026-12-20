// 几段 Composition 各截一段 [从, 到) 首尾相接，拼成一个 Composition：每截是一个带 trimBefore 的 <Sequence>，
// 截里的组件看到的时间和单独渲那一段时一样。帧位和截里的时钟在 拼段时序.ts（加载计划照它换时钟）。
// 每秒：从、到 以 1/每秒 秒为一格（截表直接写秒的给 1），按 Composition 帧率换算，可以落在两帧之间。
import React, { useEffect } from 'react';
import { Internals, Sequence } from 'remotion';
import { useCurrentSec, useFrameRate, useOutputFrame } from './时间.tsx';
import { NextCanvasFrame } from './画布复用.ts';
import { stitchSpans, type Clip, type ClipSpan } from '../core/拼段时序.ts';

export type { Clip } from '../core/拼段时序.ts';
/**
 * picture：这一截的画面组件。preload：切到这一截之前先取它头一帧要的东西（只取不画，取的东西进各自的模块缓存，见 方块网格.tsx 的 preloadBlockMeshes），
 * 参数是这一截露出的头一个输出帧（段里的帧号，拼段在段的最外层）；可以调好几次，要自己去重
 */
export type PictureCut = Clip & { picture: React.ComponentType; preload?: (firstFrame: number) => void };

// 切点前几帧开始先取：穿塔 188 帧前取齐一镜到底新挂的 5 个 .bin（城堡 129 MB 那份最慢）量到 1.16 秒，这一段每帧中位 0.23～0.29 秒，
// 8 帧约 2 秒，留了近一倍（11-23 量，.agents/memory/优化/渲染性能.md「切点预取」）
const LEAD_FRAMES = 8;
const PreloadNext: React.FC<{ spans: readonly ClipSpan<PictureCut>[] }> = ({ spans }) => {
  const frame = useOutputFrame();
  useEffect(() => {
    for (const { cut, from } of spans) {
      const first = Math.ceil(from);
      if (cut.preload && frame < first && frame >= first - LEAD_FRAMES) cut.preload(first);
    }
  }, [spans, frame]);
  return null;
};

export const SegmentStitch: React.FC<{ cuts: readonly PictureCut[]; perSec: number }> = ({ cuts, perSec: perSec }) => {
  const fps = useFrameRate();
  const spans = stitchSpans(cuts, perSec, fps);
  // 内外层先切的那个决定何时再用跨画布网格。切点落在两帧间时保守留到前一帧，避免浮点误差漏留。
  const outside = React.useContext(NextCanvasFrame);
  // 加载计划用整段的帧号，内层时钟带着 Sequence 起点和 trimBefore，不能先取整。
  const origin = Internals.useTimelinePosition() - useCurrentSec() * fps;
  return (
    <>
      {spans.some((s) => s.cut.preload) && <PreloadNext spans={spans} />}
      {spans.map(({ cut: { segment: segKey, 从: fromSec, dest: toSec, picture: Part }, from, durationInFrames, trimBefore }, index) => (
        <Sequence key={`${segKey}:${fromSec}`} name={`${segKey} [${fromSec}, ${toSec})`} from={from} durationInFrames={durationInFrames} trimBefore={trimBefore}>
          <NextCanvasFrame.Provider value={Math.min(outside, Math.floor(origin + (spans[index + 1]?.from ?? Infinity)))}>
            <Part />
          </NextCanvasFrame.Provider>
        </Sequence>
      ))}
    </>
  );
};
