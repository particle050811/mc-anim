// 核对-爆炸环境 的画面：古城4x 画布（篇/古城寻卷/古城戏台/古城画面.tsx）里按视图.ts 的例子放爆炸、音爆、环境交互，左上角写例子名和「关键时刻 ±几帧」。
// 每个例子自己一份崩碎计划（方块崩碎计划.ts，按这个视图的钟 τ），所以「同一机位、同一爆炸」的两镜炸的是同一片地；动态光（动态光.tsx）交给画布的 fxLights，
// 黑暗那一镜按 darknessLighting 最暗那一下调灯（库/特效/黑暗效果.tsx）。扭曲、泛光照正片的挂法（ShockDistortion 在 NightfallBloom 之后）。
// 监守者开 sceneLight（受场景灯）：默认的原版实体光照不吃灯，蓄力的光照不到它身上。
import React from 'react';
import { AbsoluteFill } from 'remotion';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, easeOutCubic, rad } from '@engine/core/数学.ts';
import { checkAspect } from '@engine/段/核对段.ts';
import { CheckLabel } from '@engine/段/核对画面.tsx';
import { useCurrentSec } from '@engine/段/时间.tsx';
import { LiYing } from '@库/角色/李樱.tsx';
import { Steve, type StevePose } from '@库/角色/史蒂夫.tsx';
import { standPose, type FigurePose } from '@库/角色/骨架姿势.ts';
import { runCadence, runPoseAt } from '@库/角色/跑步.ts';
import { Warden, type WardenFrame } from '@库/生物/监守者.tsx';
import { exposedSurface, planBreaks, type BreakEvent, type BreakPlan, type BreakWorld } from '@库/特效/方块崩碎计划.ts';
import { ShockDistortion } from '@库/特效/冲击扭曲.tsx';
import type { Shock, ShockTube } from '@库/特效/冲击扭曲状态.ts';
import type { FxLight } from '@库/特效/动态光.tsx';
import { EnvFxLayer, footstepsFx, groundSmash, heavyLanding, wallImpact, type EnvFx, type Footstep } from '@库/特效/环境交互.tsx';
import { ExplosionFx } from '@库/特效/爆炸.tsx';
import { explosionFx, explosionLights } from '@库/特效/爆炸计划.ts';
import { DarknessEffect, darknessLighting } from '@库/特效/黑暗效果.tsx';
import { SonicBoomFx, wardenChest } from '@库/特效/监守者音爆过程.tsx';
import { sonicBoomFx, sonicBoomLights, sonicBoomShocksAt, wardenYawToward } from '@库/特效/监守者音爆过程计划.ts';
import { NightfallBloom } from '@库/特效/夜幕刀光.tsx';
import { shakeCam, type Impact } from '@库/特效/震屏.ts';
import { AncientCity4xCanvas } from '../../篇/古城寻卷/古城戏台/古城画面.tsx';
import { actionAreaBlocks, actionAreaOrigin } from '../../地点/古城4x/动作区方块.ts';
import { FOG_4X } from '../../地点/古城4x/古城4x.tsx';
import { blastAt, boomCharge, boomTarget, crackHitAt, floorZ, landAt, runFrom, runSpeed, runTo, smashAt, timeline, wallHitAt, wallHitVel, wardenFeet, type View } from './视图.ts';

type Frame = { content: React.ReactNode; shocks?: readonly Shock[]; tubes?: readonly ShockTube[]; impacts?: readonly Impact[]; lights?: readonly FxLight[] };
type Example = { breaks: BreakPlan | null; at: (tau: number) => Frame };

