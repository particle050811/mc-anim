// 段里取时间：一律用秒（用户 11-06 定「直接原生 60 FPS」「不应该都是按函数那种写的吗」，.agents/memory/决策/0015-原生60帧.md）。
// useCurrentSec() = Composition 帧 ÷ 帧率，带小数；嵌套 Sequence 的偏移照常算进去（里面拿到的是从那个 Sequence 起算的秒）。
// Composition 按成片帧率跑，第 0 帧就是段起点（段长对齐到 1/60 秒，段界没有零头）。
// 段、场、库代码不直接调 useCurrentFrame()（anim check 的「时间」规则）；非要一帧一个的（核对视图）用 useViewIndex。
import React, { createContext, useContext, type ReactNode } from 'react';
import { Internals, Sequence, useCurrentFrame, useVideoConfig } from 'remotion';

/**
 * 这一层（最近的 Sequence，不在 Sequence 里就是整段）当前这一帧之后还有几秒（最后一帧时为 0）。
 * 只给往后看的东西用：体素世界按航线提前备区段不越过这一截的末尾（engine/voxel/世界.tsx 的 `useLookahead`）
 */
export const useSecLeft = (): number => {
  const { durationInFrames, fps } = useVideoConfig();
  return Math.max(0, durationInFrames - 1 - useCurrentFrame()) / fps;
};

/**
 * 这一层（最近的 Sequence）露出来的第一帧到当前这一帧过了几秒（第一帧时为 0；Sequence 带 trimBefore 时第一帧的帧号不是 0）。
 * 只给按航线回看的东西用：体素世界的航线定级从这一截的头算起（engine/voxel/航线定级.ts）
 */
export const useSecSinceStart = (): number => {
  const firstFrame = Math.max(0, -(useContext(Internals.SequenceContext)?.cumulatedNegativeFrom ?? 0));
  return Math.max(0, useCurrentFrame() - firstFrame) / useVideoConfig().fps;
};

/** Composition 一秒几帧。只给时间工具自己和声音换算用，画面代码用秒 */
export const useFrameRate = (): number => useVideoConfig().fps;

/** 当前时刻（秒，带小数）：段内从段起点算，在 <SecondSequence> 里从它的起点算 */
export const useCurrentSec = (): number => useCurrentFrame() / useFrameRate();

// 场钟：本段在场时间线上的起秒（出帧.ts 的 sceneStartSecTable，注册工厂.tsx 按清单给每个 Composition 包一层），没包的（单测、别的入口）是 0
const sceneStartContext = createContext(0);
export const SceneStartProvider: React.FC<{ startSec: number; children: ReactNode }> = ({ startSec, children }) => <sceneStartContext.Provider value={startSec}>{children}</sceneStartContext.Provider>;

/**
 * 场钟（秒）：本段在场时间线上的起秒 + 段顶层的秒。段顶层的秒取 Composition 的帧，不管嵌在哪层 Sequence 里（拼段的各截、SecondSequence 里拿到的都是段的第几秒），
 * 所以切点前后、同一场首尾相接的段之间都是连续的；只由这一帧定，乱序出帧一样。
 * 只给要跨切点、跨段连续走的东西用（云随风，engine/light/大气/云.ts）；画面编排照旧用 useCurrentSec
 */
export const useSceneClockSec = (): number => useContext(sceneStartContext) + Internals.useTimelinePosition() / useFrameRate();

/** 按秒写的 Sequence：起秒、长秒、剪秒（= trimBefore，里面的第 0 秒对应外面内容的第几秒）。帧号可以是小数，不对齐到任何帧网格 */
export const SecondSequence: React.FC<{ startSec?: number; 长秒?: number; trimSec?: number; name?: string; layout?: 'none' | 'absolute-fill'; children: ReactNode }> = ({ startSec = 0, 长秒: durSec, trimSec = 0, name, layout, children }) => {
  const r = useFrameRate();
  return (
    <Sequence from={startSec * r} {...(durSec !== undefined ? { durationInFrames: durSec * r } : {})} {...(trimSec ? { trimBefore: trimSec * r } : {})} {...(name ? { name } : {})} {...(layout ? { layout } : {})}>
      {children}
    </Sequence>
  );
};

/**
 * 输出帧落在当前时间轴的哪个零头（0 ≤ x < 1）：这一层的第 g 个输出帧在帧号 整数 + x 上（带小数 from 的 Sequence 算进去）。
 * 只给声音用（段画面.tsx 放一声：把 cue 起点前移到输出帧上、用负的 trimBefore 补静音，起点按样本准）
 */
export const useOutputFrameRemainder = (): number => {
  const f = useCurrentFrame();
  const x = f - Math.floor(f);
  return x < 1e-6 || x > 1 - 1e-6 ? 0 : x;
};

/** 这一层的第 0 帧在 Composition 的位置，保留 Sequence 起点和 trimBefore 的小数，供拼段把切点换回加载计划的帧号。 */
export const useSequenceOrigin = (): number => Internals.useTimelinePosition() - useCurrentFrame();

/** 这一层的第几个输出帧（整数）。只给按输出帧排的东西用（注册工厂.tsx 的字幕层：字幕是 pipeline 按输出帧切好的），画面一律按秒写 */
export const useOutputFrame = (): number => Math.round(useCurrentFrame());

/**
 * 核对 Composition 的视图下标：一个视图占 1 ÷ 每秒 秒（段长 = 视图数 ÷ 每秒），第几个视图按秒算。只给核对用：正片画面一律按秒写。
 * 每秒 = 1：第 i 个视图在第 i 秒（60 帧输出时第 60i 帧起）
 */
export const useViewIndex = (perSec = 1): number => Math.max(0, Math.floor(useCurrentSec() * perSec + 1e-9));
