// 打击反馈核对的画面：古城4x 画布（篇/古城寻卷/古城戏台/古城画面.tsx），按视图.ts 的例子摆人、放特效，左上角写例子名和「命中 ±几帧」。
// 每个例子给出：画面里的人和东西、这几下打中（HitBurstPlan：闪光、火星、碎块、烟、冲击、灯、反色帧、裂纹）、护盾挨打的计划、受击位移、滑行的火星和擦痕。
// 时钟：人按动作秒（打击停顿里不走，hitStop），特效按视图秒（停顿那几帧照走）。姿势用 借刀/动作/姿势库.ts 现成的招式。
import React from 'react';
import * as THREE from 'three';
import { AbsoluteFill } from 'remotion';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, easeOutCubic, lerp, rad } from '@engine/core/数学.ts';
import { checkAspect } from '@engine/段/核对段.ts';
import { CheckLabel } from '@engine/段/核对画面.tsx';
import { useCurrentSec } from '@engine/段/时间.tsx';
import { bladeInHand, handMatrix, type FigurePose } from '@库/角色/骨架.tsx';
import { bladeCenterY } from '@库/物品/拔刀剑.tsx';
import { Arrow } from '@库/物品/箭.tsx';
import { Warden, type WardenFrame } from '@库/生物/监守者.tsx';
import { wardenBodyHit } from '@库/生物/监守者.tsx';
import { CreeperHead } from '@库/特效/苦力怕迫击炮.tsx';
import { ShockDistortion } from '@库/特效/冲击扭曲.tsx';
import { FxLightPool, type FxLight } from '@库/特效/动态光.tsx';
import { HitBursts } from '@库/特效/打中.tsx';
import { hitBurstImpacts, hitBurstLights, hitBurstShocks, invertFrameAt, planHitBurst, type HitBurstPlan } from '@库/特效/打中计划.ts';
import { InvertFlash } from '@库/特效/反色帧.tsx';
import { ScreenCracks } from '@库/特效/屏幕裂纹叠层.tsx';
import { GlowQuads } from '@库/特效/光片.tsx';
import { sparksGlows } from '@库/特效/火星.ts';
import { VanillaParticles } from '@库/特效/原版粒子.tsx';
import { ScrapeMarks } from '@库/特效/擦痕.tsx';
import { flinchAt, hurtTint, knockbackPath, knockQuaternion, scrapeMarksAt, slideFx, type KnockbackPath } from '@库/特效/受击位移.ts';
import { deflectedArrowAt, clashPushAt, impaleArrowDir, planCleave, planClash, planImpale, planParry } from '@库/特效/交锋.ts';
import { MagicShield, ShieldDamageFx, shieldFlash } from '@库/特效/护盾术.tsx';
import { planShieldDamage, shieldDamageLights, shieldShatteredAt, type ShieldDamagePlan } from '@库/特效/护盾裂纹.ts';
import { NightfallBloom, liYingTrailPts } from '@库/特效/夜幕刀光.tsx';
import { wardenYawToward } from '@库/特效/监守者音爆过程计划.ts';
import { hitStop, shakeCam, type Impact } from '@库/特效/震屏.ts';
import { vAdd, vNorm, vScale, vSub } from '@库/特效/向量.ts';
import { AncientCity4xCanvas, LiYingWithBlade } from '../../篇/古城寻卷/古城戏台/古城画面.tsx';
import { HuangPan, HurtContext, LiuXinzhong } from '../../角色/追兵.tsx';
import { full, placePose, poses, parryFlick, roundhouseKick, slashDown, slashHorizontal, slashRising, type BladeAim, type MoveKeys, type Pose } from '../../篇/古城寻卷/借刀/动作/姿势库.ts';
import { poseTrack } from '../../篇/古城寻卷/借刀/动作/关键帧.ts';
import { floorZ, stageA, stageB, timeline, views, westWallX, type ExampleKind } from './视图.ts';

type Example = { content: React.ReactNode; bursts: HitBurstPlan[]; lights?: FxLight[]; shield?: ShieldDamagePlan; extraImpacts?: Impact[] };

