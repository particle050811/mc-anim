// 核对-人物动作：疾跑、起跑、急刹、急转、起跳落地、前滚翻、蹬墙、翻越的视图（场地.ts 的跑道上，往东跑）。纯函数。
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, lerp } from '@engine/core/数学.ts';
import type { FigurePose } from '@库/角色/骨架姿势.ts';
import { sprintCadence, sprintPose, sprintProfile } from '@库/角色/疾跑.ts';
import { arcMoveTimed, mixJoints, withLoc } from '../../篇/古城寻卷/借刀/动作/关键帧.ts';
import { full, poses } from '../../篇/古城寻卷/借刀/动作/姿势库.ts';
import { airPoses, cutTurn, jumpTakeoff, landAbsorb, landHero, landRoll, liYingBladeSprint, skidStop, sprintStart, vault, wallKick } from '../../篇/古城寻卷/借刀/动作/跑跳.ts';
import { applyMove, f, move, placeByRoot, rootAt, settles, type Move } from '../../篇/古城寻卷/借刀/动作/招式.ts';
import { onGround, pointAt, type BodyPoint } from '@库/角色/着地.ts';
import { ARENA_X0, EAST, cycleFrames, follow, lane, steadyRun, type Actor, type View, type Who } from './场地.ts';

const guardAt = (p: V3, yaw: number): FigurePose => ({ ...withLoc(full(poses.rest), p), yaw });
const heightOf = (who: Who) => (who === '刘心忠' ? 1.95 : 1.875);
// 招式单摆出来（loc 在原点）时手、脚底离 loc 多远：编排把手脚钉在墙上时，loc = 钉的点 − 这个
const partOffset = (m: Move, t: number, yaw: number, parts: readonly BodyPoint[], height = 1.875): V3 => {
  const pose = applyMove({ ...guardAt([0, 0, 0], yaw), ground: 0 }, m, t, { blendIn: 1e-4 });
  const ps = parts.map((q) => pointAt(pose, q, height));
  return [0, 1, 2].map((i) => ps.reduce((a, p) => a + p[i]!, 0) / ps.length) as V3;
};
const minus = (a: readonly number[], b: readonly number[]): V3 => [a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!];

// ---------- 疾跑一个周期 ----------
const sprintView = (who: Who, v: number, dir: 'S' | 'E', note?: string, every = 1): View => ({
  name: `疾跑-${who}-${v}米每秒-${dir === 'S' ? '侧' : '正'}`,
  length: Math.max(0.5, 60 / sprintCadence(v) / 60 + 0.05),
  note,
  cam: (τ) => (dir === 'S' ? follow(steadyRun(ARENA_X0 + 6, v, τ).loc, 'S', 4.0, 2.0, 30, 0.85) : follow(steadyRun(ARENA_X0 + 6, v, τ).loc, 'E', 4.8, 1.5, 32, 0.85)),
  actors: (τ): Actor[] => {
    const s = steadyRun(ARENA_X0 + 6, v, τ);
    if (who === '李樱') {
      const b = liYingBladeSprint(s.loc, EAST, s.cycles, v);
      return [{ who, pose: b.pose, blade: b.blade }];
    }
    return [{ who, pose: sprintPose(s.loc, EAST, s.cycles, v, { height: heightOf(who) }) }];
  },
  frames: cycleFrames(v).filter((i) => i % every === 0),
});

