// 挨打的人怎么飞（纯模块）：被打飞（初速度按强度 10～40 米/秒、带仰角）、腾空翻滚、落地弹起、贴地滑行、撞墙（撞得穿就穿过去接着飞，撞不穿就贴墙滑下）。
// 只给身体中心（质心）的位移、绕翻滚轴转的角度和这些事件的时刻；挨打的姿势（四肢、躯干怎么摆）由「人物动作」那一路给。
// 事件给别的路接：wallHit（墙面上的接触点、墙的法线、速度、撞不撞得穿）交给「爆炸环境」那一路碎墙，wallExit 是从墙另一面出来的地方；slide 一段给铲出的火星、尘、擦痕（slideFx）。
// 强者撞墙不绕、直接撞碎穿过去（用户 12-01「对于强者，那个方块只不过是减速带罢了」），所以墙默认撞得穿，法向速度不到 breakSpeed 才贴墙滑下。
// 另：原版受伤变红照留但要短（hurtTint，默认 0.18 秒）；受击那一帧人往后一缩（flinchAt）。
// 坐标：场景坐标（Z 朝上，1 = 1 格 = 1 米）；时间：秒。每段是匀加速（空中重力、滑行摩擦、贴墙滑下的半重力），解析算，任意一秒单独算结果一样、相邻帧连续。
import type { V3 } from '../../engine/core/坐标.ts';
import { clamp, clamp01, lerp, smoothstep01 } from '../../engine/core/数学.ts';
import { serverSendParticles, type ParticleSpawn } from './原版粒子状态.ts';
import type { SparkEmitter } from './火星.ts';
import { vAdd, vCross, vDot, vLen, vMad, vNorm, vScale, vSub } from './向量.ts';

export type KnockWall = {
  /** 墙面上一点（挨打的人这一侧的表面） */
  point: V3;
  /** 墙面法线，朝挨打的人这一侧 */
  normal: V3;
  /** 墙厚（格），默认 1：穿过去从另一面出来 */
  thickness?: number;
  /** 撞得穿，默认 true */
  breakable?: boolean;
  /** 法向速度到这么快才撞得穿（米/秒），默认 8 */
  breakSpeed?: number;
  /** 墙顶高度（场景 z），默认不限 */
  top?: number;
};

export type KnockbackOptions = {
  /** 挨打那一刻 */
  sec: number;
  /** 那一刻身体中心（质心）在哪 */
  start: V3;
  /** 被打往哪边（水平分量为主） */
  dir: V3;
  /** 0.3～3，初速度 lerp(10, 40)；给了 speed 就不看它 */
  strength?: number;
  speed?: number;
  /** 起飞仰角（度），默认按强度 10～24 */
  liftDeg?: number;
  /** 翻滚角速度（圈/秒），默认按强度 0.6～2.6；正 = 往后翻（头往被打的方向） */
  spinRate?: number;
  /** 翻滚轴，默认 上 × 打击方向（往后翻） */
  spinAxis?: V3;
  /** 地面高度（场景 z） */
  ground: number;
  /** 躺着时质心离地多高，默认 0.3 */
  lieHeight?: number;
  /** 身体半径：离墙这么近算撞上，默认 0.35 */
  radius?: number;
  /** 重力（米/秒²），默认 22：比真重力大，动作片落得干脆 */
  gravity?: number;
  /** 落地竖直弹回比例，默认 0.3 */
  restitution?: number;
  /** 竖直速度到这么快才弹（米/秒），默认 4 */
  bounceSpeed?: number;
  /** 最多弹几下，默认 2 */
  maxBounces?: number;
  /** 贴地滑行的减速度（米/秒²），默认 24 */
  slideDecel?: number;
  walls?: readonly KnockWall[];
};