const at = (p: readonly number[], d: readonly number[]): V3 => [p[0]! + d[0]!, p[1]! + d[1]!, p[2]! + d[2]!];
const COM = 0.95; // 站直时质心离脚底多高（李樱、黄叛 1.875 格高）
const WEST = 90; // 面朝西的 yaw（骨架面朝 +Y，正 = 往左转）
const EAST = -90;

// 招式：姿势库的关键帧串，给 t0 让接触落在 key
const moveAt = (make: (t0: number) => MoveKeys, key: number) => {
  const m = make(key - make(0).contact);
  return { m, track: poseTrack(m.keys, full(poses.guard)) };
};
// 刀上一点（0 = 刀根、1 = 刀尖）的场景坐标，同 借刀/画面.tsx 的刀光取法
const bladePoint = (pose: FigurePose, aim: BladeAim, k: number): V3 => {
  const m = handMatrix(pose, 1.875, 'R').multiply(new THREE.Matrix4().makeRotationFromQuaternion(bladeInHand(pose, aim.angle, aim.side)));
  const z = lerp(liYingTrailPts.root, liYingTrailPts.tip, k);
  const q = new THREE.Vector3(0, bladeCenterY(z), z).applyMatrix4(m);
  return [q.x, q.y, q.z];
};
const Li: React.FC<{ pose: FigurePose; aim: BladeAim }> = ({ pose, aim }) => <LiYingWithBlade pose={pose} bladeOn={aim.drawn} blade={aim.angle} bladeSide={aim.side} />;
const Hp: React.FC<{ pose: FigurePose; hurt?: boolean }> = ({ pose, hurt }) =>
  hurt ? (
    <HurtContext.Provider value>
      <HuangPan pose={pose} />
    </HurtContext.Provider>
  ) : (
    <HuangPan pose={pose} />
  );
// 挨打的人站着：叠受击那一帧往后一缩
const flinched = (base: Pose, loc: V3, yaw: number, hitSec: number, sec: number, dir: V3, k = 1): FigurePose => {
  const f = flinchAt(hitSec, sec, dir, k);
  const p = placePose(base, at(loc, f.offset), yaw);
  return { ...p, pitch: p.pitch + f.pitchDeg, squash: (p.squash ?? 1) * f.squash, headPitch: p.headPitch + f.pitchDeg * 0.6 };
};
// 被打飞的人：绕质心转、挪到质心；空中乱翻、落地以后舒展
const Knocked: React.FC<{ path: KnockbackPath; sec: number; yaw: number; hitSec: number }> = ({ path, sec, yaw, hitSec }) => {
  const st = path.at(sec);
  const q = knockQuaternion(st);
  const pose = st.phase === 'before' ? poses.tense : sec - hitSec < 0.1 ? poses.recoil : st.phase === 'air' ? poses.flail : poses.airSpread;
  return (
    <group position={st.pos} quaternion={new THREE.Quaternion(q[0], q[1], q[2], q[3])}>
      <group position={[0, 0, -COM]}>
        <Hp pose={placePose(pose, [0, 0, 0], yaw)} hurt={hurtTint(hitSec, sec)} />
      </group>
    </group>
  );
};
// 滑行：火星、扬尘、擦痕
const SlideLayer: React.FC<{ path: KnockbackPath; sec: number; seed: number }> = ({ path, sec, seed }) => {
  const fx = React.useMemo(() => slideFx(path, seed), [path, seed]);
  const dust = fx.dust.filter((d) => d.刻 / 20 <= sec && sec < d.刻 / 20 + 2);
  return (
    <>
      <GlowQuads items={sparksGlows(fx.sparks, sec)} />
      {dust.length > 0 && <VanillaParticles spawns={dust} sec={sec} size={1} />}
      <ScrapeMarks marks={scrapeMarksAt(fx, sec)} />
    </>
  );
};

// 每个例子只算一次的计划（按 key、位置定死）
const keyOf = (kind: ExampleKind) => views.find((v) => v.kind === kind)!.key;
const stopOf = (plan: HitBurstPlan) => [{ sec: plan.sec, holdSec: plan.hitStopSec }];

