// 古城借刀第三版承组（6-拆恼鬼、6-迫击炮、6-第四声）共用：场子里感测体、尖啸体的格，原版振动和尖啸的规矩，羊毛上跳、冲刺、躺地滑这些位置小工具。纯函数。
// 感测体、尖啸体的格是从打斗区方块格（数据/古城4x/动作区方块，片场存档导的）里逐格列出来的：x −915～−830、y −53～−38、z 200～252。
// 原版规矩（1.20.1 VibrationSystem、SculkSensorBlock、SculkShriekerBlockEntity，同 起-振动.ts）：动静所在的格到感测体的格距离平方 ≤ 64 才收，振动飞 floor(实距) 刻到；
//   收下那一下就锁住（在途、亮 30 刻、冷 10 刻都不收别的，按先发出的算）。感测体亮的那一刻放「触须咔嗒」，8 格内的尖啸体收到（也按距离走刻）。
//   动静得是玩家弄的（人、他射的箭、扔的炮）尖啸体才叫，恼鬼死了只亮感测体；叫一声以后 200 刻（10 秒）里能召唤的尖啸体不叫（警告冷却），叫满 4 声叫出监守者。
//   踩在羊毛上的脚步、落地不出振动；振动线六条全穿过羊毛算挡住。这两条这里只认戏里放的羊毛和墙顶走道那几排灰羊毛，地形里别处的羊毛由核对脚本拿方块数据另推。
import type { V3 } from '@engine/core/坐标.ts';
import { lerp, smoothstep01 } from '@engine/core/数学.ts';
import { G4, toGame4 } from '../../../../地点/古城4x/古城4x坐标.ts';
import { feetOnWool } from '../../../../地点/古城4x/布局/换算.ts';
import { cellMid } from '../地点.ts';
import { storyAt, type SegKey } from '../时钟.ts';
import { times as times03, beat as beat03 } from './03-风矢借道.ts';
import { hears } from './起-振动.ts';
import { arcMoveTimed, dashProgress, dist3, lerpV, nearAngle, norm3, sub3, yawFromTo, type MoveSeg } from '../动作/关键帧.ts';
import { bowTip } from './风矢.ts';
import type { HomingEndKind, HomingPath } from '@库/特效/追踪弹道.ts';
import { actionTime, screenTime, type BlockPos, type HitStop, type PulseDef, type ShriekDef } from './类型.ts';

// ---------- 场子里的感测体、尖啸体 ----------
export const SENSORS: readonly BlockPos[] = [
  [-915, -53, 219], [-872, -51, 206], [-875, -51, 214], [-877, -51, 215], [-876, -51, 215], [-845, -51, 215], [-846, -51, 216], [-844, -51, 216],
  [-868, -51, 218], [-875, -51, 219], [-853, -51, 219], [-844, -51, 221], [-853, -51, 222], [-850, -51, 226], [-871, -51, 227], [-868, -51, 227],
  [-848, -51, 227], [-850, -51, 228], [-860, -51, 229], [-857, -51, 229], [-857, -51, 232], [-891, -51, 233], [-874, -50, 232], [-880, -50, 234],
  [-879, -50, 235], [-892, -50, 237], [-840, -49, 210], [-915, -49, 215], [-841, -48, 213], [-899, -45, 214], [-897, -45, 214], [-898, -45, 246],
  [-915, -44, 214], [-873, -44, 233], [-878, -44, 237], [-889, -44, 252], [-872, -39, 230], [-871, -39, 232], [-871, -39, 235], [-878, -38, 232],
  [-878, -38, 236], [-881, -38, 237],
];
/** 场子北边那只（第三声、第四声都是它叫）、东边、西南、北墙顶西头、中间那座亭子顶上 */
export const SHRIEKERS = {
  north: [-869, -51, 218] as BlockPos,
  east: [-855, -51, 227] as BlockPos,
  southWest: [-896, -51, 240] as BlockPos,
  wallTop: [-898, -45, 214] as BlockPos,
  pavilion: [-871, -39, 230] as BlockPos,
};
/** 第四声那只感测体（尖啸体 north 东边贴着的一格） */
export const SENSOR4: BlockPos = [-868, -51, 218];

/** 第二声的故事秒（起组 6-风矢借道 按原版推的，约 23.6）。叫完是第 2 声警告：之后 10 秒里能召唤的尖啸体不叫 */
export const SECOND_SHRIEK_STORY = storyAt('6-风矢借道', screenTime(times03.shriekT, beat03.stops ?? []));

