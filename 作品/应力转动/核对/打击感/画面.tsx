// 打击感核对的画面：古城4x 画布（篇/古城寻卷/古城戏台/古城画面.tsx），按视图.ts 的例子摆人、放特效，左上角写例子名和「命中 ±几帧」。
// 每个例子给出：画面里的东西、冲击（交给 ShockDistortion）、震屏（shakeCam 摇机位）。fx: false 的视图同一镜头、同一动作，不挂任何特效（对照、量耗时）。
import React from 'react';
import * as THREE from 'three';
import { AbsoluteFill } from 'remotion';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, easeInOutCubic, easeOutCubic, lerp, rad, smoothstep } from '@engine/core/数学.ts';
import { checkAspect } from '@engine/段/核对段.ts';
import { CheckLabel } from '@engine/段/核对画面.tsx';
import { useCurrentSec } from '@engine/段/时间.tsx';
import { hipMatrix, standPose, type FigurePose } from '@库/角色/骨架.tsx';
import { LiYing } from '@库/角色/李樱.tsx';
import { Steve, steveHeldItemPosition, type StevePose } from '@库/角色/史蒂夫.tsx';
import { Warden, type WardenFrame } from '@库/生物/监守者.tsx';
import { ShockDistortion } from '@库/特效/冲击扭曲.tsx';
import { shockPresets, type Shock, type ShockTube } from '@库/特效/冲击扭曲状态.ts';
import { HitSparks } from '@库/特效/命中火花.tsx';
import { sparkPresets, type HitSpark } from '@库/特效/命中火花状态.ts';
import { Afterimage } from '@库/特效/残影.tsx';
import { ExplosionFx } from '@库/特效/爆炸.tsx';
import { explosionFx } from '@库/特效/爆炸计划.ts';
import { SonicBoomFx, wardenChest } from '@库/特效/监守者音爆过程.tsx';
import { sonicBoomFx, sonicBoomShocksAt, wardenYawToward } from '@库/特效/监守者音爆过程计划.ts';
import { hitStop, shakeCam, shakePresets, type HitStop, type Impact } from '@库/特效/震屏.ts';
import { AncientCity4xCanvas } from '../../篇/古城寻卷/古城戏台/古城画面.tsx';
import { blastCenter, boomChargeSec, boomFireSec, dashFrom, dashSec, dashTo, fightCenter, kickCenter, timeline, victimFeet, wardenFeet, views, type ExampleKind } from './视图.ts';

type Example = { content: React.ReactNode; shocks?: readonly Shock[]; tubes?: readonly ShockTube[]; impacts?: readonly Impact[] };

const add = (p: readonly number[], d: readonly number[]): V3 => [p[0]! + d[0]!, p[1]! + d[1]!, p[2]! + d[2]!];
// 骨架.tsx 的腿：髋矩阵 → 髋关节（±2, 0, 12 像素）→ 抬腿（YXZ）→ 往下 12 像素是脚底（没有膝）
const footPosition = (pose: FigurePose, height: number): V3 => {
  const m = hipMatrix(pose, height)
    .multiply(new THREE.Matrix4().makeTranslation(2, 0, 12))
    .multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rad(pose.legR), rad(pose.legRRoll ?? 0), 0, 'YXZ')));
  const p = new THREE.Vector3(0, 0, -12).applyMatrix4(m);
  return [p.x, p.y, p.z];
};
// 挨打往后仰：命中一下仰到底，0.12 秒的时间常数回来
const recoil = (dt: number) => (dt < 0 ? 0 : (1 - Math.exp(-dt / 0.02)) * Math.exp(-dt / 0.12));