// ---------- 起跑 → 疾跑 30 → 急刹（李樱，空手） ----------
const startStop = (() => {
  const x0 = ARENA_X0 + 8;
  const start = sprintStart(0.15);
  const skidAt = 1.0;
  const skid = skidStop(skidAt, { slide: f(14), recover: f(18) });
  const v = 30;
  const prof = sprintProfile([[start.launch - f(1), 0], [start.launch + f(3), v], [skidAt - f(2), v], [skidAt + f(14), 0]]);
  const c0 = start.startCycles(v);
  const at = (τ: number) => {
    const run = prof(τ);
    return { loc: lane(x0 + Math.max(0, run.dist)), run };
  };
  const view: View = {
    name: '起跑-疾跑-急刹-李樱',
    length: 1.6,
    note: '起跑压低 9 帧、一蹬 4 帧，3 帧加到 30 米/秒；急刹铲地 14 帧（刹住 3.5 米）',
    cam: (τ) => follow([at(τ).loc[0] + 0.6, at(τ).loc[1], 0], 'S', 4.4, 2.2, 26, 0.8),
    actors: (τ) => {
      const { loc, run } = at(τ);
      const root = placeByRoot(start, τ, loc, EAST);
      const sprinting = τ >= start.launch && τ < skidAt - f(2);
      let pose: FigurePose = sprinting ? sprintPose(loc, EAST, c0 + run.cycles, run.speed) : guardAt(τ < start.launch ? root.loc : loc, EAST);
      pose = applyMove(pose, start, τ, { blendIn: f(4) });
      pose = applyMove(pose, skid, τ, { blendIn: f(3), groundLoc: loc });
      return [{ who: '李樱', pose: onGround(pose, 0), blade: { drawn: false, angle: 0, side: 0 } }];
    },
    frames: [0, 9, 17, 22, 24, 27, 31, 40, 56, 58, 61, 66, 72, 80, 88, 95],
  };
  return view;
})();

// ---------- 急转：25 米/秒往东，切向右 90°（往南、往场子里拐）；机位在拐点东北边、看着场子（背景空） ----------
const cut = (() => {
  const v = 25;
  const x0 = ARENA_X0 - 2;
  const turnAt = 0.4;
  const m = cutTurn(turnAt, 'R', 90);
  const turnEnd = m.cancel;
  const pivot = lane(x0 + v * turnAt);
  const r0 = 0.6;
  const loc = (τ: number): V3 => {
    if (τ < turnAt) return lane(x0 + v * τ);
    if (τ < turnEnd) {
      // 撑地、蹬：拐一个半径 0.6 米的小弯
      const u = (τ - turnAt) / (turnEnd - turnAt);
      return [pivot[0] + r0 * Math.sin(u * Math.PI * 0.5), pivot[1] - r0 * (1 - Math.cos(u * Math.PI * 0.5)), 0];
    }
    return [pivot[0] + r0, pivot[1] - r0 - v * (τ - turnEnd), 0];
  };
  const view: View = {
    name: '急转-黄叛-25米每秒',
    length: 0.8,
    note: '外侧左脚往外一撑、身子往弯里倒 32°、胸和头先转，9 帧转过 90°（往镜头这边拐）',
    cam: (τ) => {
      const p = loc(Math.min(τ, turnEnd + 0.1));
      return { pos: [pivot[0] + 1.2, pivot[1] - 4.0, 3.4], tgt: [p[0], p[1], 0.6], lens: 28 };
    },
    actors: (τ) => {
      const p = loc(τ);
      const r = rootAt(m, τ);
      const yaw = EAST + r.spin;
      const cycles = sprintCadence(v) * τ;
      let pose = sprintPose(p, yaw, cycles, v);
      pose = applyMove(pose, m, τ, { groundLoc: p });
      return [{ who: '黄叛', pose: onGround({ ...pose, yaw: pose.yaw ?? yaw }, 0), bank: r.bank ?? 0 }];
    },
    frames: [12, 18, 22, 24, 26, 28, 30, 33, 37, 42],
  };
  return view;
})();