// ---------- 振动、尖啸 ----------
const TICK = 1 / 20;
const SENSOR_BUSY = 40 * TICK; // 亮 30 刻 + 冷 10 刻
const SHRIEK_SEC = 90 * TICK;
const WARN_COOLDOWN = 200 * TICK;
const key = (b: BlockPos) => b.join(',');

/** 一下动静：故事秒、在哪（场景坐标）、是不是玩家弄的、是什么（核对用）；onBlock：脚步、落地（踩在羊毛上不出） */
export type VibSource = { story: number; at: V3; byPlayer: boolean; what: string; onBlock?: boolean };
export type SensorFire = { story: number; sensor: BlockPos; source: V3; byPlayer: boolean; what: string };
export type ShriekFire = { story: number; shrieker: BlockPos; warning: number; what: string };
/** 跨段接着算的状态：每只感测体、尖啸体到几时才收下一下，警告冷却到几时，叫到第几声 */
export type VibState = { sensorFree: Readonly<Record<string, number>>; shriekerFree: Readonly<Record<string, number>>; cooldownUntil: number; warning: number };
export const vibStart: VibState = { sensorFree: {}, shriekerFree: {}, cooldownUntil: SECOND_SHRIEK_STORY + WARN_COOLDOWN, warning: 2 };

// ---------- 羊毛：踩着不出振动、挡振动线 ----------
/** 这一刻放着的羊毛格（戏里的 wool、woolGone，故事秒）；墙顶走道 z 209、211、212 三排是地形里的灰羊毛（脚底 −45，片场存档核过） */
export type WoolAt = (story: number) => ReadonlySet<string>;
const cellOf = (p: V3): BlockPos => { const g = toGame4(p); return [Math.floor(g[0]), Math.floor(g[1]), Math.floor(g[2])]; };
const onWallTopWool = (feet: V3) => { const g = toGame4(feet); return Math.abs(g[1] + 45) < 0.3 && g[0] > -866 && g[0] < -849 && [209, 211, 212].includes(Math.floor(g[2])); };
const steppingOnWool = (feet: V3, story: number, wool: WoolAt) => {
  const g = toGame4(feet);
  return wool(story).has(key([Math.floor(g[0]), Math.floor(g[1] - 0.05), Math.floor(g[2])])) || onWallTopWool(feet);
};
/** 放着的羊毛一格：从 from 到 until（故事秒，until 是被踢碎、炸飞的时刻） */
export type WoolSpan = { cell: BlockPos; from: number; until: number };
/** 一段戏的 wool、woolGone（动作秒）换成故事秒的 WoolSpan，接在 before（前几段的）后面；woolGone 只认已经放着的那格 */
export const woolSpans = (seg: SegKey, stops: readonly HitStop[], wool: readonly { t: number; cell: BlockPos }[], gone: readonly { t: number; cell: BlockPos }[], before: readonly WoolSpan[] = []): WoolSpan[] => {
  const s0 = storyAt(seg, 0);
  const out = before.map((w) => ({ ...w }));
  for (const w of wool) out.push({ cell: w.cell, from: s0 + screenTime(w.t, stops), until: Infinity });
  for (const g of gone) {
    const t = s0 + screenTime(g.t, stops);
    const hit = out.filter((w) => key(w.cell) === key(g.cell) && w.from <= t && w.until > t);
    for (const w of hit) w.until = t;
  }
  return out;
};
export const woolAtOf = (spans: readonly WoolSpan[]): WoolAt => {
  const cache = new Map<number, Set<string>>();
  return (story) => {
    const k = Math.round(story * 60);
    let set = cache.get(k);
    if (!set) {
      set = new Set(spans.filter((w) => w.from <= story && story < w.until).map((w) => key(w.cell)));
      cache.set(k, set);
    }
    return set;
  };
};
/** 振动线挡没挡：源格心到收的格心六条稍微错开的线，每条都穿过一格羊毛才算挡（收的那一格不算，同 起/原版.ts） */
const occluded = (from: BlockPos, to: BlockPos, cells: ReadonlySet<string>) => {
  if (!cells.size) return false;
  const A = from.map((v) => v + 0.5), B = to.map((v) => v + 0.5);
  const offs = [[1e-5, 0, 0], [-1e-5, 0, 0], [0, 1e-5, 0], [0, -1e-5, 0], [0, 0, 1e-5], [0, 0, -1e-5]];
  const toKey = key(to);
  return offs.every((o) => {
    let last = '';
    for (let i = 0; i <= 400; i++) {
      const c = [0, 1, 2].map((j) => Math.floor(A[j] + o[j] + ((B[j] - A[j] - o[j]) * i) / 400)) as BlockPos;
      const k = key(c);
      if (k === last || k === toKey) continue;
      last = k;
      if (cells.has(k)) return true;
    }
    return false;
  });
};

