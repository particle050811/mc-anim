// 投射物核对的画面：古城4x 画布（篇/古城寻卷/古城戏台/古城画面.tsx），照 视图.ts 一个个例子摆人、放风矢（库/特效/风矢.tsx）和追踪迫击炮（库/特效/追踪迫击炮.tsx），
// 扭曲交给画布上的 ShockDistortion，动态光交给 FxLightPool，爆炸震屏摇机位。左上角写例子名、剧情秒、离放箭（出膛、劈开）几毫秒。
import React from 'react';
import { AbsoluteFill } from 'remotion';
import type { Cam } from '@engine/core/机位.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { checkAspect } from '@engine/段/核对段.ts';
import { CheckLabel } from '@engine/段/核对画面.tsx';
import { useCurrentSec } from '@engine/段/时间.tsx';
import { smoothstep } from '@engine/core/数学.ts';
import { runPoseAt } from '@库/角色/跑步.ts';
import { bowTextureFor } from '@库/物品/弓.tsx';
import { FxLightPool } from '@库/特效/动态光.tsx';
import { ShockDistortion } from '@库/特效/冲击扭曲.tsx';
import { shakeCam } from '@库/特效/震屏.ts';
import { WindArrowFx } from '@库/特效/风矢.tsx';
import { windArrowAt, windArrowLights, windArrowShocks, windArrowTubes, type WindArrowPlan } from '@库/特效/风矢计划.ts';
import { HomingMortarFx, homingMortarBlasts, homingMortarExplosions, homingMortarImpacts, homingMortarLights, homingMortarShocks } from '@库/特效/追踪迫击炮.tsx';
import { homingStateAt, homingVec as v, type CutShell, type HomingPath } from '@库/特效/追踪弹道.ts';
import { HuangPan, LiuXinzhong, drawBowPose } from '../../角色/追兵.tsx';
import { AncientCity4xCanvas, LiYingWithBlade } from '../../篇/古城寻卷/古城戏台/古城画面.tsx';
import { placePose, poses, slashDown } from '../../篇/古城寻卷/借刀/动作/姿势库.ts';
import { poseTrack } from '../../篇/古城寻卷/借刀/动作/关键帧.ts';
import { archer, caster, cut, cutPath, cutterFeet, cutterYaw, dodgeFeet, dodgeVolley, GROUND, runnerFeet, volley, volleyTimes, windChest, windSkim } from './场景.ts';
import { storyOf, timeline, type View } from './视图.ts';

// 爆炸：事件 → 计划（模块里算一次）
const volleyBooms = homingMortarExplosions(homingMortarBlasts(volley), GROUND);
const dodgeBooms = homingMortarExplosions(homingMortarBlasts(dodgeVolley), GROUND);
const cutBooms = homingMortarExplosions(homingMortarBlasts([cutPath], [cut]), GROUND);

const deg = (r: number) => (r * 180) / Math.PI;

/** 黄叛：放箭前拉满（弓拉2），放箭后弓回原样、手还举着 */
const Archer: React.FC<{ plan: WindArrowPlan; sec: number }> = ({ plan, sec }) => {
  const pitch = deg(Math.asin(plan.dir[2]));
  const draw = smoothstep(plan.spinStart - 0.8, plan.spinStart, sec);
  const released = sec >= plan.release;
  return <HuangPan pose={drawBowPose(archer.feet, archer.yaw, 0, pitch, draw)} bow={released ? '弓' : bowTextureFor(draw > 0, draw)} />;
};

const Caster: React.FC = () => <LiuXinzhong pose={placePose(poses.castForward, caster.feet, caster.yaw)} />;

const Runner: React.FC<{ feet: V3; sec: number }> = ({ feet, sec }) => <LiYingWithBlade pose={runPoseAt(feet, 180, sec * 2.6, 9)} bladeOn blade={150} bladeSide={10} />;

// 劈开：从右上往左下一刀，刀碰到弹的那一刻落在 cut.sec
const slash = slashDown(cut.sec - (9 / 60 + 4 / 60) + (4 / 60) * 0.35);
const slashTrack = poseTrack([{ t: 0, pose: poses.guard }, ...slash.keys]);
const Cutter: React.FC<{ sec: number }> = ({ sec }) => {
  const b = slash.blade!(sec);
  return <LiYingWithBlade pose={placePose(slashTrack(sec), cutterFeet, cutterYaw)} bladeOn blade={b.angle} bladeSide={b.side} />;
};