// ---------- 刀砍人：轻、中 ----------
const bladeHit = (kind: 'bladeLight' | 'bladeMedium', strength: number) => {
  const key = keyOf(kind);
  const li = moveAt(slashHorizontal, key);
  const hpLoc = at(stageB, [-1.15, 0, 0]);
  const contact = at(hpLoc, [0.2, 0, 1.25]);
  const burst = planHitBurst({ kind: 'blade', at: contact, sec: key, strength, dir: [-1, -0.35, -0.1], normal: [1, -0.6, 0.25], ground: floorZ, seed: kind === 'bladeLight' ? 11 : 12 });
  return (tau: number): Example => {
    const a = hitStop(tau, stopOf(burst));
    const back = kind === 'bladeMedium' ? 0.45 * easeOutCubic(clamp01((a - key) / 0.25)) : 0;
    return {
      content: (
        <>
          <Li pose={placePose(li.track(a), stageB, WEST)} aim={li.m.blade!(a)} />
          <Hp pose={flinched(poses.tense, at(hpLoc, [-back, 0, 0]), EAST, key, a, [-1, 0, 0], strength > 1 ? 1.4 : 1)} hurt={hurtTint(key, a)} />
        </>
      ),
      bursts: [burst],
    };
  };
};

// ---------- 回旋踢飞：落地弹起、贴地滑行 ----------
const kickFly = (() => {
  const key = keyOf('kickFly');
  const li = moveAt(roundhouseKick, key);
  const liLoc = at(stageA, [-1.05, 0, 0]);
  const contact = at(stageA, [-0.22, 0, 1.2]);
  const burst = planHitBurst({ kind: 'strike', at: contact, sec: key, strength: 2, dir: [1, 0, 0.15], normal: [-0.4, -0.7, 0.6], ground: floorZ, seed: 21 });
  const path = knockbackPath({ sec: key, start: at(stageA, [0, 0, COM]), dir: [1, 0, 0], speed: 19, liftDeg: 12, spinRate: 1.1, ground: floorZ });
  return (tau: number): Example => {
    const a = hitStop(tau, stopOf(burst));
    return {
      content: (
        <>
          <Li pose={placePose(li.track(a), liLoc, EAST)} aim={{ drawn: false, angle: 0, side: 0 }} />
          <Knocked path={path} sec={a} yaw={WEST} hitSec={key} />
          <SlideLayer path={path} sec={a} seed={21} />
        </>
      ),
      bursts: [burst],
    };
  };
})();

// ---------- 终结一击撞穿西墙；撞不穿的墙贴墙滑下 ----------
const wallHits = (kind: 'finisherWall' | 'wallSlide') => {
  const key = keyOf(kind);
  const fin = kind === 'finisherWall';
  const victim = fin ? stageA : at(stageA, [-3.3, 0, 0]);
  const li = moveAt(slashHorizontal, key);
  const liLoc = at(victim, [1.1, 0, 0]);
  const contact = at(victim, [0.22, 0, 1.25]);
  const burst = planHitBurst({ kind: fin ? 'blade' : 'strike', at: contact, sec: key, strength: fin ? 3 : 1.6, dir: [-1, -0.3, 0], normal: [1, -0.6, 0.3], ground: floorZ, seed: fin ? 31 : 32 });
  const wall = { point: [westWallX, victim[1], floorZ] as V3, normal: [1, 0, 0] as V3, thickness: 2.5, breakable: fin };
  const path = knockbackPath({ sec: key, start: at(victim, [0, 0, COM]), dir: [-1, 0, 0], strength: fin ? 3 : 1.1, liftDeg: fin ? 6 : 24, spinRate: fin ? 1.4 : 0.6, ground: floorZ, walls: [wall] });
  // 撞墙那一下：接触点上一团尘、闪光（碎墙归爆炸环境那一路，这里只标出事件）
  // 受击位移按动作秒算，特效按视图秒画：撞墙那一刻要加上打击停顿
  const hits = path.events.filter((e) => e.kind === 'wallHit');
  const wallBursts = hits.map((e, i) => planHitBurst({ kind: 'impact', at: e.at, sec: e.sec + burst.hitStopSec, strength: fin ? 2.2 : 1.3, dir: [-1, 0, 0], normal: [1, 0, 0.2], ground: floorZ, seed: 40 + i }));
  return (tau: number): Example => {
    const a = hitStop(tau, stopOf(burst));
    return {
      content: (
        <>
          <Li pose={placePose(li.track(a), liLoc, WEST)} aim={li.m.blade!(a)} />
          <Knocked path={path} sec={a} yaw={EAST} hitSec={key} />
          <SlideLayer path={path} sec={a} seed={31} />
        </>
      ),
      bursts: [burst, ...wallBursts],
    };
  };
};