// ---------- 轻击：史蒂夫一拳打在李樱胸口 ----------
const lightKey = views.find((v) => v.kind === 'lightHit')!.key;
const punchFrom = add(fightCenter, [-0.4, 0, 0]);
const punchPose = (t: number): StevePose => {
  const k = smoothstep(lightKey - 0.08, lightKey, t) * (1 - smoothstep(lightKey + 0.12, lightKey + 0.37, t));
  return { ...standPose(punchFrom), yaw: -90, armR: lerp(25, 92, k), armRRoll: lerp(0, -8, k), twist: lerp(-12, 22, k), armL: lerp(10, -15, k), legR: -14, legL: 16 };
};
// 拳面：手里物品的中心在拳头上方 5 像素（item/generated 的第三人称显示变换），物品原点挪 (0, −2, 0) 像素正好落在手臂方块末端那一面的中心
const fist = steveHeldItemPosition(punchPose(lightKey), 'R', { translation: [0, -2, 0] });
// 李樱面朝 −X，胸前离中线 0.12 格：拳面正好挨着胸口
const punchTarget: V3 = [fist[0] + 0.14, fightCenter[1], fightCenter[2]];
const lightHit = (tau: number): Example => {
  const dt = tau - lightKey;
  const r = recoil(dt);
  const li: FigurePose = { ...standPose(add(punchTarget, [0.25 * easeOutCubic(clamp01(dt / 0.15)), 0, 0])), yaw: 90, pitch: 9 * r, headPitch: 14 * r, armR: 8, armL: 8 };
  return {
    content: (
      <>
        <Steve pose={punchPose(tau)} />
        <LiYing pose={li} />
        <HitSparks sparks={lightSparks} sec={tau} />
      </>
    ),
    shocks: [{ ...shockPresets.light, at: fist, sec: lightKey }],
    impacts: [{ ...shakePresets.light, sec: lightKey, dir: [1, 0, 0] }],
  };
};
const lightSparks: HitSpark[] = [{ ...sparkPresets.strike, at: fist, sec: lightKey, size: 0.6, dir: [1, 0, 0.25], seed: 11 }];

// ---------- 重击：李樱一脚踢在史蒂夫身上，打击停顿 3 帧 ----------
const heavyKey = views.find((v) => v.kind === 'heavyHit')!.key;
const heavyStops: HitStop[] = [{ sec: heavyKey, holdSec: 3 / 60 }];
const kickFrom = add(kickCenter, [-0.1, 0, 0]);
const kickPose = (a: number): FigurePose => {
  const k = smoothstep(heavyKey - 0.13, heavyKey, a) * (1 - smoothstep(heavyKey + 0.1, heavyKey + 0.45, a));
  return { ...standPose(kickFrom), yaw: -90, legR: lerp(0, 100, k), legL: lerp(0, -8, k), pitch: lerp(0, 16, k), armR: lerp(5, -35, k), armRRoll: lerp(0, -30, k), armL: lerp(5, 45, k), armLRoll: lerp(0, -25, k), twist: lerp(0, -18, k), headPitch: lerp(0, -10, k) };
};
const foot = footPosition(kickPose(heavyKey), 1.875);
// 史蒂夫面朝 −X，身子前面离中线 0.12 格：前胸正好挨着脚
const kickTarget = add(foot, [0.12, 0, 0]);
const heavySparks: HitSpark[] = [{ ...sparkPresets.heavy, at: foot, sec: heavyKey, dir: [1, 0, 0.3], seed: 23 }];
const heavyHit = (tau: number): Example => {
  const a = hitStop(tau, heavyStops);
  const da = a - heavyKey;
  const r = recoil(da);
  const steve: StevePose = { ...standPose([kickTarget[0] + 1.1 * easeOutCubic(clamp01(da / 0.3)), kickTarget[1], kickCenter[2]]), yaw: 90, pitch: 22 * r, headPitch: 18 * r, armR: 25 * r, armL: 25 * r };
  return {
    content: (
      <>
        <LiYing pose={kickPose(a)} />
        <Steve pose={steve} hurt={da >= 0 && da < 0.5 ? 1 : 0} />
        <HitSparks sparks={heavySparks} sec={tau} />
      </>
    ),
    shocks: [{ ...shockPresets.heavy, at: foot, sec: heavyKey }],
    impacts: [{ ...shakePresets.heavy, sec: heavyKey, dir: [1, 0, 0] }],
  };
};

// ---------- 爆炸 ----------
const blastKey = views.find((v) => v.kind === 'explosion')!.key;
const blastPlan = explosionFx({ at: blastCenter, sec: blastKey, size: 4, ground: fightCenter[2], seed: 3 });
const explosion = (tau: number, fx: boolean): Example => ({ content: fx && <ExplosionFx plan={blastPlan} sec={tau} seed={3} />, shocks: blastPlan.shocks, impacts: blastPlan.impacts });

