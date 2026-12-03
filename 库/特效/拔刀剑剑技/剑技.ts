// 拔刀剑剑技的总表（纯模块）：一场戏把用到的剑技列成 SwordArt[]，swordArtFrame 按这一秒算出要画的全部东西（月牙、光片、闪光片、幻影剑、次元斩的球、屏幕碎裂）和灯；
// 冲击扭曲（swordArtShocks）、碎方块（swordArtBreaks）是不随帧变的表，画面挂一次。画在 剑技层.tsx（`SwordArtLayer`），灯并进画布的 FxLightPool。
// 各招的参数、时序、出处见各自的文件：斩击弧.ts、刀气.ts、迅冲斩.ts、幻影剑.ts、次元斩.ts。坐标：场景坐标（格）；时间：秒，同一个钟。
import type { BreakEvent } from '../方块崩碎计划.ts';
import type { FxLight } from '../动态光.tsx';
import type { Shock } from '../冲击扭曲状态.ts';
import type { GlowItem } from '../命中火花状态.ts';
import { driveCutGlows, driveCutLights, driveFrame, driveGlows, driveLights, type Drive, type DriveCut } from './刀气.ts';
import { jcBreaks, jcCrescents, jcFlares, jcLights, jcLineGlows, jcShatterAt, jcShocks, jcSparks, jcSphereLayers, type JcShatter, type JcSphereLayer, type JudgementCut } from './次元斩.ts';
import { rapidBurstCrescents, rapidFlares, rapidLights, rapidLineGlows, rapidShocks, rapidSlashBreaks, rapidSparks, type RapidSlash } from './迅冲斩.ts';
import { slashArcFrame, slashArcLights, slashArcLines, slashArcSparks, type CrescentFrame, type SlashArc } from './斩击弧.ts';
import { swordFlares, swordGlows, swordLights, swordShocks, swordStates, type SummonedSwords, type SwordState } from './幻影剑.ts';
import type { Flare } from './闪光.ts';

export type SwordArt =
  | { kind: 'arc'; arc: SlashArc }
  | { kind: 'drive'; drive: Drive; cut?: DriveCut }
  | { kind: 'rapid'; rapid: RapidSlash }
  | { kind: 'swords'; swords: SummonedSwords }
  | { kind: 'jc'; jc: JudgementCut; groundZ?: number };

export type SwordArtFrame = {
  crescents: CrescentFrame[];
  glows: GlowItem[];
  flares: Flare[];
  swords: SwordState[];
  spheres: JcSphereLayer[];
  shatter: JcShatter | null;
  lights: FxLight[];
};

// 帧的时刻是两个浮点数相减（帧/60 − 镜头起点），常差一丁点落在整帧之前；「咔」、反色两帧这类按帧对齐的事件统一往后让 1 微秒
const FRAME_EPS = 1e-6;

export const swordArtFrame = (arts: readonly SwordArt[], frameSec: number): SwordArtFrame => {
  const sec = frameSec + FRAME_EPS;
  const f: SwordArtFrame = { crescents: [], glows: [], flares: [], swords: [], spheres: [], shatter: null, lights: [] };
  for (const a of arts) {
    switch (a.kind) {
      case 'arc': {
        const fr = slashArcFrame(a.arc, sec);
        if (fr) f.crescents.push(fr);
        f.glows.push(...slashArcLines(a.arc, sec), ...slashArcSparks(a.arc, sec));
        f.lights.push(...slashArcLights(a.arc, sec));
        break;
      }
      case 'drive': {
        const fr = driveFrame(a.drive, sec);
        if (fr) f.crescents.push(fr);
        f.glows.push(...driveGlows(a.drive, sec));
        f.lights.push(...driveLights(a.drive, sec));
        if (a.cut) {
          f.glows.push(...driveCutGlows(a.cut, sec));
          f.lights.push(...driveCutLights(a.cut, sec));
        }
        break;
      }
      case 'rapid':
        f.crescents.push(...rapidBurstCrescents(a.rapid, sec));
        f.glows.push(...rapidLineGlows(a.rapid, sec), ...rapidSparks(a.rapid, sec));
        f.flares.push(...rapidFlares(a.rapid, sec));
        f.lights.push(...rapidLights(a.rapid, sec));
        break;
      case 'swords':
        f.swords.push(...swordStates(a.swords, sec));
        f.glows.push(...swordGlows(a.swords, sec));
        f.flares.push(...swordFlares(a.swords, sec));
        f.lights.push(...swordLights(a.swords, sec));
        break;
      case 'jc': {
        f.crescents.push(...jcCrescents(a.jc, sec));
        f.glows.push(...jcLineGlows(a.jc, sec), ...jcSparks(a.jc, sec));
        f.flares.push(...jcFlares(a.jc, sec));
        f.spheres.push(...jcSphereLayers(a.jc, sec));
        f.lights.push(...jcLights(a.jc, sec));
        f.shatter ??= jcShatterAt(a.jc, sec);
        break;
      }
    }
  }
  return f;
};

/** 冲击扭曲（ShockDistortion 的 shocks，不随帧变） */
export const swordArtShocks = (arts: readonly SwordArt[]): Shock[] =>
  arts.flatMap((a) => (a.kind === 'rapid' ? rapidShocks(a.rapid) : a.kind === 'swords' ? swordShocks(a.swords) : a.kind === 'jc' ? jcShocks(a.jc) : []));

/** 碎方块事件（并进方块崩碎计划）：迅冲斩一路撞碎、次元斩炸坑；刀气切墙另有自己的计划（DriveCut.plan） */
export const swordArtBreaks = (arts: readonly SwordArt[]): BreakEvent[] =>
  arts.flatMap((a): BreakEvent[] => (a.kind === 'rapid' ? [rapidSlashBreaks(a.rapid)] : a.kind === 'jc' && a.groundZ !== undefined ? [jcBreaks(a.jc, a.groundZ)] : []));