let world: BreakWorld | null = null;
const breakWorld = (): BreakWorld => (world ??= { grid: actionAreaBlocks(), origin: actionAreaOrigin });
const planOf = (events: readonly BreakEvent[]) => (events.length ? planBreaks(breakWorld(), events) : null);
const add = (p: readonly number[], d: readonly number[], k = 1): V3 => [p[0]! + d[0]! * k, p[1]! + d[1]! * k, p[2]! + d[2]! * k];
const recoil = (dt: number) => (dt < 0 ? 0 : (1 - Math.exp(-dt / 0.02)) * Math.exp(-dt / 0.12));
const envFrame = (fx: EnvFx, tau: number, content: React.ReactNode): Frame => ({ content: (<>{content}<EnvFxLayer fx={fx} sec={tau} /></>), shocks: fx.shocks, impacts: fx.impacts });

// ---------- 爆炸：迫击炮落地炸开 ----------
const explosionExample = (v: View): Example => {
  const plan = explosionFx({ at: blastAt, sec: v.key, size: 4, ground: floorZ, seed: 3 });
  return {
    breaks: planOf(plan.breakEvent ? [plan.breakEvent] : []),
    at: (tau) => ({ content: <ExplosionFx plan={plan} sec={tau} seed={3} />, shocks: plan.shocks, impacts: plan.impacts, lights: explosionLights(plan, tau) }),
  };
};

// ---------- 音爆：监守者蓄 1.7 秒、出手，30 格外打中史蒂夫，沿地面轰出一条沟 ----------
const sonicBoomExample = (): Example => {
  const yaw = wardenYawToward(wardenFeet, boomTarget);
  const wardenAt = (tau: number): WardenFrame => {
    const boom = tau - boomCharge;
    return { p: wardenFeet, entityYaw: yaw, props: { sec: tau, 音爆: boom >= 0 && boom < 3 ? boom : undefined, sceneLight: true } };
  };
  const plan = sonicBoomFx({ origin: wardenChest(wardenAt(boomCharge + 1.7)), target: boomTarget, chargeStartSec: boomCharge, ground: floorZ, seed: 5 });
  const victimFeet: V3 = [boomTarget[0], boomTarget[1], floorZ];
  return {
    breaks: planOf(plan.breakEvents),
    at: (tau) => {
      const w = wardenAt(tau);
      const chest = wardenChest(w);
      const dt = tau - plan.hitSec;
      const r = recoil(dt);
      const steve: StevePose = { ...standPose(add(victimFeet, [-2.2 * easeOutCubic(clamp01(dt / 0.35)), 0, 0])), yaw: -90, pitch: 25 * r, headPitch: 20 * r, armR: 30 * r, armL: 30 * r };
      return {
        content: (
          <>
            <group position={w.p} rotation={[0, 0, rad(w.entityYaw)]}>
              <Warden {...w.props} />
            </group>
            <Steve pose={steve} hurt={dt >= 0 && dt < 0.5 ? 1 : 0} />
            <SonicBoomFx plan={plan} sec={tau} chest={chest} />
          </>
        ),
        shocks: sonicBoomShocksAt(plan, chest),
        tubes: [plan.tube],
        impacts: plan.impacts,
        lights: sonicBoomLights(plan, tau, chest),
      };
    },
  };
};

// ---------- 重落地：李樱从 8 格高落下 ----------
const landingExample = (v: View): Example => {
  const fx = heavyLanding({ sec: v.key, at: [landAt[0], landAt[1], floorZ], strength: 1.6, seed: 7, clip: exposedSurface(breakWorld(), [0, 0, 1]) });
  return {
    breaks: planOf(fx.breaks),
    at: (tau) => {
      const fall = v.key - tau;
      const z = floorZ + (fall > 0 ? 0.5 * 32 * fall * fall : 0);
      const crouch = fall > 0 ? 0 : Math.exp(-(-fall) / 0.25) * (1 - Math.exp(-(-fall) / 0.02));
      const pose: FigurePose = { ...standPose([landAt[0], landAt[1], z]), yaw: -30, squash: 1 - 0.28 * crouch, pitch: -18 * crouch, armR: fall > 0 ? 150 : 40 + 60 * crouch, armL: fall > 0 ? 150 : 40 + 60 * crouch, legR: fall > 0 ? -12 : 0, legL: fall > 0 ? 18 : 0 };
      return envFrame(fx, tau, <LiYing pose={pose} />);
    },
  };
};