/** 照原版把一串动静换成感测体亮、尖啸体叫（按故事秒）。state 是上一段算完的；wool 给这一刻放着的羊毛 */
export const runVibrations = (sources: readonly VibSource[], state: VibState, wool: WoolAt = () => new Set()) => {
  const sensorFree: Record<string, number> = { ...state.sensorFree };
  const shriekerFree: Record<string, number> = { ...state.shriekerFree };
  let { cooldownUntil, warning } = state;
  const fires: SensorFire[] = [];
  for (const s of [...sources].sort((a, b) => a.story - b.story)) {
    if (s.onBlock && steppingOnWool(s.at, s.story, wool)) continue;
    const from = cellOf(s.at);
    for (const sensor of SENSORS) {
      if (!hears(s.at, sensor) || (sensorFree[key(sensor)] ?? -1e9) > s.story || occluded(from, sensor, wool(s.story))) continue;
      const on = s.story + Math.floor(dist3(s.at, cellMid(sensor))) * TICK;
      sensorFree[key(sensor)] = on + SENSOR_BUSY;
      fires.push({ story: on, sensor, source: s.at, byPlayer: s.byPlayer, what: s.what });
    }
  }
  fires.sort((a, b) => a.story - b.story);
  // 触须咔嗒传到尖啸体：按到的先后排
  const arrivals = fires
    .flatMap((f) => Object.values(SHRIEKERS).map((shrieker) => ({ f, shrieker, d: dist3(cellMid(f.sensor), cellMid(shrieker)) })))
    .filter((x) => x.f.byPlayer && hears(cellMid(x.f.sensor), x.shrieker) && !occluded(x.f.sensor, x.shrieker, wool(x.f.story)))
    .map((x) => ({ ...x, story: x.f.story + Math.floor(x.d) * TICK }))
    .sort((a, b) => a.story - b.story);
  const shrieks: ShriekFire[] = [];
  for (const a of arrivals) {
    if (a.story < cooldownUntil || (shriekerFree[key(a.shrieker)] ?? -1e9) > a.story) continue;
    warning += 1;
    cooldownUntil = a.story + WARN_COOLDOWN;
    shriekerFree[key(a.shrieker)] = a.story + SHRIEK_SEC;
    shrieks.push({ story: a.story, shrieker: a.shrieker, warning, what: a.f.what });
  }
  return { fires, shrieks, state: { sensorFree, shriekerFree, cooldownUntil, warning } as VibState };
};

/** 一段的动静（动作秒）→ 这一段的 pulses、shrieks（动作秒），连同接着往下算的状态 */
export const segmentVibrations = (seg: SegKey, stops: readonly HitStop[], sources: readonly (Omit<VibSource, 'story'> & { t: number })[], state: VibState, wool?: WoolAt) => {
  const s0 = storyAt(seg, 0);
  const out = runVibrations(
    sources.map((s) => ({ story: s0 + screenTime(s.t, stops), at: s.at, byPlayer: s.byPlayer, what: s.what, onBlock: s.onBlock })),
    state,
    wool,
  );
  const toA = (story: number) => actionTime(story - s0, stops);
  const pulses: PulseDef[] = out.fires.map((f) => ({ t: toA(f.story), sensor: f.sensor, source: f.source }));
  const shrieks: ShriekDef[] = out.shrieks.map((s) => ({ t: toA(s.story), shrieker: s.shrieker, warning: s.warning }));
  return { pulses, shrieks, fires: out.fires, shriekStories: out.shrieks, state: out.state };
};

// ---------- 位置 ----------
/** 场子地面：方块 y −52 一层，脚底 −51；放在地上的羊毛条目是 [x, −51, z]，站上去脚底 −50 */
export const FLOOR_FEET = -51;
/** 脚底（场景）正下方那一格的羊毛条目（脚底在 floorY + 1 上） */
export const woolUnder = (feet: V3, floorY = FLOOR_FEET): BlockPos => {
  const [x, , z] = [feet[0] - 720, 0, 240 - feet[1]];
  return [Math.floor(x), floorY, Math.floor(z)];
};
/** 羊毛条目上站着的脚底（格中心） */
export const onWool = (w: BlockPos): V3 => feetOnWool(w);
/** 游戏坐标的脚底（x、z 格中心任意）→ 场景 */
export const feetAt = (x: number, y: number, z: number): V3 => G4(x, y, z);

