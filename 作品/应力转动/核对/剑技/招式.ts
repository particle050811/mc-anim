// 核对-剑技 各镜头里的人和剑技（视图内秒 τ）：姿势先用 篇/古城寻卷/借刀/动作/姿势库.ts 现成的斩、撩、劈、居合、冲刺（新动作「人物动作」那一路在做），
// 位置、朝向在这里摆。每一刀记下出手窗口 [起, 止]（刀尖从这里扫到那里，画面按这三点定斩击弧）。剑技（刀气、迅冲斩、幻影剑、次元斩）的参数也在这里。纯模块。
import type { V3 } from '@engine/core/坐标.ts';
import type { FigurePose } from '@库/角色/骨架姿势.ts';
import type { SwordArt } from '@库/特效/拔刀剑剑技/剑技.ts';
import { rapidArriveSec, rapidBodyAt, type RapidSlash } from '@库/特效/拔刀剑剑技/迅冲斩.ts';
import { G4 } from '../../地点/古城4x/古城4x坐标.ts';
import { poseTrack, type PoseKey, withLoc, yawToward } from '../../篇/古城寻卷/借刀/动作/关键帧.ts';
import { blade, poses, sheathed, slashDown, slashHorizontal, slashRising, type BladeAim, type MoveKeys } from '../../篇/古城寻卷/借刀/动作/姿势库.ts';
import type { ViewKey } from './视图.ts';

const f = (n: number) => n / 60;

/** 一刀：姿势库的招式 + 出手窗口（刀尖扫的那几帧）+ 这道斩击弧的亮度 */
export type Strike = { move: MoveKeys; t0: number; strikeFrom: number; strikeTo: number; intensity: number };

export type Actor = {
  strikes: readonly Strike[];
  pose: (t: number) => FigurePose;
  blade: (t: number) => BladeAim;
  /** 这一刻拖不拖残影 */
  ghost?: (t: number) => boolean;
};
export type Scene = { actor?: Actor; arts: SwordArt[]; warden?: { p: V3; yaw: number } };