// ---------- 疾跑踩地：李樱 25 米/秒往西跑，强者每步一个浅坑 ----------
const footstepsExample = (v: View): Example => {
  const cadence = runCadence(runSpeed);
  const dir: V3 = [-1, 0, 0];
  const len = Math.hypot(runTo[0] - runFrom[0], runTo[1] - runFrom[1]);
  const xAt = (tau: number) => runFrom[0] - Math.min(len, Math.max(0, tau - v.key) * runSpeed);
  // 两腿交叉（相位每半个周期）落一步，左右脚各偏 0.15 格
  const steps: Footstep[] = [];
  for (let n = 1; ; n++) {
    const t = v.key + n / (2 * cadence);
    if (xAt(t) <= runTo[0] + 0.5 || t > v.length) break;
    steps.push({ sec: t, at: [xAt(t) + 0.4, runFrom[1] + (n % 2 ? 0.15 : -0.15), floorZ], dir });
  }
  const fx = footstepsFx({ steps, strong: true, seed: 11, clip: exposedSurface(breakWorld(), [0, 0, 1]) });
  return {
    breaks: planOf(fx.breaks),
    at: (tau) => {
      const cycles = Math.max(0, tau - v.key) * cadence;
      const pose = tau < v.key ? { ...standPose([runFrom[0], runFrom[1], floorZ]), yaw: 90 } : runPoseAt([xAt(tau), runFrom[1], floorZ], 90, cycles, runSpeed);
      return envFrame(fx, tau, <LiYing pose={pose} />);
    },
  };
};

// ---------- 撞墙：人 22 格/秒撞穿大道中墙 ----------
const wallImpactExample = (v: View): Example => {
  const vel: V3 = [wallHitVel[0], wallHitVel[1], wallHitVel[2]];
  const speed = Math.hypot(...vel);
  const dir: V3 = [vel[0] / speed, vel[1] / speed, vel[2] / speed];
  const fx = wallImpact({ sec: v.key, at: wallHitAt, normal: [0, -1, 0], velocity: vel, width: 1.0, height: 1.9, exit: { depth: 1, clip: exposedSurface(breakWorld(), [0, 1, 0]) }, seed: 13, clip: exposedSurface(breakWorld(), [0, -1, 0]) });
  return {
    breaks: planOf(fx.breaks),
    at: (tau) => {
      // 撞穿以后慢下来一点（墙吃掉一些速度）
      const dt = tau - v.key;
      const travel = dt < 0 ? speed * dt : speed * 0.7 * dt;
      const center = add(wallHitAt, dir, travel);
      const pose: StevePose = { ...standPose([center[0], center[1], center[2] - 0.9]), yaw: 0, pitch: -70, headPitch: 40, armR: 160, armL: 150, legR: -10, legL: 12 };
      return envFrame(fx, tau, <Steve pose={pose} hurt={dt >= 0 && dt < 0.5 ? 1 : 0} />);
    },
  };
};

// ---------- 砸地：监守者一拳砸地 ----------
const groundSmashExample = (v: View): Example => {
  const at: V3 = [smashAt[0], smashAt[1], floorZ];
  const fx = groundSmash({ sec: v.key, at, radius: 4.5, strength: 1.2, seed: 17, clip: exposedSurface(breakWorld(), [0, 0, 1]) });
  // 站在砸点东北（离机位远的一边），不挡砸点
  const feet: V3 = [at[0] + 1.1, at[1] + 1.1, floorZ];
  const yaw = wardenYawToward(feet, at);
  return {
    breaks: planOf(fx.breaks),
    at: (tau) => {
      const attack = tau - (v.key - 0.15);
      return envFrame(
        fx,
        tau,
        <group position={feet} rotation={[0, 0, rad(yaw)]}>
          <group rotation={[rad(18 * clamp01(1 - Math.abs(attack - 0.15) / 0.3)), 0, 0]}>
            <Warden sec={tau} 攻击={attack >= 0 && attack < 0.333 ? attack : undefined} sceneLight />
          </group>
        </group>,
      );
    },
  };
};

