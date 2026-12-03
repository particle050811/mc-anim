// 核对-剑技 各镜头里李樱的动作（视图内秒 τ）：姿势先用 篇/古城寻卷/借刀/动作/姿势库.ts 现成的斩、撩、劈（新动作「人物动作」那一路在做），
// 位置、朝向在这里摆。每一刀记下出手窗口 [起, 止]（刀尖从这里扫到那里，斩击弧照这三点定）。纯模块。
import type { V3 } from '@engine/core/坐标.ts';
import type { FigurePose } from '@库/角色/骨架姿势.ts';
import { G4 } from '../../地点/古城4x/古城4x坐标.ts';
import { poseTrack, type PoseKey, withLoc, yawToward } from '../../篇/古城寻卷/借刀/动作/关键帧.ts';
import { blade, poses, slashDown, slashHorizontal, slashRising, type BladeAim, type MoveKeys } from '../../篇/古城寻卷/借刀/动作/姿势库.ts';
import type { ViewKey } from './视图.ts';

const f = (n: number) => n / 60;

/** 一刀：姿势库的招式 + 出手窗口（刀尖扫的那几帧） */
export type Strike = { move: MoveKeys; t0: number; strikeFrom: number; strikeTo: number; intensity: number };

export type Actor = {
  foot: V3;
  yaw: number;
  strikes: readonly Strike[];
  pose: (t: number) => FigurePose;
  blade: (t: number) => BladeAim;
};

/** 几个招式接成一串：后一招起手前的关键帧留着，之后的丢掉；刀位取最近一个已起手的招 */
const chain = (foot: V3, yaw: number, strikes: readonly Strike[], base: Partial<FigurePose> = poses.guard): Actor => {
  const keys: PoseKey[] = [{ t: 0, pose: base, ease: 'inOut' }];
  strikes.forEach((s, i) => {
    const next = strikes[i + 1];
    for (const k of s.move.keys) if (!next || k.t < next.t0) keys.push(k);
  });
  keys.sort((a, b) => a.t - b.t);
  const track = poseTrack(keys);
  return {
    foot,
    yaw,
    strikes,
    pose: (t) => withLoc({ ...track(t), yaw }, foot),
    blade: (t) => {
      let aim: BladeAim = blade.guard;
      for (const s of strikes) if (t >= s.t0 && s.move.blade) aim = s.move.blade(t);
      return aim;
    },
  };
};

const horizontal = (t0: number, intensity = 1): Strike => {
  const wind = f(8), strike = f(5);
  return { move: slashHorizontal(t0, { wind, strike }), t0, strikeFrom: t0 + wind, strikeTo: t0 + wind + strike, intensity };
};
const rising = (t0: number, intensity = 1): Strike => {
  const wind = f(7), strike = f(5);
  return { move: slashRising(t0, { wind, strike }), t0, strikeFrom: t0 + wind, strikeTo: t0 + wind + strike, intensity };
};
const down = (t0: number, intensity = 1): Strike => {
  const wind = f(9), strike = f(4);
  return { move: slashDown(t0, { wind, strike }), t0, strikeFrom: t0 + wind, strikeTo: t0 + wind + strike, intensity };
};

const slashFoot = G4(-887.5, -50, 218.5);
const faceEast = yawToward(1, 0);
const driveFoot = G4(-860.5, -50, 217.5);
const faceNorth = yawToward(0, 1);
const driveStrike = horizontal(0.25);

const actors: Partial<Record<ViewKey, Actor>> = {
  slash: chain(slashFoot, faceEast, [horizontal(0.3)]),
  combo: (() => {
    const a = horizontal(0.25, 1);
    const b = rising(a.strikeTo + f(10), 0.75);
    const c = down(b.strikeTo + f(10), 0.55);
    return chain(slashFoot, faceEast, [a, b, c]);
  })(),
  drive: chain(driveFoot, faceNorth, [driveStrike]),
};

/** 刀气：横斩收刀那一刻从胸口甩出去，往北（场景 +Y）往上仰 14° 飞，切面右高左低 */
const drivePitch = (14 * Math.PI) / 180;
export const driveSpec = { sec: driveStrike.strikeTo, from: [driveFoot[0], driveFoot[1] + 0.4, driveFoot[2] + 1.25] as V3, dir: [0, Math.cos(drivePitch), Math.sin(drivePitch)] as V3, roll: -22, seed: 31 };

export const actorOf = (key: ViewKey): Actor | undefined => actors[key];
