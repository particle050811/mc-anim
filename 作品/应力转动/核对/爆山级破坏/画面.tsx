// 核对-爆山级破坏 画面：古城4x 真实画布 + 全套爆山级破坏底座（硬保护区、多尺度连体飞石、坑沿压斜方块、大碎块亮线、防贴镜头缩没）与超高速观感底座。
import React from 'react';
import { AbsoluteFill } from 'remotion';
import type { V3 } from '@engine/core/坐标.ts';
import { rad } from '@engine/core/数学.ts';
import { checkAspect } from '@engine/段/核对段.ts';
import { CheckLabel } from '@engine/段/核对画面.tsx';
import { useCurrentSec } from '@engine/段/时间.tsx';
import { LiYing } from '@库/角色/李樱.tsx';
import { HuangPan, LiuXinzhong } from '../../角色/追兵.tsx';
import { standPose, type FigurePose } from '@库/角色/骨架姿势.ts';
import { Warden, type WardenFrame } from '@库/生物/监守者.tsx';
import type { BreakPlan } from '@库/特效/方块崩碎计划.ts';
import { ShockDistortion } from '@库/特效/冲击扭曲.tsx';
import type { Shock, ShockTube } from '@库/特效/冲击扭曲状态.ts';
import type { FxLight } from '@库/特效/动态光.tsx';
import { EnvFxLayer, groundSmash, wallImpact } from '@库/特效/环境交互.tsx';
import { ExplosionFx } from '@库/特效/爆炸.tsx';
import { explosionFx, explosionLights } from '@库/特效/爆炸计划.ts';
import { SonicBoomFx, wardenChest } from '@库/特效/监守者音爆过程.tsx';
import { sonicBoomFx, sonicBoomLights, sonicBoomShocksAt, wardenYawToward } from '@库/特效/监守者音爆过程计划.ts';
import { NightfallBloom } from '@库/特效/夜幕刀光.tsx';
import { Afterimage } from '@库/特效/残影.tsx';
import { shakeCam, type Impact } from '@库/特效/震屏.ts';
import {
  BoostShockRingFx,
  boostRingLights,
  boostRingShocks,
  HIGH_SPEED_AFTERIMAGE,
  rocketJumpFxSpec,
  WindConeFx,
  type SpeedDashSpec,
} from '@库/特效/高速观感.tsx';
import { AncientCity4xCanvas } from '../../篇/古城寻卷/古城戏台/古城画面.tsx';
import { planCityBreaks } from '../../篇/古城寻卷/借刀/崩碎.ts';
import { MOUNTAIN_DEBRIS_SCREEN_CAP } from '../../篇/古城寻卷/借刀/画面.tsx';
import { arenaFloorZ, boomTargetAt, breachAt, breachDir, dashStart, mortarAt, rocketStart, slamAt, timeline, type ShowcaseKind, type View } from './视图.ts';

type Frame = {
  content: React.ReactNode;
  shocks?: readonly Shock[];
  tubes?: readonly ShockTube[];
  impacts?: readonly Impact[];
  lights?: readonly FxLight[];
};
type SceneBuild = { breaks: BreakPlan | null; at: (tau: number) => Frame };

const NEAR_FADE = [0.6, 1.6] as const;

// ---------- 场景 1：迫击炮爆山级炸地（兼验尖啸体硬保护区） ----------
const buildMortarBig = (v: View): SceneBuild => {
  const plan = explosionFx({
    at: mortarAt,
    sec: v.key,
    size: 4.8,
    ground: arenaFloorZ,
    tier: 'mountain',
    seed: 101,
  });
  return {
    breaks: plan.breakEvent ? planCityBreaks([plan.breakEvent]) : null,
    at: (tau) => ({
      content: <ExplosionFx plan={plan} sec={tau} seed={101} />,
      shocks: plan.shocks,
      impacts: plan.impacts,
      lights: explosionLights(plan, tau),
    }),
  };
};