// ---------- 刀磕箭 ----------
const parry = (() => {
  const key = keyOf('parry');
  const li = moveAt((t0) => parryFlick(t0, 30), key);
  const pose = placePose(li.track(key), stageB, WEST);
  const contact = bladePoint(pose, li.m.blade!(key), 0.62);
  const arrowVel: V3 = [80, 0, -1.5];
  const plan = planParry({ sec: key, contact, bladeRoot: bladePoint(pose, li.m.blade!(key), 0), bladeTip: bladePoint(pose, li.m.blade!(key), 1), arrowVel, strength: 1.2, ground: floorZ, seed: 51 });
  const dirIn = vNorm(arrowVel);
  return (tau: number): Example => {
    const a = hitStop(tau, stopOf(plan.burst));
    const flying = deflectedArrowAt(plan.arrow, a);
    const before = tau < key ? at(contact, vAdd(vScale(dirIn, -0.225), vScale(arrowVel, tau - key))) : null;
    return {
      content: (
        <>
          <Li pose={placePose(li.track(a), stageB, WEST)} aim={li.m.blade!(a)} />
          {before && <Arrow p={before} dir={dirIn} />}
          {flying && <Arrow p={flying.p} dir={flying.dir} spin={flying.spin} />}
        </>
      ),
      bursts: [plan.burst],
    };
  };
})();

// ---------- 刀对爪 ----------
const clash = (() => {
  const key = keyOf('clash');
  const li = moveAt(slashHorizontal, key);
  const contact = bladePoint(placePose(li.track(key), stageB, WEST), li.m.blade!(key), 0.78);
  const wardenFeet: V3 = [contact[0] - 1.7, contact[1], floorZ];
  const yaw = wardenYawToward(wardenFeet, stageB);
  const plan = planClash({ sec: key, contact, push: [1, 0, 0], strength: 2, pushA: 0.8, pushB: 0.25, ground: floorZ, seed: 61 });
  return (tau: number): Example => {
    const a = hitStop(tau, stopOf(plan.burst));
    const pa = clashPushAt(plan, a, 'A');
    const pb = clashPushAt(plan, a, 'B');
    const attack = a - (key - 0.12);
    return {
      content: (
        <>
          <Li pose={placePose(li.track(a), at(stageB, pa), WEST)} aim={li.m.blade!(a)} />
          <group position={at(wardenFeet, pb)} rotation={[0, 0, rad(yaw)]}>
            <Warden sec={a} 攻击={attack >= 0 && attack < 0.34 ? attack : undefined} />
          </group>
        </>
      ),
      bursts: [plan.burst],
    };
  };
})();