// ---------- 音爆：监守者蓄 1.7 秒、出手，30 格外打中史蒂夫 ----------
const wardenYaw = wardenYawToward(wardenFeet, victimFeet);
const wardenAt = (tau: number): WardenFrame => {
  const boom = tau - boomChargeSec;
  return { p: wardenFeet, entityYaw: wardenYaw, props: { sec: tau, 音爆: boom >= 0 && boom < 3 ? boom : undefined } };
};
const boomPlan = sonicBoomFx({ origin: wardenChest(wardenAt(boomFireSec)), target: add(victimFeet, [0, 0, 1.3]), chargeStartSec: boomChargeSec, fireSec: boomFireSec, seed: 5 });
const sonicBoom = (tau: number, fx: boolean): Example => {
  const warden = wardenAt(tau);
  const chest = wardenChest(warden);
  const dt = tau - boomPlan.hitSec;
  const r = recoil(dt);
  const steve: StevePose = { ...standPose(add(victimFeet, [-1.6 * easeOutCubic(clamp01(dt / 0.35)), 0, 0])), yaw: -90, pitch: 25 * r, headPitch: 20 * r, armR: 30 * r, armL: 30 * r };
  return {
    content: (
      <>
        <group position={warden.p} rotation={[0, 0, rad(warden.entityYaw)]}>
          <Warden {...warden.props} />
        </group>
        <Steve pose={steve} hurt={dt >= 0 && dt < 0.5 ? 1 : 0} />
        {fx && <SonicBoomFx plan={boomPlan} sec={tau} chest={chest} />}
      </>
    ),
    shocks: sonicBoomShocksAt(boomPlan, chest),
    tubes: [boomPlan.tube],
    impacts: boomPlan.impacts,
  };
};

// ---------- 残影：李樱 0.3 秒冲 8 格 ----------
const dashK = (t: number) => easeInOutCubic((t - dashSec[0]) / (dashSec[1] - dashSec[0]));
const dashPos = (t: number): V3 => [lerp(dashFrom[0], dashTo[0], dashK(t)), dashFrom[1], dashFrom[2]];
const dashPose = (t: number): FigurePose => {
  // 冲的时候前倾、两臂往后甩、大步；前后 0.08 秒过渡
  const k = smoothstep(dashSec[0] - 0.08, dashSec[0], t) * (1 - smoothstep(dashSec[1], dashSec[1] + 0.12, t));
  return { ...standPose(dashPos(t)), yaw: 90, pitch: -28 * k, headPitch: 18 * k, armR: -55 * k, armL: -55 * k, armRRoll: -12 * k, armLRoll: -12 * k, legR: 35 * k, legL: -30 * k };
};
const afterimage = (tau: number, fx: boolean): Example => ({
  content: (
    <>
      <LiYing pose={dashPose(tau)} />
      {fx && <Afterimage sec={tau} render={(t) => <LiYing pose={dashPose(t)} />} position={dashPos} />}
    </>
  ),
});

// fx: false 的对照只排了音爆、爆炸、残影：同样的人和动作，不挂特效组件、不扭不震（轻击、重击是音爆里那几样的子集，不另排）
const examples: Record<ExampleKind, (tau: number, fx: boolean) => Example> = { lightHit, heavyHit, explosion, sonicBoom, afterimage };

const signedFrames = (sec: number) => {
  const n = Math.round(sec * 60);
  return `${n >= 0 ? '+' : ''}${n} 帧`;
};

const picture: React.FC = () => {
  const { v, τ: tau } = timeline.at(useCurrentSec());
  const fx = v.fx ?? true;
  const ex = examples[v.kind](tau, fx);
  const cam = fx ? shakeCam(v.cam, tau, ex.impacts ?? [], checkAspect.width / checkAspect.height) : v.cam;
  // 音爆再写一个「打中 ±几帧」（打中时刻按距离算出来，不在整帧上）
  const title = `${v.name}　${v.keyLabel ?? '命中'} ${signedFrames(tau - v.key)}${v.kind === 'sonicBoom' ? `　打中 ${signedFrames(tau - boomPlan.hitSec)}` : ''}`;
  return (
    <AbsoluteFill>
      <AncientCity4xCanvas cam={cam} width={checkAspect.width} height={checkAspect.height} segment="7-1">
        {ex.content}
        {fx && <ShockDistortion sec={tau} shocks={ex.shocks} tubes={ex.tubes} />}
      </AncientCity4xCanvas>
      <CheckLabel title={title} note={v.note} />
    </AbsoluteFill>
  );
};

export default picture;
