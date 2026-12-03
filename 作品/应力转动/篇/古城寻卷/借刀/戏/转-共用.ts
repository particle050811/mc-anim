// 转组（7-监守者钻出、7-借刀、7-碎盾、7-羊毛罩）共用的站位和小工具：交接点（交接.ts）换成本组的名字、监守者身上的点（钉箭、算头的位置）、
// 按速度积步频的跑步姿势、过几个点的疾跑。纯函数。
// 交接.ts 的 handoffB3 有两处脚踩进方块（刘心忠在垛口 (−865, −45, 213) 里、监守者在台阶 (−868, −51, 214) 里，交接点是拿 z 少 1 的旧站位换的），
// 本组段尾改用往南挪开的 endFix，交卷里写给主 Agent 改交接.ts。
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, lerp, rad, smoothstep01 } from '@engine/core/数学.ts';
import { runCadence, runPoseAt } from '@库/角色/跑步.ts';
import type { FigurePose } from '@库/角色/骨架姿势.ts';
import { G4 } from '../../../../地点/古城4x/古城4x坐标.ts';
import { liuHeight } from '../../../../角色/追兵姿势.ts';
import type { MoveSeg } from '../动作/关键帧.ts';
import { add3, dist3, lerpV, norm3, scale3, sub3, yawFromTo } from '../动作/关键帧.ts';
import { handoffB2, handoffB3 } from './交接.ts';
import type { BlockPos, WardenAnims } from './类型.ts';

/** 7-监守者钻出 段首（handoffB2）：三人站位、钻出点；监守者在第四声叫完 90 刻（4.5 秒）开始钻（原版 SculkShriekerBlockEntity 召唤） */
export const startB2 = {
  hp: handoffB2.huangPan,
  liu: handoffB2.liuXinzhong,
  li: handoffB2.liYing,
  liWool: [-876, -51, 212] as BlockPos,
  warden: handoffB2.wardenEmerge,
  emergeStory: handoffB2.fourthShriekStory + 4.5,
};
/** 7-碎盾 段尾：两人在北墙顶南沿，监守者在墙下。黄叛照 handoffB3；刘心忠、监守者照 handoffB3 会踩进方块，往南挪到空格（见文件头）；
 *  监守者再往南 0.5：站在 z 215.9 时手臂会扫进墙根那两格台阶 (−868～−867, −51, 214) */
export const endFix = {
  hp: handoffB3.huangPan,
  liu: G4(-864.4, -45, 214.45),
  warden: G4(-867.5, -51, 216.4),
  li: handoffB3.liYing,
};

/** 面朝 yaw（FigurePose 的约定：0 = 场景 +Y，正 = 往左转）的前方、右手方向（水平单位向量） */
export const forwardOf = (yaw: number): V3 => [-Math.sin(rad(yaw)), Math.cos(rad(yaw)), 0];
export const rightOf = (yaw: number): V3 => [Math.cos(rad(yaw)), Math.sin(rad(yaw)), 0];
export const flat = (v: V3): V3 => norm3([v[0], v[1], 0]);
/** 从 a 往 b 走 d 米（水平） */
export const toward = (a: V3, b: V3, d: number): V3 => add3(a, scale3(flat(sub3(b, a)), d));

// ---------- 监守者身上的点 ----------
// 模型（原版 WardenModel）：身子绕髋转的轴心离脚底 1.3135 格（bone 24 − body 21 像素，模型原点 1.501），身子方盒 0.81～2.13 格高、前 0.25 后 0.44；
// 脖子 2.126 格，头方盒前后各 0.31、高 1 格；肩 2.126 格、左右 0.81，胳膊 1.75 格长。画面.tsx 外面套两层：先绕竖轴转朝向，再绕 X 前栽 lean（头往前）。
export const WARDEN_BODY = { pivot: 1.3135, hip: 0.8135, neck: 2.126, faceFwd: 0.31, headH: 1.0, shoulderSide: 0.81, armLen: 1.75, backFwd: -0.44, chestFwd: 0.25, top: 3.125 };