// ---------- 护盾：刀砍两下、拳打一下 ----------
const liuLoc = at(stageB, [-3.6, 0, 0]);
const shieldFrame = { at: [stageB[0] - 1.6, stageB[1], floorZ + 1.35] as V3, dir: [1, 0, 0] as V3 };
const shieldBlade = (() => {
  const key = keyOf('shieldBlade');
  const key2 = key + 0.45;
  const liLoc = at(stageB, [-0.55, 0, 0]);
  const s1 = moveAt(slashHorizontal, key);
  const s2 = moveAt(slashRising, key2);
  const trackAt = (a: number) => (a < key + 0.2 ? { pose: s1.track(a), aim: s1.m.blade!(a) } : { pose: s2.track(a), aim: s2.m.blade!(a) });
  const tipAt = (a: number) => bladePoint(placePose(trackAt(a).pose, liLoc, WEST), trackAt(a).aim, 0.72);
  const onShield = (p: V3): V3 => [shieldFrame.at[0], p[1], p[2]];
  const sweep = (a: number) => vNorm(vSub(tipAt(a + 1 / 120), tipAt(a - 1 / 120)));
  const plan = planShieldDamage(
    shieldFrame,
    [
      { sec: key, at: onShield(tipAt(key)), kind: 'blade', dir: sweep(key), strength: 1.4 },
      { sec: key2, at: onShield(tipAt(key2)), kind: 'blade', dir: sweep(key2), strength: 1.8 },
    ],
    { seed: 71, ground: floorZ },
  );
  return (tau: number): Example => {
    const a = tau;
    const { pose, aim } = trackAt(a);
    return {
      content: (
        <>
          <LiuXinzhong pose={placePose(poses.shieldPush, liuLoc, EAST)} />
          {!shieldShatteredAt(plan, a) && <MagicShield at={shieldFrame.at} dir={shieldFrame.dir} sec={a} flash={shieldFlash(plan, a)} />}
          <Li pose={placePose(pose, liLoc, WEST)} aim={aim} />
        </>
      ),
      bursts: [],
      shield: plan,
    };
  };
})();
const shieldFist = (() => {
  const key = keyOf('shieldFist');
  const wardenFeet: V3 = [shieldFrame.at[0] + 2.05, stageB[1], floorZ];
  const yaw = wardenYawToward(wardenFeet, liuLoc);
  const plan = planShieldDamage(shieldFrame, [{ sec: key, at: at(shieldFrame.at, [0, 0.15, 0.35]), kind: 'fist', dir: [-1, 0, -0.15], strength: 2.6 }], { seed: 81, ground: floorZ });
  return (tau: number): Example => {
    const attack = tau - (key - 0.13);
    return {
      content: (
        <>
          <LiuXinzhong pose={placePose(poses.shieldPush, liuLoc, EAST)} />
          {!shieldShatteredAt(plan, tau) && <MagicShield at={shieldFrame.at} dir={shieldFrame.dir} sec={tau} flash={shieldFlash(plan, tau)} />}
          <group position={wardenFeet} rotation={[0, 0, rad(yaw)]}>
            <Warden sec={tau} 攻击={attack >= 0 && attack < 0.34 ? attack : undefined} />
          </group>
        </>
      ),
      bursts: [],
      shield: plan,
    };
  };
})();

// ---------- 箭扎进监守者 ----------
const arrowWarden = (() => {
  const key = keyOf('arrowWarden');
  const frame: WardenFrame = { p: stageB, entityYaw: wardenYawToward(stageB, at(stageB, [5, 0, 0])), props: { sec: key } };
  const start = at(stageB, [30, 0, 2.0]);
  const dir = vNorm(vSub(at(stageB, [0, 0, 1.85]), start));
  const hit = wardenBodyHit(frame, start, dir) ?? at(stageB, [0.5, 0, 1.85]);
  const plan = planImpale({ sec: key, at: hit, dir, strength: 1.6, ground: floorZ, seed: 91 });
  return (tau: number): Example => {
    const a = hitStop(tau, stopOf(plan.burst));
    const d = impaleArrowDir(plan, a);
    // 飞的时候箭尖按 60 米/秒逼近；扎进去以后箭尖进去 0.3 格，箭身绕扎进点抖
    const p = tau < key ? at(hit, vAdd(vScale(dir, -0.225), vScale(dir, (tau - key) * 60))) : at(hit, vScale(d, 0.3 - 0.225));
    return {
      content: (
        <>
          <group position={frame.p} rotation={[0, 0, rad(frame.entityYaw)]}>
            <Warden sec={a} hurt={hurtTint(key, a) ? 1 : 0} />
          </group>
          <Arrow p={p} dir={tau < key ? dir : d} />
        </>
      ),
      bursts: [plan.burst],
    };
  };
})();