// ---------- 墙面裂纹：撞上墙没撞穿 ----------
const wallCracksExample = (v: View): Example => {
  const fx = wallImpact({ sec: v.key, at: crackHitAt, normal: [0, 1, 0], velocity: [0, -14, 0], width: 1.0, height: 1.9, penetrate: false, crater: false, seed: 19, clip: exposedSurface(breakWorld(), [0, 1, 0]) });
  return {
    breaks: planOf(fx.breaks),
    at: (tau) => {
      const dt = tau - v.key;
      // 撞上前 14 格/秒飞过来；撞上后弹回来两格多、往西让开一点（让开了才看得见墙上的裂纹）
      const off = dt < 0 ? -14 * dt : 2.2 * (1 - Math.exp(-dt / 0.2));
      const aside = dt < 0 ? 0 : -0.8 * (1 - Math.exp(-dt / 0.3));
      const center = add(add(crackHitAt, [0, 1, 0], 0.45 + off), [aside, 0, 0]);
      const pose: StevePose = { ...standPose([center[0], center[1], center[2] - 0.9]), yaw: 180, pitch: dt < 0 ? -25 : 10, headPitch: dt < 0 ? 10 : -25, armR: 60, armL: 60 };
      return envFrame(fx, tau, <Steve pose={pose} hurt={dt >= 0 && dt < 0.5 ? 1 : 0} />);
    },
  };
};

const cache = new Map<View, Example>();
const exampleFor = (v: View): Example => {
  let ex = cache.get(v);
  if (!ex) {
    ex =
      v.kind === 'explosion' ? explosionExample(v)
      : v.kind === 'sonicBoom' ? sonicBoomExample()
      : v.kind === 'landing' ? landingExample(v)
      : v.kind === 'footsteps' ? footstepsExample(v)
      : v.kind === 'wallImpact' ? wallImpactExample(v)
      : v.kind === 'groundSmash' ? groundSmashExample(v)
      : wallCracksExample(v);
    cache.set(v, ex);
  }
  return ex;
};

const frameLabel = (tau: number, v: View) => {
  const f = Math.round((tau - v.key) * 60);
  return `${v.keyLabel ?? '命中'} ${f >= 0 ? '+' : '−'}${Math.abs(f)} 帧`;
};

const picture: React.FC = () => {
  const sec = useCurrentSec();
  const { v, τ: tau } = timeline.at(sec);
  const ex = exampleFor(v);
  const f = ex.at(tau);
  const dark = v.dark ? darknessLighting(1.1) : null;
  const cam = shakeCam(v.cam, tau, f.impacts ?? [], checkAspect.width / checkAspect.height);
  return (
    <AbsoluteFill style={{ background: '#000' }}>
      <AncientCity4xCanvas cam={cam} width={checkAspect.width} height={checkAspect.height} segment="7-1" breaks={ex.breaks ? { plan: ex.breaks, sec: tau } : undefined} lightLevel={dark ? dark.light : 1} fxLights={f.lights ?? []}>
        {dark && <DarknessEffect sec={1.1} overlay={false} minFogDist={48} fogColor={FOG_4X.color} />}
        {f.content}
        <NightfallBloom />
        <ShockDistortion sec={tau} shocks={f.shocks ?? []} tubes={f.tubes ?? []} drawsScene={false} />
      </AncientCity4xCanvas>
      <CheckLabel title={`${v.name}　${frameLabel(tau, v)}`} note={v.note} />
    </AbsoluteFill>
  );
};

export default picture;