export type KnockPhase = 'before' | 'air' | 'slide' | 'wall' | 'rest';
export type KnockEventKind = 'launch' | 'wallHit' | 'wallExit' | 'wallSlide' | 'land' | 'bounce' | 'slide' | 'rest';
export type KnockEvent = {
  kind: KnockEventKind;
  sec: number;
  /** 身体中心；wallHit、wallExit 给的是墙面上的接触点 */
  at: V3;
  /** 那一刻的速度（米/秒） */
  speed: number;
  vel: V3;
  /** wallHit、wallExit、wallSlide：墙的法线（朝挨打的人来的那一侧） */
  normal?: V3;
  /** wallHit：撞穿了 */
  breaks?: boolean;
  /** wallHit、wallExit：第几面墙（walls 的序号） */
  wall?: number;
  /** slide：滑到哪、滑到几秒 */
  to?: V3;
  endSec?: number;
};
export type KnockState = { pos: V3; vel: V3; angle: number; axis: V3; phase: KnockPhase };

type Seg = { phase: Exclude<KnockPhase, 'before'>; t0: number; t1: number; p0: V3; v0: V3; acc: V3; a0: number; omega: number; aEnd?: number };
export type KnockbackPath = { opts: KnockbackOptions; segs: readonly Seg[]; events: readonly KnockEvent[]; axis: V3; endSec: number; at: (sec: number) => KnockState };

const EPS = 1e-6;
const posOf = (s: Seg, tau: number): V3 => vAdd(vMad(s.p0, s.v0, tau), vScale(s.acc, 0.5 * tau * tau));
const velOf = (s: Seg, tau: number): V3 => vMad(s.v0, s.acc, tau);
const angleOf = (s: Seg, tau: number): number => {
  if (s.aEnd === undefined) return s.a0 + s.omega * tau;
  const dur = Math.min(0.3, s.t1 - s.t0);
  return lerp(s.a0, s.aEnd, smoothstep01(dur > 0 ? tau / dur : 1));
};

/** c0 + c1·τ + c2·τ² = 0 的最小正根（没有给 null） */
const firstRoot = (c0: number, c1: number, c2: number): number | null => {
  if (Math.abs(c2) < 1e-9) {
    if (Math.abs(c1) < 1e-9) return null;
    const t = -c0 / c1;
    return t > EPS ? t : null;
  }
  const disc = c1 * c1 - 4 * c2 * c0;
  if (disc < 0) return null;
  const q = Math.sqrt(disc);
  const roots = [(-c1 - q) / (2 * c2), (-c1 + q) / (2 * c2)].filter((t) => t > EPS).sort((a, b) => a - b);
  return roots[0] ?? null;
};
/** 躺下的角度：离 angle 最近的 90° + k·180°（仰面或扑面躺平） */
const lieAngle = (angle: number) => Math.round((angle - Math.PI / 2) / Math.PI) * Math.PI + Math.PI / 2;