// ---------- 刀劈炮弹 ----------
const cleave = (() => {
  const key = keyOf('cleave');
  const li = moveAt(slashDown, key);
  const poseAt = (a: number) => placePose(li.track(a), stageB, WEST);
  const contact = bladePoint(poseAt(key), li.m.blade!(key), 0.7);
  const tip = (a: number) => bladePoint(poseAt(a), li.m.blade!(a), 0.7);
  const sweep = vNorm(vSub(tip(key + 1 / 120), tip(key - 1 / 120)));
  const vel: V3 = [18, 0, 0];
  const cutNormal = vNorm([sweep[1] * vel[2] - sweep[2] * vel[1], sweep[2] * vel[0] - sweep[0] * vel[2], sweep[0] * vel[1] - sweep[1] * vel[0]]);
  const burst = planCleave({ sec: key, at: contact, sweep, cutNormal, strength: 1.8, ground: floorZ, seed: 101 });
  return (tau: number): Example => {
    const a = hitStop(tau, stopOf(burst));
    // 炮弹：头底中心 = 中心往下 0.25；劈开以后两半归投射物那一路，这里不画
    const head = tau < key ? at(contact, [vel[0] * (tau - key), 0, -0.25]) : null;
    return {
      content: (
        <>
          <Li pose={poseAt(a)} aim={li.m.blade!(a)} />
          {head && <CreeperHead at={head} vel={vScale(vel, 1 / 20)} />}
        </>
      ),
      bursts: [burst],
    };
  };
})();

const shieldLook = (tau: number): Example => ({
  content: (
    <>
      <LiuXinzhong pose={placePose(poses.shieldPush, liuLoc, EAST)} />
      <MagicShield at={shieldFrame.at} dir={shieldFrame.dir} sec={tau} />
      <Li pose={placePose(poses.guard, at(stageB, [-0.4, 0, 0]), WEST)} aim={{ drawn: true, angle: 300, side: 0 }} />
    </>
  ),
  bursts: [],
});

const examples: Record<ExampleKind, (tau: number) => Example> = {
  bladeLight: bladeHit('bladeLight', 0.6),
  bladeMedium: bladeHit('bladeMedium', 1.2),
  kickFly,
  finisherWall: wallHits('finisherWall'),
  wallSlide: wallHits('wallSlide'),
  parry,
  clash,
  shieldBlade,
  shieldFist,
  arrowWarden,
  cleave,
  shieldLook,
};

const signedFrames = (sec: number) => {
  const n = Math.round(sec * 60);
  return `${n >= 0 ? '+' : ''}${n} 帧`;
};

const picture: React.FC = () => {
  const { v, τ: tau } = timeline.at(useCurrentSec());
  const ex = examples[v.kind](tau);
  const bursts = [...ex.bursts, ...(ex.shield?.bursts ?? [])];
  const cam = shakeCam(v.cam, tau, [...hitBurstImpacts(bursts), ...(ex.extraImpacts ?? [])], checkAspect.width / checkAspect.height);
  const lights = [...bursts.filter((b) => !ex.shield?.bursts.includes(b)).flatMap((b) => hitBurstLights(b, tau)), ...(ex.shield ? shieldDamageLights(ex.shield, tau) : []), ...(ex.lights ?? [])];
  return (
    <AbsoluteFill>
      <AncientCity4xCanvas cam={cam} width={checkAspect.width} height={checkAspect.height} segment="7-1">
        {ex.content}
        <HitBursts plans={ex.bursts} sec={tau} cam={cam} />
        {ex.shield && <ShieldDamageFx plan={ex.shield} sec={tau} cam={cam} />}
        <FxLightPool lights={lights} />
        <NightfallBloom />
        <ShockDistortion sec={tau} shocks={hitBurstShocks(bursts)} drawsScene={false} />
        <InvertFlash state={invertFrameAt(bursts, tau)} />
      </AncientCity4xCanvas>
      <ScreenCracks plans={bursts} sec={tau} cam={cam} width={checkAspect.width} height={checkAspect.height} />
      <CheckLabel title={`${v.name}　命中 ${signedFrames(tau - v.key)}`} note={v.note} />
    </AbsoluteFill>
  );
};

export default picture;