/** 跟拍：箭或第几发弹这一刻的位置、方向往后、往旁边、往上挪 */
const followCam = (view: View, sec: number): Cam => {
  const f = view.follow!;
  let at: V3;
  let dir: V3;
  if (f.target === 'arrow') {
    const plan = view.kind === 'windSkim' ? windSkim : windChest;
    const a = windArrowAt(plan, sec);
    at = a ? a.p : v.add(plan.arrowStart, v.scale(plan.dir, sec < plan.release ? 0 : plan.flightDist));
    dir = plan.dir;
  } else {
    const path = volley[f.shell ?? 0]!;
    const st = homingStateAt(path, Math.min(Math.max(sec, path.launchSec), path.end.sec - 1e-4))!;
    at = st.p;
    dir = v.norm(st.v);
  }
  const side = v.norm(v.cross(dir, [0, 0, 1]));
  const pos = v.add(v.add(v.add(at, v.scale(dir, -f.back)), v.scale(side, f.side)), [0, 0, f.up]);
  return { pos, tgt: v.add(at, v.scale(dir, f.ahead)), lens: f.lens };
};

type Scene = { content: React.ReactNode; shocks?: ReturnType<typeof windArrowShocks>; tubes?: ReturnType<typeof windArrowTubes>; lights: ReturnType<typeof windArrowLights>; impacts?: ReturnType<typeof homingMortarImpacts>; mark: string };

const mortarScene = (paths: readonly HomingPath[], sec: number, booms: ReturnType<typeof homingMortarExplosions>, runner: React.ReactNode, cuts: readonly (CutShell | undefined)[] = []): Omit<Scene, 'mark'> => ({
  content: (
    <>
      <Caster />
      {runner}
      <HomingMortarFx paths={paths} sec={sec} cuts={cuts} explosions={booms} />
    </>
  ),
  shocks: homingMortarShocks(booms),
  lights: homingMortarLights(paths, sec, cuts, booms),
  impacts: homingMortarImpacts(booms),
});

const ms = (sec: number) => `${sec >= 0 ? '+' : ''}${Math.round(sec * 1000)} 毫秒`;

const sceneFor = (view: View, sec: number): Scene => {
  switch (view.kind) {
    case 'windChest':
    case 'windSkim': {
      const plan = view.kind === 'windSkim' ? windSkim : windChest;
      return {
        content: (
          <>
            <Archer plan={plan} sec={sec} />
            <WindArrowFx plan={plan} sec={sec} look={view.look} />
          </>
        ),
        shocks: windArrowShocks(plan),
        tubes: windArrowTubes(plan),
        lights: windArrowLights(plan, sec),
        mark: `放箭 ${ms(sec - plan.release)}`,
      };
    }
    case 'volley':
      return { ...mortarScene(volley, sec, volleyBooms, <Runner feet={runnerFeet(sec)} sec={sec} />), mark: `出膛 ${ms(sec - volleyTimes.launch)}` };
    case 'dodge':
      return { ...mortarScene(dodgeVolley, sec, dodgeBooms, <Runner feet={dodgeFeet(sec)} sec={sec} />), mark: `出膛 ${ms(sec - volleyTimes.launch)}` };
    case 'cut':
      return { ...mortarScene([cutPath], sec, cutBooms, <Cutter sec={sec} />, [cut]), mark: `劈开 ${ms(sec - cut.sec)}` };
  }
};

const picture: React.FC = () => {
  const { v: view, τ: tau } = timeline.at(useCurrentSec());
  const sec = storyOf(view.clock, tau);
  const scene = sceneFor(view, sec);
  const base = view.follow ? followCam(view, sec) : view.cam!;
  const cam = scene.impacts?.length && !view.noShake ? shakeCam(base, sec, scene.impacts, checkAspect.width / checkAspect.height) : base;
  return (
    <AbsoluteFill>
      <AncientCity4xCanvas cam={cam} width={checkAspect.width} height={checkAspect.height} segment="7-1">
        {scene.content}
        <FxLightPool lights={scene.lights} />
        <ShockDistortion sec={sec} shocks={scene.shocks ?? []} tubes={scene.tubes} />
      </AncientCity4xCanvas>
      <CheckLabel title={`${view.name}　剧情 ${sec.toFixed(3)} 秒　${scene.mark}`} note={view.note} />
    </AbsoluteFill>
  );
};

export default picture;