/** 几个招式接成一串：后一招起手前的关键帧留着，之后的丢掉；刀位取最近一个已起手的招 */
const chain = (foot: V3, yaw: number, strikes: readonly Strike[], base: Partial<FigurePose> = poses.guard, extra: PoseKey[] = []): Actor => {
  const keys: PoseKey[] = [{ t: 0, pose: base, ease: 'inOut' }, ...extra];
  strikes.forEach((s, i) => {
    const next = strikes[i + 1];
    for (const k of s.move.keys) if (!next || k.t < next.t0) keys.push(k);
  });
  keys.sort((a, b) => a.t - b.t);
  const track = poseTrack(keys);
  return {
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

const faceEast = yawToward(1, 0);
const faceNorth = yawToward(0, 1);
const chestOf = (foot: V3, h = 1.25): V3 => [foot[0], foot[1], foot[2] + h];

// ---------------- ①② 斩击弧 ----------------
const slashFoot = G4(-887.5, -50, 218.5);

// ---------------- ③ 刀气 ----------------
const driveFoot = G4(-860.5, -50, 217.5);
const driveStrike = horizontal(0.25);
const drivePitch = (14 * Math.PI) / 180;
/** 刀气：横斩收刀那一刻从胸口甩出去，往北（场景 +Y）往上仰 14° 飞，切面右高左低；半径 3.4 格（模组 1.95 格，强者放大），墙上切口拉得够长 */
export const driveSpec = { sec: driveStrike.strikeTo, from: [driveFoot[0], driveFoot[1] + 0.4, driveFoot[2] + 1.25] as V3, dir: [0, Math.cos(drivePitch), Math.sin(drivePitch)] as V3, roll: -22, radius: 3.4, seed: 31 };

// ---------------- ④ 迅冲斩 ----------------
const wardenRapid = G4(-881.5, -50, 217.5);
const rapidSpec: RapidSlash = { sec: 0.35, from: chestOf(G4(-893.5, -50, 217.5), 1.0), to: chestOf(G4(-871.5, -50, 217.5), 1.0), seed: 17 };
const rapidActor = (): Actor => {
  const arrive = rapidArriveSec(rapidSpec);
  const end = slashHorizontal(arrive - f(13), { wind: f(8), strike: f(5) });
  const keys: PoseKey[] = [
    { t: 0, pose: poses.iaiReady, ease: 'inOut' as const },
    { t: rapidSpec.sec - f(2), pose: poses.iaiReady, ease: 'inOut' as const },
    { t: rapidSpec.sec, pose: poses.dashBlade, ease: 'snap' as const },
    { t: arrive - f(3), pose: poses.dashBlade, ease: 'inOut' as const },
    ...end.keys.filter((k) => k.t >= arrive - f(2)),
  ].sort((a, b) => a.t - b.t);
  const track = poseTrack(keys);
  return {
    strikes: [],
    pose: (t) => {
      const body = rapidBodyAt(rapidSpec, t);
      return withLoc({ ...track(t), yaw: faceEast }, [body[0], body[1], body[2] - 1.0]);
    },
    blade: (t) => (t < rapidSpec.sec ? sheathed : t < arrive - f(2) ? blade.low : (end.blade?.(t) ?? blade.guard)),
    ghost: (t) => t >= rapidSpec.sec && t < arrive + 0.12,
  };
};

// ---------------- ⑤ 幻影剑 ----------------
const swordsFoot = G4(-890.5, -50, 217.5);
const wardenSwords = G4(-879.5, -50, 217.5);

// ---------------- ⑥⑦ 次元斩 ----------------
const jcFoot = G4(-891.5, -50, 217.5);
const wardenJc = G4(-881.5, -50, 217.5);
const jcClick = 1.2;
const jcActor = (): Actor => {
  // 居合：压低扣刀柄 → 0.35 秒一刀横斩（拔出来）→ 定住 → 「咔」收刀（刀回鞘、身子收回居合）
  const draw = horizontal(0.35);
  const base = chain(jcFoot, faceEast, [draw], poses.iaiReady, [
    { t: draw.strikeTo + f(24), pose: { twist: 50, armRYaw: 80, pitch: -16 }, ease: 'out' },
    { t: jcClick - f(6), pose: { ...poses.iaiReady, twist: 10 }, ease: 'inOut' },
    { t: jcClick, pose: poses.iaiReady, ease: 'snap' },
  ]);
  return { ...base, blade: (t) => (t < draw.t0 || t >= jcClick ? sheathed : base.blade(t)) };
};
const jcCenter = (w: V3): V3 => [w[0], w[1], w[2] + 1.6];

const scenes: Partial<Record<ViewKey, () => Scene>> = {
  slash: () => ({ actor: chain(slashFoot, faceEast, [horizontal(0.3)]), arts: [] }),
  combo: () => {
    // 一刀收完 3 帧就起下一刀（快招），前一道弧还没淡完，三道叠着
    const a = horizontal(0.25, 1);
    const b = rising(a.strikeTo + f(3), 0.75);
    const c = down(b.strikeTo + f(3), 0.55);
    return { actor: chain(slashFoot, faceEast, [a, b, c]), arts: [] };
  },
  drive: () => ({ actor: chain(driveFoot, faceNorth, [driveStrike]), arts: [{ kind: 'drive', drive: driveSpec }] }),
  rapid: () => ({ actor: rapidActor(), arts: [{ kind: 'rapid', rapid: rapidSpec }], warden: { p: wardenRapid, yaw: -90 } }),
  swords: () => ({
    actor: chain(swordsFoot, faceEast, [], poses.guard),
    arts: [{ kind: 'swords', swords: { sec: 0.3, feet: swordsFoot, yaw: faceEast, target: jcCenter(wardenSwords), seed: 23 } }],
    warden: { p: wardenSwords, yaw: -90 },
  }),
  jcA: () => ({ actor: jcActor(), arts: [{ kind: 'jc', jc: { sec: jcClick, center: jcCenter(wardenJc), variant: 'A', seed: 41 }, groundZ: 0 }], warden: { p: wardenJc, yaw: -90 } }),
  jcB: () => ({ actor: jcActor(), arts: [{ kind: 'jc', jc: { sec: jcClick, center: jcCenter(wardenJc), variant: 'B', seed: 43 }, groundZ: 0 }], warden: { p: wardenJc, yaw: -90 } }),
};

const cache = new Map<ViewKey, Scene>();
export const sceneOf = (key: ViewKey): Scene => {
  let s = cache.get(key);
  if (!s) cache.set(key, (s = scenes[key]?.() ?? { arts: [] }));
  return s;
};