// ---------- 起跳 → 团身 → 屈膝卸力（黄叛，20 米/秒） ----------
const leapView = (() => {
  const v = 20;
  const x0 = ARENA_X0 - 2;
  const plant = 0.3;
  const take = jumpTakeoff(plant);
  const T = 0.55;
  const land = take.launch + T;
  const pLaunch = lane(x0 + v * take.launch);
  const pLand = lane(x0 + v * take.launch + v * T);
  const arc = arcMoveTimed(pLaunch, pLand, take.launch, land, 1.6);
  const air = move({
    name: '腾空', t0: take.launch,
    keys: [
      { t: take.launch + f(4), pose: { ...airPoses.stride }, ease: 'inOut' },
      { t: take.launch + T * 0.5, pose: { ...airPoses.tuck, pitch: -10 }, ease: 'inOut' },
      { t: land - f(4), pose: { ...airPoses.fall }, ease: 'inOut' },
    ],
    hits: [take.launch + T * 0.5], cancel: land, end: land,
  });
  const landing = landAbsorb(land, { depth: 1.1 });
  // 落地后往前滑一截刹住（20 → 0，0.3 秒）
  const slideX = (τ: number) => pLand[0] + v * Math.min(0.3, τ - land) - (v / 0.6) * Math.min(0.3, τ - land) ** 2;
  const loc = (τ: number): V3 => (τ < take.launch ? lane(x0 + v * τ) : τ < land ? (arc.at(τ) as V3) : [slideX(τ), pLand[1], 0]);
  const view: View = {
    name: '起跳-团身-屈膝卸力-黄叛',
    length: 1.6,
    note: '20 米/秒起跳：左脚一撑一压一蹬（8 帧），右膝上顶、两臂上甩；腾空 0.55 秒、高 1.6 米；落地 5 帧蹲到最深',
    cam: (τ) => {
      const p = loc(Math.min(τ, land + 0.3));
      return { pos: [p[0] - 1.0, p[1] - 3.6, 2.4 + 0.5 * p[2]], tgt: [p[0], p[1], 0.7 + 0.6 * p[2]], lens: 24 };
    },
    actors: (τ) => {
      const p = loc(τ);
      const cycles = sprintCadence(v) * τ;
      let pose: FigurePose = τ < plant ? sprintPose(p, EAST, cycles, v) : { ...guardAt(p, EAST), ground: τ < land ? 0 : 1 };
      pose = applyMove(pose, take, τ, { blendIn: f(3), blendOut: f(4), groundLoc: p });
      if (τ >= take.launch - f(2)) pose = applyMove(pose, air, τ, { blendIn: f(3), blendOut: f(1) });
      pose = applyMove(pose, landing, τ, { blendIn: f(4) });
      return [{ who: '黄叛', pose: onGround({ ...pose, loc: τ < plant ? pose.loc : p }, 0) }];
    },
    frames: [12, 18, 22, 26, 32, 42, 52, 58, 60, 64, 70, 80],
  };
  return view;
})();

// ---------- 从 9 米高跳下 → 超级英雄落地（李樱） ----------
const heroView = (() => {
  const land = 0.45;
  const p0: V3 = [ARENA_X0 + 8, lane(0)[1] - 1, 9];
  const pLand = lane(ARENA_X0 + 14);
  const fall = arcMoveTimed(p0, pLand, 0, land, 0.3);
  const m = landHero(land);
  const view: View = {
    name: '超级英雄落地-李樱',
    length: 1.6,
    note: '9 米跳下：落地 3 帧砸成右膝右拳着地、左脚在前；第 16 帧猛抬头；40 帧起身',
    cam: (τ) => {
      const z = τ < land ? (fall.at(τ) as V3)[2] : 0;
      return { pos: [pLand[0] + 3.0, pLand[1] - 1.4, 0.5], tgt: [pLand[0], pLand[1], 0.55 + 0.8 * z], lens: 26 };
    },
    actors: (τ) => {
      const p = τ < land ? (fall.at(τ) as V3) : pLand;
      const r = placeByRoot(m, τ, p, EAST);
      let pose: FigurePose = { ...guardAt(p, EAST), ...airPoses.fall, ground: 0, loc: p };
      pose = applyMove(pose, m, τ, { blendIn: f(4) });
      pose = { ...pose, loc: r.loc };
      return [{ who: '李樱', pose: onGround(pose, pLand[2], 1.875, settles(m, τ)) }];
    },
    frames: [18, 22, 25, 27, 30, 34, 40, 44, 47, 52, 70, 92],
  };
  return view;
})();

