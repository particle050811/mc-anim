// 核对-剑技 的画面：古城4x 画布（夜视光照、全视距），视图内秒 τ 驱动李樱的招式和剑技（招式.ts、库/特效/拔刀剑剑技/）。
// 每一刀照刀尖扫过的三点定斩击弧；监守者当靶子（挨打那一下原版受击变红）；迅冲斩拖残影。光：动态光池（FxLightPool，6 盏）；
// 刀光、闪光的泛光走夜幕泛光（NightfallBloom 画场景），冲击扭曲在它画完以后扭，次元斩乙的屏幕碎裂、反色最后画。左上角写视图名和 τ。
import React from 'react';
import { AbsoluteFill } from 'remotion';
import { checkAspect } from '@engine/段/核对段.ts';
import { CheckLabel } from '@engine/段/核对画面.tsx';
import { useCurrentSec } from '@engine/段/时间.tsx';
import { rad } from '@engine/core/数学.ts';
import { FxLightPool } from '@库/特效/动态光.tsx';
import { NightfallBloom } from '@库/特效/夜幕刀光.tsx';
import { ShockDistortion } from '@库/特效/冲击扭曲.tsx';
import { Afterimage } from '@库/特效/残影.tsx';
import { planBreaks, type BreakPlan } from '@库/特效/方块崩碎计划.ts';
import { Warden } from '@库/生物/监守者.tsx';
import { arcFromPoints, type SlashArc } from '@库/特效/拔刀剑剑技/斩击弧状态.ts';
import { bladePoints } from '@库/特效/拔刀剑剑技/刀位.ts';
import { planDriveCut } from '@库/特效/拔刀剑剑技/刀气.ts';
import { swordArtBreaks, swordArtFrame, swordArtShocks, type SwordArt } from '@库/特效/拔刀剑剑技/剑技.ts';
import { SwordArtLayer } from '@库/特效/拔刀剑剑技/剑技层.tsx';
import { SpaceShatter } from '@库/特效/拔刀剑剑技/画面后期.tsx';
import { jcBlastSec } from '@库/特效/拔刀剑剑技/次元斩状态.ts';
import { rapidArriveSec } from '@库/特效/拔刀剑剑技/迅冲斩.ts';
import { swordPlans } from '@库/特效/拔刀剑剑技/幻影剑状态.ts';
import { actionAreaBlocks, actionAreaOrigin } from '../../地点/古城4x/动作区方块.ts';
import { AncientCity4xCanvas, LiYingWithBlade } from '../../篇/古城寻卷/古城戏台/古城画面.tsx';
import { sceneOf, type Actor } from './招式.ts';
import { timeline, type ViewKey } from './视图.ts';

const world = () => ({ grid: actionAreaBlocks(), origin: actionAreaOrigin });

// 每个镜头的剑技全表（斩击弧照刀尖三点定、刀气切墙算好）、碎方块计划、冲击扭曲：按视图缓存
type Built = { arts: SwordArt[]; plan: BreakPlan | null; shocks: ReturnType<typeof swordArtShocks>; hurtAt: number[] };
const builtCache = new Map<ViewKey, Built>();
const builtOf = (key: ViewKey): Built => {
  const hit = builtCache.get(key);
  if (hit) return hit;
  const scene = sceneOf(key);
  const arcs: SlashArc[] = (scene.actor?.strikes ?? []).map((s, i) => {
    const actor = scene.actor!;
    const tip = (t: number) => bladePoints(actor.pose(t), actor.blade(t)).tip;
    const tm = (s.strikeFrom + s.strikeTo) / 2;
    return arcFromPoints(s.strikeFrom, tip(s.strikeFrom), tip(tm), tip(s.strikeTo), { radiusScale: 1.3, minRadius: 1.4, sweepSec: s.strikeTo - s.strikeFrom, intensity: s.intensity, seed: 11 + i * 17 });
  });
  const arts: SwordArt[] = [...arcs.map((arc): SwordArt => ({ kind: 'arc', arc })), ...scene.arts.map((a): SwordArt => (a.kind === 'drive' ? { ...a, cut: planDriveCut(a.drive, world()) } : a))];
  const drive = arts.find((a) => a.kind === 'drive');
  const events = swordArtBreaks(arts);
  const plan = drive?.kind === 'drive' && drive.cut ? drive.cut.plan : events.length ? planBreaks(world(), events) : null;
  // 监守者挨打的时刻：迅冲斩穿过去、幻影剑扎上、次元斩炸开
  const hurtAt = scene.arts.flatMap((a) =>
    a.kind === 'rapid' ? [a.rapid.sec + (rapidArriveSec(a.rapid) - a.rapid.sec) * 0.55] : a.kind === 'swords' ? swordPlans(a.swords).map((p) => p.hit) : a.kind === 'jc' ? [jcBlastSec(a.jc)] : [],
  );
  const built = { arts, plan, shocks: swordArtShocks(arts), hurtAt };
  builtCache.set(key, built);
  return built;
};

// 原版受击变红：10 刻（同 监守者.tsx 的 hurt）
const hurtOf = (hits: readonly number[], τ: number) => {
  let k = 0;
  for (const h of hits) if (τ >= h && τ < h + 0.5) k = Math.max(k, 1 - (τ - h) / 0.5);
  return k;
};

const LiYingAt: React.FC<{ actor: Actor; t: number }> = ({ actor, t }) => {
  const aim = actor.blade(t);
  return <LiYingWithBlade pose={actor.pose(t)} bladeOn={aim.drawn} blade={aim.angle} bladeSide={aim.side} />;
};

const picture: React.FC = () => {
  const sec = useCurrentSec();
  const { v, τ } = timeline.at(sec);
  const scene = sceneOf(v.key);
  const built = builtOf(v.key);
  const frame = swordArtFrame(built.arts, τ);
  const actor = scene.actor;
  return (
    <AbsoluteFill style={{ background: '#000' }}>
      <AncientCity4xCanvas cam={v.cam} width={checkAspect.width} height={checkAspect.height} segment="7-1" breaks={built.plan ? { plan: built.plan, sec: τ } : undefined}>
        {actor && <LiYingAt actor={actor} t={τ} />}
        {actor?.ghost?.(τ) && <Afterimage lags={[1 / 60, 2 / 60, 3 / 60, 5 / 60]} opacity={0.4} sec={τ} position={(x) => actor.pose(x).loc} render={(x) => <LiYingAt actor={actor} t={x} />} />}
        {scene.warden && (
          <group position={scene.warden.p} rotation={[0, 0, rad(scene.warden.yaw)]}>
            <Warden sec={τ + 3} hurt={hurtOf(built.hurtAt, τ)} />
          </group>
        )}
        <SwordArtLayer frame={frame} />
        <FxLightPool lights={frame.lights} />
        <NightfallBloom />
        <ShockDistortion sec={τ} shocks={built.shocks} drawsScene={false} />
        <SpaceShatter shatter={frame.shatter} />
      </AncientCity4xCanvas>
      <CheckLabel title={`${v.name}　τ ${τ.toFixed(3)} 秒`} note={v.note} />
    </AbsoluteFill>
  );
};

export default picture;
