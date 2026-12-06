// 核对-封面渲染 的画面：古城4x 画布（夜视光照、全视距）上照视图摆李樱（右手握出鞘的拔刀剑）、监守者（原版吼叫加大版的某一刻）和剑技：
// 次元斩甲（球、斩线、风月牙；减色那几层按视图调淡，原样会把球里的监守者压成一团黑）、「绝」斩击环或刀光漩涡、地上崩起的碎块。
// 一张封面里的几样特效各取各的时刻（球取咔之前、斩击环取刚扫完），并成一帧画；灯并进画布的动态光池，刀光、月牙的泛光走夜幕泛光。不写字（封面）。
// 李樱刀尖扫过的那道月牙不画：这个机位下它横贯画面，像一道激光。
import React from 'react';
import { AbsoluteFill } from 'remotion';
import { checkAspect } from '@engine/段/核对段.ts';
import { useCheckView } from '@engine/段/核对画面.tsx';
import type { V3 } from '@engine/core/坐标.ts';
import { rad } from '@engine/core/数学.ts';
import type { FigurePose } from '@库/角色/骨架姿势.ts';
import { Warden } from '@库/生物/监守者.tsx';
import { wardenRoar } from '@库/生物/监守者招式.ts';
import { NightfallBloom } from '@库/特效/夜幕刀光.tsx';
import { planBreaks } from '@库/特效/方块崩碎计划.ts';
import { swordArtFrame, type SwordArt, type SwordArtFrame } from '@库/特效/拔刀剑剑技/剑技.ts';
import { SwordArtLayer } from '@库/特效/拔刀剑剑技/剑技层.tsx';
import { vCross, vDot, vNorm, vRotate, vScale, vSub } from '@库/特效/拔刀剑剑技/共用.ts';
import type { SlashArc } from '@库/特效/拔刀剑剑技/斩击弧状态.ts';
import { actionAreaBlocks, actionAreaOrigin } from '../../地点/古城4x/动作区方块.ts';
import { AncientCity4xCanvas, LiYingWithBlade } from '../../篇/古城寻卷/古城戏台/古城画面.tsx';
import { coverBlade, coverPose } from './姿势.ts';
import { views, type CoverView, type WardenLook } from './视图.ts';

const D2R = Math.PI / 180;
const JC_SEED = 1230;

// 「绝」：照 次元斩状态.ts 的 jcJustArcs 摆（yaw 种子 + 120°×道、平面绕前方倾 30° 再每道多转 0.7 弧度、扫 200°、半径 0.95R），只是每道扫到哪由视图给
const ringArcs = (v: CoverView, center: V3): SlashArc[] =>
  (v.rings ?? []).map((age, i) => {
    const yaw = ((JC_SEED % 360) + 120 * i) * D2R;
    const f: V3 = [Math.cos(yaw), Math.sin(yaw), 0];
    const normal = vRotate([0, 0, 1], f, 30 * D2R + i * 0.7);
    return { sec: -age, center, normal, from: vNorm(vCross(normal, f)), sweepDeg: 200, radius: v.jc.radius * 0.95, sweepSec: 3 / 60, lifeSec: 0.32, intensity: (1 - 0.12 * i) * (v.ringGain ?? 1), sparks: 18, seed: JC_SEED + 200 + i };
  });

// 刀光漩涡：几道近乎水平的月牙叠在监守者胸口高度上下，半径一道比一道大、起点错开；平面绕视线倾 tilt（视线取镜头水平朝向）
const vortexArcs = (v: CoverView, center: V3): SlashArc[] => {
  const o = v.vortex;
  if (!o) return [];
  const dx = v.cam.tgt[0] - v.cam.pos[0], dy = v.cam.tgt[1] - v.cam.pos[1];
  const n = Math.hypot(dx, dy) || 1;
  const sight: V3 = [dx / n, dy / n, 0];
  return Array.from({ length: o.arcs }, (_, i) => {
    const k = o.arcs > 1 ? i / (o.arcs - 1) : 0;
    const normal = vRotate([0, 0, 1], sight, (o.tilt + 6 * Math.sin(i * 2.1)) * D2R);
    const start = vRotate(sight, normal, (40 + 137 * i) * D2R);
    const c: V3 = [center[0], center[1], center[2] - 0.5 + 0.9 * k];
    return { sec: -o.age, center: c, normal, from: vNorm(vSub(start, vScale(normal, vDot(start, normal)))), sweepDeg: o.sweep, radius: o.radius[0] + (o.radius[1] - o.radius[0]) * k, band: o.band, sweepSec: 3 / 60, lifeSec: 0.4, intensity: o.gain * (1 - 0.1 * i), sparks: 10, seed: 400 + i };
  });
};