// 原版几个动作里身子绕髋往前折的角（弧度，body 的 xRot，取自 监守者.模型.json 的 animations；正 = 往前折），给钉在身上的箭跟着折。
// 关键帧之间原版是 catmullrom，这里用平滑插值近似：箭离折轴不到 1 格，差几厘米
const BODY_PITCH_KEYS: Partial<Record<keyof WardenAnims, [number, number][]>> = {
  攻击: [[0, 0], [0.0417, -0.3927], [0.2083, 0.3927], [0.3333, 0]],
  音爆: [[0, 0], [1.0833, 0.829], [1.625, 0.9599], [1.9167, 0], [2.0, -0.5672], [2.4583, -0.5672], [2.7083, 0], [2.875, 0]],
  吼叫: [[0, 0], [1.24, -0.4363], [1.6, 0.5672], [1.84, 0.669], [2.08, 0.7151], [2.36, 0.7751], [3.0, 0.829], [4.2, 0]],
};
const keyAt = (keys: [number, number][], t: number) => {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    if (t <= keys[i][0]) return lerp(keys[i - 1][1], keys[i][1], smoothstep01((t - keys[i - 1][0]) / (keys[i][0] - keys[i - 1][0])));
  }
  return keys[keys.length - 1][1];
};
/** 这一刻几个动作叠起来身子往前折多少度（只算 BODY_PITCH_KEYS 里有的） */
export const wardenBodyPitch = (anims: WardenAnims) => {
  let r = 0;
  for (const [name, keys] of Object.entries(BODY_PITCH_KEYS) as [keyof WardenAnims, [number, number][]][]) {
    const t = anims[name];
    if (t !== undefined && t >= 0) r += keyAt(keys, t);
  }
  return (r * 180) / Math.PI;
};

/** 监守者本地的一点（side 往它右手边、fwd 往它面前、up 往上，格）在世界里的位置：先绕髋折 bodyPitch（只折髋以上），再整个前栽 lean、转朝向 faceYaw */
export const wardenPoint = (p: V3, faceYaw: number, lean: number, [side, fwd, up]: V3, bodyPitch = 0): V3 => {
  let f = fwd;
  let u = up;
  if (bodyPitch && up > WARDEN_BODY.hip) {
    const b = rad(bodyPitch);
    const h = u - WARDEN_BODY.pivot;
    f = fwd * Math.cos(b) + h * Math.sin(b);
    u = -fwd * Math.sin(b) + h * Math.cos(b) + WARDEN_BODY.pivot;
  }
  const l = rad(lean);
  const f2 = f * Math.cos(l) + u * Math.sin(l);
  const u2 = -f * Math.sin(l) + u * Math.cos(l);
  return add3(add3(add3(p, scale3(rightOf(faceYaw), side)), scale3(forwardOf(faceYaw), f2)), [0, 0, u2]);
};
/** 方向（不带平移）同上 */
export const wardenDir = (faceYaw: number, lean: number, local: V3, bodyPitch = 0): V3 => {
  const o = wardenPoint([0, 0, 0], faceYaw, lean, [0, 0, WARDEN_BODY.pivot + 0.5], bodyPitch);
  const q = wardenPoint([0, 0, 0], faceYaw, lean, add3([0, 0, WARDEN_BODY.pivot + 0.5], local), bodyPitch);
  return norm3(sub3(q, o));
};
/** 头（脸前）的大概位置：脖子绕 headPitch 低头（正 = 低头） */
export const wardenFace = (p: V3, faceYaw: number, lean: number, headPitch = 0, bodyPitch = 0): V3 => {
  const hp = rad(headPitch);
  // 头方盒中心在脖子上方 0.5、脸在前面 0.31：低头时绕脖子往前下转
  const fwd = 0.31 * Math.cos(hp) + 0.5 * Math.sin(hp);
  const up = WARDEN_BODY.neck + 0.5 * Math.cos(hp) - 0.31 * Math.sin(hp);
  return wardenPoint(p, faceYaw, lean, [0, fwd, up], bodyPitch);
};