// ---------- 场景 2：强者撞穿古城整面厚墙 ----------
const buildWallBreach = (v: View): SceneBuild => {
  const speed = 38;
  const fx = wallImpact({
    sec: v.key,
    at: breachAt,
    normal: [-1, 0, 0],
    velocity: [breachDir[0] * speed, breachDir[1] * speed, breachDir[2] * speed],
    width: 6.8,
    height: 5.8,
    penetrate: true,
    depth: 6.5,
    tier: 'mountain',
    cracks: false,
    seed: 202,
  });
  const runnerPos = (t: number): V3 => {
    const dt = t - v.key;
    return [breachAt[0] + dt * speed, breachAt[1], breachAt[2] - 1.6];
  };
  const dashSpec: SpeedDashSpec = {
    t0: v.key - 0.15,
    t1: v.key + 0.65,
    posAt: (t) => {
      const p = runnerPos(t);
      return [p[0], p[1], p[2] + 1.0];
    },
    style: 'knockback',
    minSpeed: 18,
    fullSpeed: 38,
    cone: { radius: 1.85, length: 5.6, rings: 3 },
    streaks: { count: 40, radiusRange: [1.1, 4.0], length: 1.2 },
    seed: 205,
  };
  const runnerPose = (t: number): FigurePose => ({
    ...standPose(runnerPos(t)),
    yaw: -90,
    pitch: -34,
    armR: -65,
    armL: 55,
    legR: -48,
    legL: 42,
    kneeR: 35,
    kneeL: 55,
  });
  return {
    breaks: planCityBreaks(fx.breaks),
    at: (tau) => {
      // 柔和的破墙环境补光 + 撞击瞬时暖光，让 4 格厚深板岩高墙断面、贯穿巨洞和喷涌飞石层次清晰可读
      const hitDt = tau - v.key;
      const hitGlow = hitDt >= 0 && hitDt < 0.7 ? 140 * Math.exp(-hitDt / 0.18) : 0;
      const lights: FxLight[] = [
        { at: [breachAt[0] + 5.5, breachAt[1] - 3.5, breachAt[2] + 2.5], color: '#8ac2ff', intensity: 48, distance: 32, decay: 1.3 },
        ...(hitGlow > 1 ? [{ at: [breachAt[0] + 2.2, breachAt[1], breachAt[2] + 0.5] as V3, color: '#ffb566', intensity: hitGlow, distance: 26, decay: 1.2 }] : []),
      ];
      return {
        content: (
          <>
            <EnvFxLayer fx={fx} sec={tau} />
            <HuangPan pose={runnerPose(tau)} jointed />
            <Afterimage {...HIGH_SPEED_AFTERIMAGE} sec={tau} position={(x) => runnerPos(x)} render={(x) => <HuangPan pose={runnerPose(x)} jointed />} />
            <WindConeFx specs={[dashSpec]} sec={tau} nearFade={NEAR_FADE} />
          </>
        ),
        shocks: fx.shocks,
        impacts: fx.impacts,
        lights,
      };
    },
  };
};

// ---------- 场景 3：监守者灾变砸地 + 音爆贯通巨沟（跨拍持续留痕） ----------
const buildWardenSonic = (v: View): SceneBuild => {
  const slamSec = 0.35;
  const chargeSec = 0.6;
  const fireSec = v.key;
  const yaw = wardenYawToward(slamAt, boomTargetAt);
  const wardenAt = (tau: number): WardenFrame => {
    const boom = tau - chargeSec;
    return { p: slamAt, entityYaw: yaw, props: { sec: tau, 音爆: boom >= 0 && boom < 3 ? boom : undefined, sceneLight: true } };
  };
  const smashFx = groundSmash({ sec: slamSec, at: slamAt, radius: 7.4, strength: 1.5, tier: 'mountain', cracks: false, seed: 303 });
  const boomPlan = sonicBoomFx({
    origin: wardenChest(wardenAt(fireSec)),
    target: boomTargetAt,
    chargeStartSec: chargeSec,
    fireSec,
    ground: arenaFloorZ,
    tier: 'mountain',
    seed: 304,
  });
  return {
    breaks: planCityBreaks([...smashFx.breaks, ...boomPlan.breakEvents]),
    at: (tau) => {
      const w = wardenAt(tau);
      const chest = wardenChest(w);
      return {
        content: (
          <>
            <group position={w.p} rotation={[0, 0, rad(w.entityYaw)]}>
              <Warden {...w.props} />
            </group>
            <EnvFxLayer fx={smashFx} sec={tau} />
            <SonicBoomFx plan={boomPlan} sec={tau} chest={chest} />
          </>
        ),
        shocks: [...smashFx.shocks, ...sonicBoomShocksAt(boomPlan, chest)],
        tubes: [boomPlan.tube],
        impacts: [...smashFx.impacts, ...boomPlan.impacts],
        lights: sonicBoomLights(boomPlan, tau, chest),
      };
    },
  };
};