// ---------- 从 3 米高、带 7 米/秒往前跳下 → 前滚翻（李樱，身上颜色分得清） ----------
const rollView = (() => {
  const land = 0.4;
  const p0: V3 = [ARENA_X0 + 8, lane(0)[1], 3];
  const pLand = lane(ARENA_X0 + 8 + 7 * land);
  const fall = arcMoveTimed(p0, pLand, 0, land, 0.4);
  const m = landRoll(land);
  const view: View = {
    name: '前滚翻-李樱',
    length: 1.2,
    note: '落地一蹲、往前扑、团身滚一圈（21 帧），蹲起接着跑；整招按身上最低处贴地',
    cam: (τ) => follow([lerp(pLand[0], pLand[0] + 1.8, clamp01((τ - land) / 0.5)), pLand[1], 0], 'S', 3.4, 1.4, 28, 0.5),
    actors: (τ) => {
      const p = τ < land ? (fall.at(τ) as V3) : pLand;
      const r = placeByRoot(m, τ, p, EAST);
      let pose: FigurePose = { ...guardAt(p, EAST), ...airPoses.fall, ground: 0, loc: p };
      pose = applyMove(pose, m, τ, { blendIn: f(4) });
      pose = { ...pose, loc: r.loc };
      return [{ who: '李樱', pose: onGround(pose, pLand[2], 1.875, settles(m, τ)), blade: { drawn: false, angle: 0, side: 0 } }];
    },
    frames: [18, 24, 27, 29, 31, 33, 35, 37, 40, 43, 46, 54],
  };
  return view;
})();

// ---------- 蹬墙（李樱）：往东冲到一面墙（摆一块 1×4×5 的盒子），右脚底钉在墙面上一压一蹬、往回弹开、半空转身 ----------
const wallView = (() => {
  const v = 18;
  const x0 = ARENA_X0 + 4;
  const wallX = x0 + 9;
  const takeoff = 0.36;
  const contact = takeoff + 0.18;
  const m = wallKick(contact);
  const foot: V3 = [wallX, lane(0)[1] - 0.12, 1.5];
  const pinned = (τ: number) => minus(foot, partOffset(m, τ, EAST, ['footR']));
  const pTake = lane(x0 + v * takeoff);
  const jumpIn = arcMoveTimed(pTake, pinned(contact), takeoff, contact, 0.3);
  const pOut = lane(wallX - 6.5);
  const flyOut = 0.62;
  const away = arcMoveTimed(pinned(m.push), pOut, m.push, m.push + flyOut, 1.0);
  const loc = (τ: number): V3 => (τ < takeoff ? lane(x0 + v * τ) : τ < contact ? (jumpIn.at(τ) as V3) : τ < m.push ? pinned(τ) : τ < m.push + flyOut ? (away.at(τ) as V3) : pOut);
  const view: View = {
    name: '蹬墙-李樱',
    length: 1.4,
    note: '冲 18 米/秒起跳，右脚底贴墙一压一蹬（5 帧），往回弹开、半空转身 180°',
    props: [[wallX, lane(0)[1] - 2, 0, wallX + 1, lane(0)[1] + 2, 5]],
    cam: (τ) => ({ pos: [wallX - 2.8, lane(0)[1] - 4.8, 2.0], tgt: [Math.max(wallX - 4.5, loc(τ)[0]), lane(0)[1], 1.5], lens: 22 }),
    actors: (τ) => {
      const p = loc(τ);
      const r = rootAt(m, τ);
      const yaw = EAST + r.spin;
      let pose: FigurePose = τ < takeoff ? sprintPose(p, EAST, sprintCadence(v) * τ, v) : { ...guardAt(p, yaw), ...airPoses.stride, ground: 0, loc: p };
      if (τ >= takeoff) pose = { ...pose, yaw };
      pose = applyMove(pose, m, τ, { blendIn: f(6) });
      const tLand = m.push + flyOut;
      if (τ > tLand - f(4)) pose = mixJoints(pose, { ...pose, ...full(poses.heroLand) }, clamp01((τ - (tLand - f(4))) / 0.1)) as FigurePose;
      return [{ who: '李樱', pose: onGround({ ...pose, loc: p, yaw }, 0, 1.875, τ >= tLand), blade: { drawn: false, angle: 0, side: 0 } }];
    },
    frames: [16, 22, 28, 32, 34, 36, 38, 41, 46, 52, 60, 72],
  };
  return view;
})();

