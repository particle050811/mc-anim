// 拔刀剑剑技的总表（纯模块）：一场戏把用到的剑技列成 SwordArt[]，swordArtFrame 按这一秒算出要画的全部东西（月牙、光片、闪光片、幻影剑、次元斩的球、屏幕碎裂）和灯；
// 冲击扭曲（swordArtShocks）、碎方块（swordArtBreaks）、打中炸开这些时刻（swordArtEvents，给受击、镜头抖、音效对点）是不随帧变的表，画面挂一次。
// 画在 剑技层.tsx（`SwordArtLayer`），灯并进画布的 FxLightPool。
// 各招的参数、时序、出处见各自的文件：斩击弧状态.ts、刀气.ts、迅冲斩.ts、幻影剑状态.ts、次元斩状态.ts。坐标：场景坐标（格）；时间：秒，同一个钟。
import type { V3 } from '../../../engine/core/坐标.ts';
import type { BreakEvent } from '../方块崩碎计划.ts';
import type { FxLight } from '../动态光.tsx';
import type { Shock } from '../冲击扭曲状态.ts';
import type { GlowItem } from '../命中火花状态.ts';
import { driveCutGlows, driveCutLights, driveFrame, driveGlows, driveLights, type Drive, type DriveCut } from './刀气.ts';
import { jcBlastSec, jcBreaks, jcCrescents, jcFlares, jcLights, jcLineGlows, jcShatterAt, jcShocks, jcSparks, jcSphereLayers, type JcShatter, type JcSphereLayer, type JudgementCut } from './次元斩状态.ts';
import { rapidArriveSec, rapidBurstCrescents, rapidBursts, rapidFlares, rapidLights, rapidLineGlows, rapidShocks, rapidSlashBreaks, rapidSparks, type RapidSlash } from './迅冲斩.ts';
import { slashArcFrame, slashArcLights, slashArcLines, slashArcSparks, type CrescentFrame, type SlashArc } from './斩击弧状态.ts';
import { swordFlares, swordGlows, swordLights, swordPlans, swordShocks, swordStates, type SummonedSwords, type SwordState } from './幻影剑状态.ts';
import type { Flare } from './闪光状态.ts';
import { vAdd, vScale } from './共用.ts';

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

/** 一招里出手、打中、炸开的时刻：what 写是哪一下，strength 0～1（全招最重的那下 1），给受击变红、镜头抖、顿帧、音效对点 */
export type SwordArtEvent = { sec: number; at: V3; what: string; strength: number };
export const swordArtEvents = (arts: readonly SwordArt[]): SwordArtEvent[] =>
  arts
    .flatMap((a): SwordArtEvent[] => {
      switch (a.kind) {
        case 'arc':
          return [{ sec: a.arc.sec + (a.arc.sweepSec ?? 5 / 60), at: a.arc.center, what: '斩击弧扫完', strength: 0.3 * (a.arc.intensity ?? 1) }];
        case 'drive': {
          const out: SwordArtEvent[] = [{ sec: a.drive.sec, at: a.drive.from, what: '刀气出手', strength: 0.3 }];
          const first = a.cut?.lines[0];
          if (a.cut && first) {
            const at = vScale(vAdd(first.a, first.b), 0.5);
            out.push({ sec: a.cut.firstCutSec, at, what: '刀气切进墙', strength: 0.6 }, { sec: a.cut.landSec, at, what: '切下的那截落地', strength: 0.5 });
          }
          return out;
        }
        case 'rapid':
          return [
            { sec: a.rapid.sec, at: a.rapid.from, what: '迅冲斩起步', strength: 0.4 },
            { sec: rapidArriveSec(a.rapid), at: a.rapid.to, what: '迅冲斩到位', strength: 0.5 },
            ...rapidBursts(a.rapid).map((b, i, all) => ({ sec: b.sec, at: b.at, what: i === all.length - 1 ? '斩痕最后一处炸开' : '斩痕炸开', strength: i === all.length - 1 ? 1 : 0.5 })),
          ];
        case 'swords':
          return swordPlans(a.swords).flatMap((p) => [
            { sec: p.hit, at: p.hitPoint, what: '幻影剑扎上', strength: 0.4 },
            { sec: p.burst, at: p.hitPoint, what: '幻影剑炸开', strength: 0.5 },
          ]);
        case 'jc':
          return a.jc.variant === 'A'
            ? [{ sec: a.jc.sec, at: a.jc.center, what: '收刀咔·全部斩开', strength: 1 }]
            : [
                { sec: a.jc.sec, at: a.jc.center, what: '收刀咔·反色碎裂', strength: 1 },
                { sec: jcBlastSec(a.jc), at: a.jc.center, what: '碎片散开·后炸', strength: 1 },
              ];
      }
    })
    .sort((x, y) => x.sec - y.sec);