export const knockbackPath = (o: KnockbackOptions): KnockbackPath => {
  const s = o.strength ?? 1;
  const g = o.gravity ?? 22;
  const lie = o.lieHeight ?? 0.3;
  const radius = o.radius ?? 0.35;
  const e = o.restitution ?? 0.3;
  const bounceSpeed = o.bounceSpeed ?? 4;
  const maxBounces = o.maxBounces ?? 2;
  const decel = o.slideDecel ?? 24;
  const walls = o.walls ?? [];
  const k = clamp01((s - 0.3) / 2.7);
  const speed = o.speed ?? lerp(10, 40, k);
  const lift = ((o.liftDeg ?? lerp(10, 24, k)) * Math.PI) / 180;
  const flat = vNorm([o.dir[0], o.dir[1], 0], [1, 0, 0]);
  const axis = vNorm(o.spinAxis ?? vCross([0, 0, 1], flat), [0, 1, 0]);
  const omega0 = (o.spinRate ?? lerp(0.6, 2.6, k)) * Math.PI * 2;
  const v0: V3 = [flat[0] * speed * Math.cos(lift), flat[1] * speed * Math.cos(lift), speed * Math.sin(lift)];
  const gravity: V3 = [0, 0, -g];
  const segs: Seg[] = [];
  const events: KnockEvent[] = [{ kind: 'launch', sec: o.sec, at: o.start, speed, vel: v0 }];
  const broken = new Set<number>();
  const floorZ = o.ground + lie;

  // 下一次撞墙：空中、滑行都查（离墙 radius 算撞上，墙顶以上不算）
  const nextWall = (seg: Seg, maxTau: number) => {
    let best: { tau: number; i: number } | null = null;
    walls.forEach((w, i) => {
      if (broken.has(i)) return;
      const n = vNorm(w.normal);
      const d0 = vDot(vSub(seg.p0, w.point), n) - radius;
      if (d0 < -EPS) return;
      const tau = firstRoot(d0, vDot(seg.v0, n), 0.5 * vDot(seg.acc, n));
      if (tau === null || tau > maxTau) return;
      if (w.top !== undefined && posOf(seg, tau)[2] - lie > w.top) return;
      if (!best || tau < best.tau) best = { tau, i };
    });
    return best as { tau: number; i: number } | null;
  };

  const start: V3 = [o.start[0], o.start[1], Math.max(o.start[2], floorZ + 0.01)];
  let seg: Seg = { phase: 'air', t0: o.sec, t1: Infinity, p0: start, v0, acc: gravity, a0: 0, omega: omega0 };
  let bounces = 0;
  for (let guard = 0; guard < 24; guard++) {
    if (seg.phase === 'air' || seg.phase === 'wall') {
      // 弹起来那一段从地面出发（c0 = 0），firstRoot 取的是落回来的那个根
      const tGround = firstRoot(seg.p0[2] - floorZ, seg.v0[2], 0.5 * seg.acc[2]) ?? EPS;
      const wall = seg.phase === 'air' ? nextWall(seg, tGround) : null;
      if (wall) {
        const tau = wall.tau;
        const w = walls[wall.i]!;
        const n = vNorm(w.normal);
        const p = posOf(seg, tau);
        const v = velOf(seg, tau);
        const vn = -vDot(v, n);
        const contact = vMad(p, n, -radius);
        const breaks = (w.breakable ?? true) && vn >= (w.breakSpeed ?? 8);
        segs.push({ ...seg, t1: seg.t0 + tau });
        const t = seg.t0 + tau;
        events.push({ kind: 'wallHit', sec: t, at: contact, speed: vLen(v), vel: v, normal: n, breaks, wall: wall.i });
        if (breaks) {
          // 撞穿：丢掉三成速度接着飞，从另一面出来那一刻记 wallExit
          broken.add(wall.i);
          const v2 = vScale(v, 0.7);
          const thick = w.thickness ?? 1;
          const exitTau = (thick + 2 * radius) / Math.max(1, -vDot(v2, n));
          const next: Seg = { phase: 'air', t0: t, t1: Infinity, p0: p, v0: v2, acc: gravity, a0: angleOf(seg, tau), omega: seg.omega * 1.1 };
          const pe = posOf(next, exitTau);
          if (seg.p0[2] > floorZ - EPS && pe[2] > floorZ) events.push({ kind: 'wallExit', sec: t + exitTau, at: vMad(pe, n, radius), speed: vLen(velOf(next, exitTau)), vel: velOf(next, exitTau), normal: n, wall: wall.i });
          seg = next;
        } else {
          // 撞不穿：法向速度没了、切向剩两成，贴着墙往下滑（半重力，像被墙蹭着）
          const vt = vSub(v, vScale(n, vDot(v, n)));
          const p2 = vMad(contact, n, radius);
          events.push({ kind: 'wallSlide', sec: t, at: p2, speed: vLen(vt), vel: vt, normal: n, wall: wall.i });
          seg = { phase: 'wall', t0: t, t1: Infinity, p0: p2, v0: [vt[0] * 0.2, vt[1] * 0.2, Math.min(0, vt[2]) * 0.3], acc: [0, 0, -g * 0.55], a0: angleOf(seg, tau), omega: seg.omega * 0.2 };
        }
        continue;
      }
      // 落地
      const tau = tGround;
      const p = posOf(seg, tau);
      p[2] = floorZ;
      const v = velOf(seg, tau);
      const t = seg.t0 + tau;
      const a = angleOf(seg, tau);
      segs.push({ ...seg, t1: t });
      events.push({ kind: 'land', sec: t, at: p, speed: vLen(v), vel: v });
      if (seg.phase === 'air' && -v[2] > bounceSpeed && bounces < maxBounces) {
        bounces++;
        const vb: V3 = [v[0] * 0.72, v[1] * 0.72, -v[2] * e];
        events.push({ kind: 'bounce', sec: t, at: p, speed: vLen(vb), vel: vb });
        seg = { phase: 'air', t0: t, t1: Infinity, p0: p, v0: vb, acc: gravity, a0: a, omega: seg.omega * 0.45 };
        continue;
      }
      const vh: V3 = [v[0], v[1], 0];
      const sp = vLen(vh);
      if (sp < 0.4) {
        seg = { phase: 'rest', t0: t, t1: Infinity, p0: p, v0: [0, 0, 0], acc: [0, 0, 0], a0: a, omega: 0, aEnd: lieAngle(a) };
        events.push({ kind: 'rest', sec: t, at: p, speed: 0, vel: [0, 0, 0] });
        break;
      }
      const dirH = vScale(vh, 1 / sp);
      const dur = sp / decel;
      seg = { phase: 'slide', t0: t, t1: t + dur, p0: p, v0: vh, acc: vScale(dirH, -decel), a0: a, omega: 0, aEnd: lieAngle(a) };
      continue;
    }
    if (seg.phase === 'slide') {
      const dur = seg.t1 - seg.t0;
      const wall = nextWall(seg, dur);
      const tau = wall ? wall.tau : dur;
      const p = posOf(seg, tau);
      const t = seg.t0 + tau;
      events.push({ kind: 'slide', sec: seg.t0, at: seg.p0, speed: vLen(seg.v0), vel: seg.v0, to: p, endSec: t });
      segs.push({ ...seg, t1: t });
      if (wall) {
        const w = walls[wall.i]!;
        const n = vNorm(w.normal);
        const v = velOf(seg, tau);
        events.push({ kind: 'wallHit', sec: t, at: vMad(p, n, -radius), speed: vLen(v), vel: v, normal: n, breaks: false, wall: wall.i });
      }
      const a = angleOf(seg, tau);
      seg = { phase: 'rest', t0: t, t1: Infinity, p0: p, v0: [0, 0, 0], acc: [0, 0, 0], a0: a, omega: 0, aEnd: seg.aEnd };
      events.push({ kind: 'rest', sec: t, at: p, speed: 0, vel: [0, 0, 0] });
      break;
    }
    break;
  }
  if (seg.phase === 'rest') segs.push(seg);
  const endSec = segs[segs.length - 1]!.t0;

  const at = (sec: number): KnockState => {
    if (sec < o.sec) return { pos: o.start, vel: [0, 0, 0], angle: 0, axis, phase: 'before' };
    let cur = segs[0]!;
    for (const x of segs) if (x.t0 <= sec) cur = x;
    const tau = Math.min(sec, cur.t1) - cur.t0;
    if (cur.phase === 'rest') return { pos: cur.p0, vel: [0, 0, 0], angle: angleOf(cur, sec - cur.t0), axis, phase: 'rest' };
    return { pos: posOf(cur, tau), vel: velOf(cur, tau), angle: angleOf(cur, tau), axis, phase: cur.phase };
  };
  return { opts: o, segs, events, axis, endSec, at };
};