// ---------- 跑 ----------
/**
 * 过几个点的疾跑：从 pts[0] 沿过各点的平滑曲线（均匀 Catmull-Rom）跑到最后一点，t0 起步，最快 vmax 米/秒；
 * accel 秒加到全速、brake 秒刹住（Linker：两三帧到全速，到位急刹）。返回位置段和到点时刻
 */
export const sprint = (pts: readonly V3[], t0: number, vmax: number, accel = 0.05, brake = 0.08): MoveSeg & { len: number } => {
  // 曲线采样 + 累计弧长
  const N = 240;
  const P = (i: number) => pts[Math.max(0, Math.min(pts.length - 1, i))];
  const curve = (u: number): V3 => {
    const n = pts.length - 1;
    const x = Math.min(n - 1e-9, Math.max(0, u * n));
    const i = Math.floor(x);
    const s = x - i;
    const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
    const c = (k: number) => 0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * s + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * s * s + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * s * s * s);
    return [c(0), c(1), c(2)];
  };
  const samples: V3[] = [];
  const cum: number[] = [0];
  for (let i = 0; i <= N; i++) samples.push(curve(i / N));
  for (let i = 1; i <= N; i++) cum.push(cum[i - 1] + dist3(samples[i], samples[i - 1]));
  const L = cum[N];
  // 梯形速度：加速段、匀速段、刹车段
  let v = vmax;
  if ((v * (accel + brake)) / 2 > L) v = (2 * L) / (accel + brake);
  const cruise = Math.max(0, (L - (v * (accel + brake)) / 2) / v);
  const T = accel + cruise + brake;
  const distAt = (s: number) => {
    if (s <= 0) return 0;
    if (s < accel) return (v * s * s) / (2 * accel);
    if (s < accel + cruise) return (v * accel) / 2 + v * (s - accel);
    if (s < T) {
      const r = T - s;
      return L - (v * r * r) / (2 * brake);
    }
    return L;
  };
  const at = (t: number): V3 => {
    const d = distAt(t - t0);
    let lo = 0, hi = N;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (cum[mid] <= d) lo = mid;
      else hi = mid;
    }
    const k = cum[hi] > cum[lo] ? (d - cum[lo]) / (cum[hi] - cum[lo]) : 0;
    return lerpV(samples[lo], samples[hi], k) as V3;
  };
  return { t0, t1: t0 + T, at, len: L };
};

/** 步态表：一条位置轨 at 在 [t0, t1] 里按 1/120 秒积步频（runCadence），查周期数和速度；跑步姿势用 */
export const gaitTable = (at: (t: number) => V3, t0: number, t1: number) => {
  const dt = 1 / 120;
  const n = Math.max(1, Math.ceil((t1 - t0) / dt));
  const cyc: number[] = [0];
  const spd: number[] = [];
  for (let i = 0; i <= n; i++) {
    const t = t0 + i * dt;
    const v = dist3(at(t + dt / 2), at(t - dt / 2)) / dt;
    spd.push(v);
    if (i > 0) cyc.push(cyc[i - 1] + runCadence((spd[i - 1] + v) / 2) * dt);
  }
  const look = (arr: number[], t: number) => {
    const x = Math.min(n, Math.max(0, (t - t0) / dt));
    const i = Math.min(n - 1, Math.floor(x));
    return lerp(arr[i], arr[i + 1] ?? arr[i], x - i);
  };
  return { cycles: (t: number) => look(cyc, t), speed: (t: number) => look(spd, t) };
};
/** 跑步姿势：位置按轨，朝向按跑的方向（给了 yaw 就用 yaw），步态按步态表 */
export const runningPose = (at: (t: number) => V3, gait: ReturnType<typeof gaitTable>, t: number, yaw?: number): FigurePose => {
  const p = at(t);
  const dir = sub3(at(t + 0.02), at(t - 0.02));
  const y = yaw ?? (Math.hypot(dir[0], dir[1]) > 1e-4 ? yawFromTo([0, 0, 0], dir) : 0);
  return runPoseAt(p, y, gait.cycles(t), Math.max(2, gait.speed(t)));
};