// ---------- 翻越（黄叛）：往东冲，两手按着 1.2 米高的矮墙（手钉在墙顶上）翻过去 ----------
const vaultView = (() => {
  const v = 14;
  const x0 = ARENA_X0 + 6;
  const takeoff = 0.3;
  const m = vault(takeoff);
  const h = 1.2;
  const pTake = lane(x0 + v * takeoff);
  const plantAt = minus(pTake, [-(v * f(6)), 0, 0]);
  // 手按的点：起跳后照原速再冲 6 帧，手比髋往前探出去的那一截
  const handsAt: V3 = [plantAt[0] + partOffset(m, m.plant, EAST, ['handR', 'handL'])[0], pTake[1], h];
  const wallX = handsAt[0] - 0.15;
  const pinned = (τ: number) => minus(handsAt, partOffset(m, τ, EAST, ['handR', 'handL']));
  const inArc = arcMoveTimed(pTake, pinned(m.plant), takeoff, m.plant, 0.15);
  const pLand = lane(pinned(m.push)[0] + 0.75 * v * (m.land - m.push));
  const outArc = arcMoveTimed(pinned(m.push), pLand, m.push, m.land, 0.35);
  const loc = (τ: number): V3 => {
    if (τ < takeoff) return lane(x0 + v * τ);
    if (τ < m.plant) return inArc.at(τ) as V3;
    if (τ < m.push) return pinned(τ);
    if (τ < m.land) return outArc.at(τ) as V3;
    return lane(pLand[0] + 0.75 * v * Math.min(0.12, τ - m.land) - 2.6 * v * Math.min(0.12, τ - m.land) ** 2);
  };
  const landing = landAbsorb(m.land, { depth: 0.6 });
  const view: View = {
    name: '翻越-黄叛',
    length: 1.1,
    note: '两手按墙顶（第 6 帧，手钉住）、身子平着过去、两腿收到胸前从两手间穿过，第 11 帧推开，22 帧落地',
    props: [[wallX, lane(0)[1] - 0.9, 0, wallX + 0.8, lane(0)[1] + 0.9, h]],
    cam: () => ({ pos: [wallX + 0.4, lane(0)[1] - 3.5, 1.6], tgt: [wallX + 0.4, lane(0)[1], 1.0], lens: 22 }),
    actors: (τ) => {
      const p = loc(τ);
      let pose: FigurePose = τ < takeoff ? sprintPose(p, EAST, sprintCadence(v) * τ, v) : { ...guardAt(p, EAST), ground: τ < m.land ? 0 : 1 };
      pose = applyMove(pose, m, τ, { blendIn: f(3), blendOut: f(3), groundLoc: p });
      pose = applyMove(pose, landing, τ, { blendIn: f(3) });
      return [{ who: '黄叛', pose: onGround({ ...pose, loc: p }, 0) }];
    },
    frames: [14, 18, 21, 23, 25, 27, 29, 31, 34, 38, 44, 56],
  };
  return view;
})();

export const locomotionViews: View[] = [
  sprintView('黄叛', 30, 'S', '一个周期 16 帧（3.75 个来回/秒，规矩「步态」封顶），跟拍从南边看'),
  sprintView('黄叛', 30, 'E'),
  sprintView('刘心忠', 8, 'S', '慢一档（8 米/秒）：脚钉在地上，周期 26 帧', 2),
  sprintView('李樱', 35, 'S', '拿刀疾跑：压得更低，刀拖在身后下方'),
  sprintView('李樱', 35, 'E'),
  startStop,
  cut,
  leapView,
  heroView,
  rollView,
  wallView,
  vaultView,
];