/** 绕质心转的四元数 [x, y, z, w]（轴 axis、角 angle）：画的时候 group 放在 pos、套这个转动，里面的 Figure（脚底原点）往下挪站直时质心的高度 */
export const knockQuaternion = (st: KnockState): [number, number, number, number] => {
  const h = st.angle / 2;
  const sn = Math.sin(h);
  return [st.axis[0] * sn, st.axis[1] * sn, st.axis[2] * sn, Math.cos(h)];
};

/** 滑行那几段：铲出的火星（贴地往后上方溅，沿滑行路线匀减速地撒）、扬起的 poof 尘、地上一道擦痕（从起点长到当前位置） */
export type SlideFx = { sparks: SparkEmitter[]; dust: ParticleSpawn[]; marks: { from: V3; to: V3; sec: number; endSec: number }[] };
export const slideFx = (path: KnockbackPath, seed = 1, sparksPerMeter = 26): SlideFx => {
  const g = path.opts.ground;
  const out: SlideFx = { sparks: [], dust: [], marks: [] };
  path.events.forEach((ev, i) => {
    if (ev.kind !== 'slide' || !ev.to || ev.endSec === undefined) return;
    const from: V3 = [ev.at[0], ev.at[1], g + 0.02];
    const to: V3 = [ev.to[0], ev.to[1], g + 0.02];
    const len = vLen(vSub(to, from));
    if (len < 0.05) return;
    const back = vNorm(vSub(from, to));
    out.sparks.push({
      sec: ev.sec,
      at: from,
      to,
      emitSec: ev.endSec - ev.sec,
      emitPath: 'decel',
      count: Math.round(clamp(len * sparksPerMeter, 8, 260)),
      dir: vNorm(vMad(back, [0, 0, 1], 0.7)),
      spread: 38,
      speed: [2, 3 + ev.speed * 0.45],
      drag: 4,
      gravity: 16,
      ground: g,
      bounce: 0.3,
      life: [0.15, 0.4],
      ember: [0.2, 0.5],
      width: 0.011,
      heat: 0.92,
      seed: seed * 101 + i,
    });
    // 尘：每 0.8 格一小团，人滑到那里的那一刻冒（匀减速：走过 x 用时 (v − √(v² − 2ax)) / a）
    const v = ev.speed;
    const a = path.opts.slideDecel ?? 24;
    for (let x = 0, j = 0; x < len; x += 0.8, j++) {
      const t = ev.sec + (v - Math.sqrt(Math.max(0, v * v - 2 * a * x))) / a;
      out.dust.push(...serverSendParticles('poof', t * 20, vMad(from, vScale(back, -1), x), 2, [0.25, 0.25, 0.06], 0.03, seed * 997 + i * 31 + j));
    }
    out.marks.push({ from, to, sec: ev.sec, endSec: ev.endSec });
  });
  return out;
};