const merge = (frames: readonly SwordArtFrame[]): SwordArtFrame => ({
  crescents: frames.flatMap((f) => f.crescents),
  glows: frames.flatMap((f) => f.glows),
  flares: frames.flatMap((f) => f.flares),
  swords: frames.flatMap((f) => f.swords),
  spheres: frames.flatMap((f) => f.spheres),
  shatter: null,
  lights: frames.flatMap((f) => f.lights),
});

// 地上崩起的碎块：方块崩碎的「飞溅」（不碎格、不留坑，从地面崩出带真实贴图的碎块），围着监守者脚下一圈；按视图给的「崩起后第几秒」取
const world = { grid: actionAreaBlocks(), origin: actionAreaOrigin };
const debrisPlans = new Map<CoverView, ReturnType<typeof planBreaks>>();
const debrisOf = (v: CoverView, feet: V3) => {
  if (!v.debris) return undefined;
  let plan = debrisPlans.get(v);
  if (!plan) {
    const d = v.debris;
    const dx = v.cam.tgt[0] - v.cam.pos[0], dy = v.cam.tgt[1] - v.cam.pos[1];
    const n = Math.hypot(dx, dy) || 1;
    const kick: V3 = [(dx / n) * d.away, (dy / n) * d.away, 0];
    const at: V3 = [feet[0] + (dx / n) * d.back, feet[1] + (dy / n) * d.back, feet[2] + 0.02];
    plan = planBreaks(world, [{ kind: 'spray', sec: 0, at, count: d.count, ring: d.ring, radius: d.radius, size: d.size, speed: d.speed, cone: 0.5, kick, seed: 61, dust: d.dust ?? 0 }]);
    debrisPlans.set(v, plan);
  }
  return { plan, sec: v.debris.at };
};

const WardenAt: React.FC<{ foot: V3; yaw: number; look: WardenLook }> = ({ foot, yaw, look }) => {
  const roar = wardenRoar({ from: { p: foot, entityYaw: yaw }, startSec: 0 }).at(look.roar);
  return (
    <group position={roar.p} rotation={[0, 0, rad(roar.entityYaw)]}>
      <Warden
        sec={roar.props.sec + 3}
        吼叫={roar.props.吼叫}
        animGain={roar.props.animGain}
        headPitch={look.headPitch}
        tendril={look.tendril ?? roar.props.tendril}
        heartbeat={look.heartbeat}
        layer={roar.props.layer}
        heartbeatTicks={10}
      />
    </group>
  );
};

const picture: React.FC = () => {
  const v = useCheckView(views);
  const pose: FigurePose = { ...coverPose, loc: [...v.li.foot], yaw: v.li.yaw };
  const center: V3 = [v.warden.foot[0], v.warden.foot[1], v.warden.foot[2] + 1.75];
  const jc: SwordArt = { kind: 'jc', jc: { sec: 0, center, radius: v.jc.radius, buildSec: 0.8, variant: 'A', rimContrast: true, lines: v.jc.lines, seed: JC_SEED } };
  const jcFrame = swordArtFrame(v.jc.off ? [] : [jc], v.jc.at);
  const arcs: SwordArt[] = [...ringArcs(v, center), ...vortexArcs(v, center)].map((arc) => ({ kind: 'arc', arc }));
  const frame = merge([
    {
      ...jcFrame,
      spheres: jcFrame.spheres.map((l) => ((l.kind ?? 'subtract') === 'subtract' ? { ...l, alpha: l.alpha * v.jc.subtract } : l)),
      // 咔之前的闪光片只有斩线刚划出来那一下线头的小四芒星：落在监守者脸上像两只眼睛，封面不要
      flares: v.jc.at < 0 ? [] : jcFrame.flares.map((f) => ({ ...f, alpha: f.alpha * (v.jc.flareGain ?? 1) })),
    },
    swordArtFrame(arcs, 0),
  ]);
  return (
    <AbsoluteFill style={{ background: '#000' }}>
      <AncientCity4xCanvas cam={v.cam} width={checkAspect.width} height={checkAspect.height} segment="7-1" fxLights={frame.lights} breaks={debrisOf(v, v.warden.foot)} debrisFaceShade>
        <LiYingWithBlade pose={pose} bladeOn blade={coverBlade.angle} bladeSide={coverBlade.side} />
        <WardenAt foot={v.warden.foot} yaw={v.warden.yaw} look={v.warden} />
        <SwordArtLayer frame={frame} />
        <NightfallBloom />
      </AncientCity4xCanvas>
    </AbsoluteFill>
  );
};

export default picture;
