// 核对-剑技 的画面：古城4x 画布（夜视光照、全视距），视图内秒 τ 驱动李樱的招式（招式.ts）和剑技特效（库/特效/拔刀剑剑技/）。
// 特效的光：动态光池（FxLightPool，6 盏）；刀光、闪光的泛光走夜幕泛光（NightfallBloom 画场景），冲击扭曲在它画完以后扭。左上角写视图名和 τ。
import React from 'react';
import { AbsoluteFill } from 'remotion';
import { checkAspect } from '@engine/段/核对段.ts';
import { CheckLabel } from '@engine/段/核对画面.tsx';
import { useCurrentSec } from '@engine/段/时间.tsx';
import { FxLightPool, type FxLight } from '@库/特效/动态光.tsx';
import { GlowQuads } from '@库/特效/光片.tsx';
import type { GlowItem } from '@库/特效/命中火花状态.ts';
import { NightfallBloom } from '@库/特效/夜幕刀光.tsx';
import { ShockDistortion } from '@库/特效/冲击扭曲.tsx';
import type { Shock } from '@库/特效/冲击扭曲状态.ts';
import { CrescentMeshes } from '@库/特效/拔刀剑剑技/斩击弧.tsx';
import { arcFromPoints, slashArcFrame, slashArcLights, slashArcLines, slashArcSparks, type CrescentFrame, type SlashArc } from '@库/特效/拔刀剑剑技/斩击弧.ts';
import { bladePoints } from '@库/特效/拔刀剑剑技/刀位.ts';
import { driveCutGlows, driveCutLights, driveFrame, driveGlows, driveLights, planDriveCut, type DriveCut } from '@库/特效/拔刀剑剑技/刀气.ts';
import { actionAreaBlocks, actionAreaOrigin } from '../../地点/古城4x/动作区方块.ts';
import { AncientCity4xCanvas, LiYingWithBlade } from '../../篇/古城寻卷/古城戏台/古城画面.tsx';
import { actorOf, driveSpec, type Actor } from './招式.ts';
import { timeline, type ViewKey } from './视图.ts';

// 每一刀照刀尖扫过的三点定一道弧（按视图缓存）
const arcCache = new Map<ViewKey, SlashArc[]>();
const arcsOf = (key: ViewKey, actor: Actor): SlashArc[] => {
  let arcs = arcCache.get(key);
  if (arcs) return arcs;
  arcs = actor.strikes.map((s, i) => {
    const tip = (t: number) => bladePoints(actor.pose(t), actor.blade(t)).tip;
    const tm = (s.strikeFrom + s.strikeTo) / 2;
    return arcFromPoints(s.strikeFrom, tip(s.strikeFrom), tip(tm), tip(s.strikeTo), {
      radiusScale: 1.5,
      minRadius: 1.6,
      sweepSec: s.strikeTo - s.strikeFrom,
      intensity: s.intensity,
      seed: 11 + i * 17,
    });
  });
  arcCache.set(key, arcs);
  return arcs;
};

let driveCutCache: DriveCut | null = null;
const driveCut = () => (driveCutCache ??= planDriveCut(driveSpec, { grid: actionAreaBlocks(), origin: actionAreaOrigin }));

type Fx = { crescents: CrescentFrame[]; glows: GlowItem[]; lights: FxLight[]; shocks: Shock[] };
const fxOf = (key: ViewKey, actor: Actor | undefined, τ: number): Fx => {
  const fx: Fx = { crescents: [], glows: [], lights: [], shocks: [] };
  if (actor) {
    for (const arc of arcsOf(key, actor)) {
      const fr = slashArcFrame(arc, τ);
      if (fr) fx.crescents.push(fr);
      fx.glows.push(...slashArcLines(arc, τ), ...slashArcSparks(arc, τ));
      fx.lights.push(...slashArcLights(arc, τ));
    }
  }
  if (key === 'drive') {
    const fr = driveFrame(driveSpec, τ);
    if (fr) fx.crescents.push(fr);
    const cut = driveCut();
    fx.glows.push(...driveGlows(driveSpec, τ), ...driveCutGlows(cut, τ));
    fx.lights.push(...driveLights(driveSpec, τ), ...driveCutLights(cut, τ));
  }
  return fx;
};

const picture: React.FC = () => {
  const sec = useCurrentSec();
  const { v, τ } = timeline.at(sec);
  const actor = actorOf(v.key);
  const fx = fxOf(v.key, actor, τ);
  return (
    <AbsoluteFill style={{ background: '#000' }}>
      <AncientCity4xCanvas cam={v.cam} width={checkAspect.width} height={checkAspect.height} segment="7-1" breaks={v.key === 'drive' ? { plan: driveCut().plan, sec: τ } : undefined}>
        {actor && <LiYingWithBlade pose={actor.pose(τ)} bladeOn blade={actor.blade(τ).angle} bladeSide={actor.blade(τ).side} />}
        <CrescentMeshes frames={fx.crescents} />
        <GlowQuads items={fx.glows} />
        <FxLightPool lights={fx.lights} />
        <NightfallBloom />
        <ShockDistortion sec={τ} shocks={fx.shocks} drawsScene={false} />
      </AncientCity4xCanvas>
      <CheckLabel title={`${v.name}　τ ${τ.toFixed(3)} 秒`} note={v.note} />
    </AbsoluteFill>
  );
};

export default picture;