/** 冲刺：两三帧加到全速、到位急刹（关键帧.ts 的 dashProgress），直线 */
export const dash = (p0: V3, p1: V3, t0: number, t1: number): MoveSeg => ({ t0, t1, at: (t) => lerpV(p0, p1, dashProgress(Math.min(1, Math.max(0, (t - t0) / (t1 - t0))))) as V3 });
/** 匀减速滑行（铲地、撞上前减速）：t0 速度 v0，到 t1 刚好走完 p0→p1，末速度 v1 */
export const slide = (p0: V3, p1: V3, t0: number, t1: number, v0: number, v1: number): MoveSeg & { speedAt: (t: number) => number } => {
  const T = t1 - t0;
  const D = dist3(p0, p1);
  // 末速度给定时按二次曲线：s(τ) = v0 τ + (3D/T² − 2v0/T − v1/T) τ² + (v0/T² + v1/T² − 2D/T³) τ³（端点位置、速度都对上）
  const a2 = (3 * D) / (T * T) - (2 * v0) / T - v1 / T;
  const a3 = (v0 + v1) / (T * T) - (2 * D) / (T * T * T);
  const s = (tau: number) => v0 * tau + a2 * tau * tau + a3 * tau * tau * tau;
  return {
    t0, t1,
    at: (t) => lerpV(p0, p1, Math.min(1, Math.max(0, s(Math.min(T, Math.max(0, t - t0))) / D))) as V3,
    speedAt: (t) => {
      const tau = Math.min(T, Math.max(0, t - t0));
      return v0 + 2 * a2 * tau + 3 * a3 * tau * tau;
    },
  };
};

/** 一串羊毛上的跳：从 start 起，依次落到 cells 上；每一跳 flight 秒、落地停 contact 秒；apex 每跳高出多少。羊毛在落脚前 woolLead 秒冒出来 */
export type Bound = { t0: number; t1: number; from: V3; to: V3; cell: BlockPos; seg: MoveSeg };
export const boundChain = (start: V3, cells: readonly BlockPos[], t0: number, flight: number, contact: number, apex = 0.45, woolLead = 0.07) => {
  const bounds: Bound[] = [];
  let p = start;
  let t = t0;
  for (const cell of cells) {
    const to = onWool(cell);
    const seg = arcMoveTimed(p, to, t, t + flight, apex);
    bounds.push({ t0: t, t1: t + flight, from: p, to, cell, seg });
    p = to;
    t += flight + contact;
  }
  const segs: MoveSeg[] = bounds.map((b) => b.seg);
  const wool = bounds.map((b) => ({ t: b.t1 - woolLead, cell: b.cell }));
  return { bounds, segs, wool, end: bounds.length ? bounds[bounds.length - 1].t1 : t0, endAt: p };
};
/** t 落在第几跳里、跳到几成（不在跳里 = 落着地，给 −1） */
export const boundPhase = (bounds: readonly Bound[], t: number) => {
  for (let i = 0; i < bounds.length; i++) if (t >= bounds[i].t0 && t < bounds[i].t1) return { i, u: (t - bounds[i].t0) / (bounds[i].t1 - bounds[i].t0) };
  return { i: -1, u: 0 };
};

/** 一条带时刻的折线路径（Catmull-Rom 过每个点），给投射物、恼鬼的占位飞行用；返回位置和速度 */
export const timedSpline = (pts: readonly { t: number; p: V3 }[]) => {
  const n = pts.length;
  const at = (t: number): V3 => {
    if (t <= pts[0].t) return pts[0].p;
    if (t >= pts[n - 1].t) return pts[n - 1].p;
    let i = 0;
    while (i < n - 2 && t > pts[i + 1].t) i++;
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(n - 1, i + 2)];
    const u = (t - p1.t) / (p2.t - p1.t);
    // 非均匀时刻的 Catmull-Rom：切线按相邻两段的时长归一
    const tan = (a: typeof p0, b: typeof p0, c: typeof p0) => {
      const dt = c.t - a.t || 1;
      return [(c.p[0] - a.p[0]) / dt, (c.p[1] - a.p[1]) / dt, (c.p[2] - a.p[2]) / dt] as V3;
    };
    const m1 = tan(p0, p1, p2);
    const m2 = tan(p1, p2, p3);
    const h = p2.t - p1.t;
    const u2 = u * u, u3 = u2 * u;
    const h00 = 2 * u3 - 3 * u2 + 1, h10 = u3 - 2 * u2 + u, h01 = -2 * u3 + 3 * u2, h11 = u3 - u2;
    return [0, 1, 2].map((k) => h00 * p1.p[k] + h10 * h * m1[k] + h01 * p2.p[k] + h11 * h * m2[k]) as V3;
  };
  const vel = (t: number): V3 => {
    const a = at(t - 1 / 240), b = at(t + 1 / 240);
    return [(b[0] - a[0]) * 120, (b[1] - a[1]) * 120, (b[2] - a[2]) * 120];
  };
  return { at, vel, t0: pts[0].t, t1: pts[n - 1].t };
};