/** 擦痕这一刻画到哪：from → 当前（按匀减速的位置），长完以后留着、holdSec 后淡掉 */
export const scrapeMarksAt = (fx: SlideFx, sec: number, holdSec = 4): { from: V3; to: V3; alpha: number }[] =>
  fx.marks.flatMap((m) => {
    if (sec < m.sec) return [];
    const u = clamp01((sec - m.sec) / Math.max(1e-6, m.endSec - m.sec));
    const k = 1 - (1 - u) ** 2;
    const alpha = clamp01(1 - (sec - m.endSec - holdSec) / 1.5);
    return alpha > 0 ? [{ from: m.from, to: vAdd(m.from, vScale(vSub(m.to, m.from), k)), alpha }] : [];
  });

/** 原版受伤变红：照留，但只红 durationSec（默认 0.18 秒，原版是 0.5 秒，打斗里太长） */
export const HURT_TINT_SEC = 0.18;
export const hurtTint = (hitSec: number, sec: number, durationSec = HURT_TINT_SEC) => sec >= hitSec - EPS && sec < hitSec + durationSec;

/** 受击那一帧往后一缩：打中那一帧就缩到底（往打击方向退 0.12 格 × k、上身后仰 12° × k、压扁 4%），之后 0.08 秒的时间常数弹回；姿势那一路把它叠在自己的姿势上 */
export type Flinch = { offset: V3; pitchDeg: number; squash: number };
export const flinchAt = (hitSec: number, sec: number, dir: V3, k = 1): Flinch => {
  const tau = sec - hitSec;
  if (tau < -EPS) return { offset: [0, 0, 0], pitchDeg: 0, squash: 1 };
  const w = tau < 1 / 60 ? 1 : Math.exp(-(tau - 1 / 60) / 0.08);
  const flat = vNorm([dir[0], dir[1], 0], [1, 0, 0]);
  return { offset: vScale(flat, 0.12 * k * w), pitchDeg: 12 * k * w, squash: 1 - 0.04 * k * w };
};