// ---------- 人的身子最低点 ----------
// 照 库/角色/骨架.tsx 的 hipMatrix 和 Figure 摆头、身子、腿的方盒（借刀/碰撞体检.ts 也这么摆），算这一刻身子最低的一点。
// 坑：骨架的髋高只按脚尖够不够得着地算，跪、深蹲时膝盖、小腿会插进地里；追兵的腿是整根（追兵.tsx），膝一弯髋就压低，整根腿插进地里。
type M3 = { r: number[]; t: V3 };
const m3 = (r: number[], t: V3 = [0, 0, 0]): M3 => ({ r, t });
const mul = (a: M3, b: M3): M3 => {
  const r: number[] = [];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) r.push(a.r[i * 3] * b.r[j] + a.r[i * 3 + 1] * b.r[3 + j] + a.r[i * 3 + 2] * b.r[6 + j]);
  const t = [0, 1, 2].map((i) => a.r[i * 3] * b.t[0] + a.r[i * 3 + 1] * b.t[1] + a.r[i * 3 + 2] * b.t[2] + a.t[i]) as V3;
  return { r, t };
};
const chain = (...ms: M3[]) => ms.reduce(mul);
const Tm = (x: number, y: number, z: number) => m3([1, 0, 0, 0, 1, 0, 0, 0, 1], [x, y, z]);
const Sm = (x: number, y: number, z: number) => m3([x, 0, 0, 0, y, 0, 0, 0, z]);
const Rx = (d: number) => { const c = Math.cos(rad(d)), s = Math.sin(rad(d)); return m3([1, 0, 0, 0, c, -s, 0, s, c]); };
const Ry = (d: number) => { const c = Math.cos(rad(d)), s = Math.sin(rad(d)); return m3([c, 0, s, 0, 1, 0, -s, 0, c]); };
const Rz = (d: number) => { const c = Math.cos(rad(d)), s = Math.sin(rad(d)); return m3([c, -s, 0, s, c, 0, 0, 0, 1]); };
const lowestOfBox = (m: M3, [x0, y0, z0, x1, y1, z1]: number[]) => {
  let low = Infinity;
  for (const x of [x0, x1]) for (const y of [y0, y1]) for (const z of [z0, z1]) low = Math.min(low, m.r[6] * x + m.r[7] * y + m.r[8] * z + m.t[2]);
  return low;
};
/** 三个人的骨架尺寸（同 借刀/碰撞体检.ts）：身高、头高、身子厚（像素）、有没有小腿 */
export const FIG = { 李樱: { height: 1.875, headH: 8, torsoD: 4, shins: true }, 黄叛: { height: 1.875, headH: 8, torsoD: 4, shins: false }, 刘心忠: { height: liuHeight, headH: 10, torsoD: 6, shins: false } } as const;
export type Who = keyof typeof FIG;
/** 这个姿势下头、身子、腿的方盒最低到哪（场景 z，米） */
export const bodyLowest = (p: FigurePose, who: Who): number => {
  const spec = FIG[who];
  const s = spec.height / 32;
  const sq = p.squash ?? 1;
  const reach = (a: number, knee: number) => 6 * Math.cos(rad(a + p.pitch)) + 6 * Math.cos(rad(a + p.pitch - knee));
  const hipH = 12 + (p.ground ?? 1) * (Math.max(3, reach(p.legR, p.kneeR ?? 0), reach(p.legL, p.kneeL ?? 0)) - 12);
  const hip = chain(Tm(p.loc[0], p.loc[1], p.loc[2]), Rz(p.yaw ?? 0), Sm(s, s, s), Tm(0, 0, hipH * sq), Rx(p.pitch), Sm(1, 1, sq), Tm(0, 0, -12));
  const chest = mul(hip, Rz(p.twist ?? 0));
  const head = chain(chest, Tm(0, 0, 24), Rz(p.headYaw), Rx(p.headPitch));
  let low = Math.min(lowestOfBox(head, [-4, -4, 0, 4, 4, spec.headH]), lowestOfBox(chest, [-4, -spec.torsoD / 2, 12, 4, spec.torsoD / 2, 24]));
  for (const [x, angle, roll, yaw, knee] of [[2, p.legR, p.legRRoll ?? 0, -(p.legRYaw ?? 0), p.kneeR ?? 0], [-2, p.legL, -(p.legLRoll ?? 0), p.legLYaw ?? 0, p.kneeL ?? 0]]) {
    const thigh = chain(hip, Tm(x, 0, 12), Rz(yaw), Ry(roll), Rx(angle));
    if (!spec.shins) {
      low = Math.min(low, lowestOfBox(thigh, [-2, -2, -12, 2, 2, 0]));
      continue;
    }
    low = Math.min(low, lowestOfBox(thigh, [-2, -2, -6, 2, 2, 0]), lowestOfBox(chain(thigh, Tm(0, 0, -6), Rx(-knee)), [-2, -2, -6, 2, 2, 0]));
  }
  return low;
};
/** 整个人上下挪到身子最低点正好在 floor + gap（腾空、贴地扑、滑、翻滚用；这些姿势 ground 是 0，体检不查脚底） */
export const settle = (p: FigurePose, who: Who, floor: number, gap = 0.02): FigurePose => ({ ...p, loc: [p.loc[0], p.loc[1], p.loc[2] + floor + gap - bodyLowest(p, who)] });
/** 身子最低点低于 floor + gap 才往上抬（腾空时贴着地飞过去的那几帧） */
export const clearFloor = (p: FigurePose, who: Who, floor: number, gap = 0.02): FigurePose => (bodyLowest(p, who) < floor + gap ? settle(p, who, floor, gap) : p);
/** 追兵（腿是整根）的姿势去掉膝：不然骨架按弯腿压低髋，整根腿插进地里 */
export const rigid = <P extends { kneeR?: number; kneeL?: number }>(p: P): P => ({ ...p, kneeR: 0, kneeL: 0 });
/** 站着的姿势（脚底 loc 在地上）跪、蹲太深时膝盖插进地：在 w∈[0,1] 里找最小的、身子最低点不低于脚底 tol 的那个（make(1) 要是安全的） */
export const kneelSafe = (make: (w: number) => FigurePose, who: Who, tol = 0.03): FigurePose => {
  const ok = (w: number) => {
    const p = make(w);
    return bodyLowest(p, who) >= p.loc[2] - tol;
  };
  if (ok(0)) return make(0);
  let lo = 0, hi = 1;
  for (let i = 0; i < 10; i++) {
    const mid = (lo + hi) / 2;
    if (ok(mid)) hi = mid;
    else lo = mid;
  }
  return make(hi);
};

/** 抖（害怕、手发抖）：几个不成倍数的正弦叠起来，幅度 amp（度），确定性 */
export const tremble = (t: number, amp: number, seed = 0) => amp * (0.6 * Math.sin(t * 57 + seed) + 0.4 * Math.sin(t * 83 + seed * 2.3));
/** 一下一下的脉冲（触须一闪一闪）：每 period 秒一次，每次从 1 衰减到 0 用 decay 秒 */
export const pulseTrain = (t: number, period: number, decay: number, phase = 0) => {
  const x = (((t - phase) % period) + period) % period;
  return Math.max(0, 1 - x / decay);
};
export const win01 = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));