// ---------- 场景 4：超高速火箭跳（76 m/s）+ 爆发破风冲刺（64 m/s） ----------
const buildHighSpeed = (v: View): SceneBuild => {
  const t0 = v.key;
  const t1 = t0 + 0.9;
  const blast = explosionFx({
    at: [rocketStart[0], rocketStart[1], rocketStart[2] + 0.3],
    sec: t0,
    size: 4.4,
    ground: arenaFloorZ,
    tier: 'mountain',
    seed: 401,
  });
  // 刘心忠以 76 m/s 斜冲起飞（水平 -64 m/s 往西，竖直 +41 m/s 向上，带重力弧）
  const liuPos = (t: number): V3 => {
    const dt = Math.max(0, t - t0);
    return [rocketStart[0] - 64 * dt, rocketStart[1] + 8 * dt, Math.max(arenaFloorZ, rocketStart[2] + 41 * dt - 16 * dt * dt)];
  };
  const liuPose = (t: number): FigurePose => ({
    ...standPose(liuPos(t)),
    yaw: 90,
    pitch: t >= t0 ? -38 : 0,
    armR: t >= t0 ? 145 : 20,
    armL: t >= t0 ? -40 : 15,
    legR: t >= t0 ? -35 : 0,
    legL: t >= t0 ? 25 : 0,
    kneeR: t >= t0 ? 45 : 0,
    kneeL: t >= t0 ? 30 : 0,
  });
  const rocketFx = rocketJumpFxSpec({
    t0,
    t1,
    blastAt: [rocketStart[0], rocketStart[1], rocketStart[2] + 0.4],
    launchDir: [-0.84, 0.1, 0.53],
    posAt: (t) => {
      const p = liuPos(t);
      return [p[0], p[1], p[2] + 1.0];
    },
    radius: 6.4,
    intensity: 1.15,
    seed: 402,
  });
  // 李樱下方同步以 64 m/s 贴地破风疾冲
  const liPos = (t: number): V3 => {
    const dt = Math.max(0, t - (t0 + 0.04));
    return [dashStart[0] - 64 * dt, dashStart[1], dashStart[2] + 0.35 * Math.sin(dt * 12)];
  };
  const liPose = (t: number): FigurePose => ({
    ...standPose(liPos(t)),
    yaw: 90,
    pitch: -32,
    armR: -55,
    armL: 55,
    legR: -48,
    legL: 48,
    kneeR: 35,
    kneeL: 60,
  });
  const liDash: SpeedDashSpec = {
    t0: t0 + 0.04,
    t1,
    posAt: (t) => {
      const p = liPos(t);
      return [p[0], p[1], p[2] + 1.0];
    },
    style: 'wind',
    minSpeed: 18,
    fullSpeed: 55,
    cone: { radius: 1.65, length: 5.6, rings: 3, opacity: 1.05 },
    streaks: { count: 44, radiusRange: [1.0, 4.0], length: 1.25, width: 0.024 },
    ribbon: { lengthSec: 0.16, width: 0.46, opacity: 1.0 },
    seed: 403,
  };
  const boostList = [rocketFx.boost];
  const dashList = [rocketFx.dash, liDash];
  return {
    breaks: blast.breakEvent ? planCityBreaks([blast.breakEvent]) : null,
    at: (tau) => ({
      content: (
        <>
          <ExplosionFx plan={blast} sec={tau} seed={401} />
          <LiuXinzhong pose={liuPose(tau)} jointed />
          {tau >= t0 && <Afterimage {...HIGH_SPEED_AFTERIMAGE} tint="#ffd699" sec={tau} position={(x) => liuPos(x)} render={(x) => <LiuXinzhong pose={liuPose(x)} jointed />} />}
          <LiYing pose={liPose(tau)} />
          {tau >= t0 + 0.04 && <Afterimage {...HIGH_SPEED_AFTERIMAGE} tint="#bfefff" sec={tau} position={(x) => liPos(x)} render={(x) => <LiYing pose={liPose(x)} />} />}
          <WindConeFx specs={dashList} sec={tau} nearFade={NEAR_FADE} />
          <BoostShockRingFx specs={boostList} sec={tau} nearFade={NEAR_FADE} />
        </>
      ),
      shocks: [...blast.shocks, ...boostRingShocks(boostList)],
      impacts: blast.impacts,
      lights: [...explosionLights(blast, tau), ...boostRingLights(boostList, tau)],
    }),
  };
};

const builders: Record<ShowcaseKind, (v: View) => SceneBuild> = {
  mortarBig: buildMortarBig,
  wallBreach: buildWallBreach,
  wardenSonic: buildWardenSonic,
  highSpeed: buildHighSpeed,
};
const cache = new Map<string, SceneBuild>();
const getScene = (v: View) => {
  let s = cache.get(v.name);
  if (!s) cache.set(v.name, (s = builders[v.kind](v)));
  return s;
};

const picture: React.FC = () => {
  const sec = useCurrentSec();
  const { v, τ: tau } = timeline.at(sec);
  const scene = getScene(v);
  const frame = scene.at(tau);
  const cam = shakeCam(v.cam, tau, frame.impacts ?? [], checkAspect.width / checkAspect.height);
  const deltaFrames = Math.round((tau - v.key) * 60);
  const sign = deltaFrames >= 0 ? '+' : '−';
  return (
    <AbsoluteFill style={{ background: '#000' }}>
      <AncientCity4xCanvas
        cam={cam}
        width={checkAspect.width}
        height={checkAspect.height}
        segment="7-1"
        breaks={scene.breaks ? { plan: scene.breaks, sec: tau } : undefined}
        fxLights={frame.lights ?? []}
        particleNearFade={NEAR_FADE}
        debrisFaceShade
        debrisScreenCap={MOUNTAIN_DEBRIS_SCREEN_CAP}
      >
        {frame.content}
        <NightfallBloom />
        <ShockDistortion sec={tau} shocks={frame.shocks ?? []} tubes={frame.tubes ?? []} drawsScene={false} />
      </AncientCity4xCanvas>
      <CheckLabel title={`${v.name}　${v.keyLabel}${sign}${Math.abs(deltaFrames)}帧（${tau.toFixed(2)}s）`} note={v.note} />
    </AbsoluteFill>
  );
};

export default picture;