/** 编排好时刻的一条炮弹路线按 追踪弹道.ts 的 HomingPath 格式采样（1/480 秒一步），给 Beat.homingMortars 画、给 cutShell 劈：
 *  用在弹道得跟人物动作卡死的地方（6-拆恼鬼 墙跑、劈第三发、第三声的落点）；flyHoming 积出来的落点、时刻跟着导引参数走，卡不住 */
export const scriptedHomingPath = (path: { at: (t: number) => V3; vel: (t: number) => V3 }, t0: number, t1: number, end: HomingEndKind, seed: number): HomingPath => {
  const stepSec = 1 / 480;
  const n = Math.max(0, Math.ceil((t1 - t0) / stepSec - 1e-9) - 1); // 第 n 个还在 t1 前，最后补 t1 那一个
  const samples = Array.from({ length: n + 1 }, (_, i) => ({ p: path.at(t0 + i * stepSec), v: path.vel(t0 + i * stepSec) }));
  samples.push({ p: path.at(t1), v: path.vel(t1) });
  const v1 = path.vel(t1);
  return { launchSec: t0, stepSec, samples, end: { kind: end, sec: t1, at: path.at(t1), vel: v1 }, closest: { sec: t1, dist: 0 }, seed, speed: Math.hypot(v1[0], v1[1], v1[2]) };
};

/** 脚贴地的程度（FigurePose.ground）：在空中 0，落地后、起跳前 ramp 秒里缓过去（落地那一帧髋不一下掉下去）。
 *  关键帧里写了 ground 0 的（跳、翻）会被 poseTrack 一直带到下一个写了 ground 的键，连站着的时候也是 0、弯着腿悬在地上：站在地上的人一律拿它盖 */
export const groundBlend = (a: number, inAir: (t: number) => boolean, ramp = 0.06): number => {
  if (inAir(a)) return 0;
  for (let i = 1; i <= 6; i++) {
    const d = (ramp * i) / 6;
    if (inAir(a - d) || inAir(a + d)) return smoothstep01(d / ramp);
  }
  return 1;
};

// ---------- 朝向、拉弓瞄人（6-迫击炮、6-第四声 共用一套，段缝接得上） ----------
/** 朝向直接对着看点会一帧跳：每帧往目标追 k（确定性：从 0.3 秒前按固定步长往回积；目标 0.3 秒不动就正好落在它上面） */
export const smoothYaw = (raw: (t: number) => number, t: number, k = 0.25) => {
  let y = raw(t - 0.3);
  for (let i = 1; i <= 18; i++) y = lerp(y, nearAngle(y, raw(t - 0.3 + i / 60)), k);
  return y;
};
/** 跟着一个点瞄：每帧往 raw 追 k（确定性：从 0.3 秒前按固定步长往回积；目标 0.3 秒不动就正好落在它上面） */
export const trackPoint = (raw: (t: number) => V3, t: number, k = 0.2): V3 => {
  let p = raw(t - 0.3);
  for (let i = 1; i <= 18; i++) p = lerpV(p, raw(t - 0.3 + i / 60), k) as V3;
  return p;
};
/** 弓的俯仰：从肩（脚底往上 1.24）看 aim */
export const bowPitchTo = (feet: V3, aim: V3) => (Math.atan2(aim[2] - feet[2] - 1.24, Math.hypot(aim[0] - feet[0], aim[1] - feet[1])) * 180) / Math.PI;
/** 站在 feet 拉弓瞄 aim：朝向、俯仰、箭尖（风矢.ts 的 bowTip）、箭往哪飞（箭尖 → aim） */
export const bowAimAt = (feet: V3, aim: V3) => {
  const yaw = yawFromTo(feet, aim);
  const pitch = bowPitchTo(feet, aim);
  const tip = bowTip(feet, yaw, pitch);
  return { yaw, pitch, tip, dir: norm3(sub3(aim, tip)) };
};
