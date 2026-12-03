// 监守者重步疾冲（纯模块）：15～20 米/秒，身子前压、两臂大摆、每一步落地有重量、脚踩在地上不滑（用户 12-02「移动方式还是竞走？」；原版走路放快了很滑稽，跑的周期重做）；
// 肩撞冲撞（压低肩头撞穿墙，路上的方块当减速带，用户 12-01「直接撞碎方块」）也走这里：shoulder 段换上身姿势，bumps 是撞上东西那一下（减速、上身一震）。
// 硬腿（原版没有膝）、方块脚（脚底 6×6 像素）：脚着地时是方块的一条棱压在地上——先脚跟那条棱（腿往前斜），腿转到竖直时脚底放平，再换脚尖那条棱（腿往后斜），
// 像轮子一样滚过去，压着地的那条棱不动（脚和地面相对静止）。腿角由根走到哪算出来，根的高度 = 髋到压地那条棱的高；
// 两步之间腾空，根走抛物线（风格化重力 gravity，默认 40 格/秒²，比真重力快，落得狠才显重）；摆着的那条腿在另一只脚着地那几帧剪刀式交过竖直，
// 还擦地时把那条腿缩一点（scale，最多 15%）。全速一步约 5.5 米、每秒 3.3 步、着地约 3 帧；落地那一下上身往下砸（多弓 9°、头点一下、触须往下甩）再弹回。
// 收尾：stop 'run' 跑到路尽头还是全速（接跳扑、肩撞）；'skid' 最后一步两脚一起落地、往前滑停（出 land、skid 事件），再把后脚收上来站定。
import type { V3 } from '../../engine/core/坐标.ts';
import { clamp, clamp01, hermite, lerp, lerpV, smoothstep01 } from '../../engine/core/数学.ts';
import { legDepth, stanceAngle, WARDEN_FOOT, WARDEN_LEG, wardenPartMatrices, wardenPointOn, type WardenLayer, type WardenPlacement } from './监守者骨架.ts';
import { add3, angleDiff, forwardOf, lerpLayers, pulse, rightOf, sumLayers, type WardenEvent, type WardenMove, type WardenMoveFrame } from './监守者动作.ts';

export type SprintOptions = {
  /** 地面上的折线（场景坐标，z = 那一点的地面高）：根沿着走，朝向跟着切线（拐角前后 0.8 格里转过去） */
  path: readonly V3[];
  /** 起跑（先蓄 windupSec，再蹬出去） */
  startSec: number;
  /** 全速（格/秒），默认 18 */
  speed?: number;
  /** 从 0 加到全速几秒，默认 0.4 */
  accelSec?: number;
  /** 起跑前压身蓄势几秒，默认 0.1 */
  windupSec?: number;
  /** 'run' 跑到尽头还是全速；'skid' 最后两脚落地滑停。默认 'run' */
  stop?: 'run' | 'skid';
  /** 全速时每秒几步，默认 3.3 */
  cadence?: number;
  /** 全速时身子前压几度，默认 32 */
  lean?: number;
  /** 手臂前后摆幅（度），默认 62 */
  armSwing?: number;
  /** 腾空的重力（格/秒²），默认 40 */
  gravity?: number;
  /** 脚着地时腿往前伸几度、蹬离时往后几度，默认 34、22 */
  contactDeg?: number;
  toeOffDeg?: number;
  firstFoot?: 'right' | 'left';
  /** 头一直盯着这一点（只扭头，最多 ±50°） */
  lookAt?: V3;
  /** 肩撞姿势：from～to 秒压低肩头（side 默认右肩在前），前后各 0.15 秒过渡 */
  shoulder?: { from: number; to?: number; side?: 'right' | 'left' };
  /** 撞上东西：sec 那一刻速度掉 slow（默认 0.35）、dur 秒（默认 0.18）恢复，上身一震，出 ram 事件 */
  bumps?: readonly { sec: number; slow?: number; dur?: number; force?: number }[];
};

type Foot = 'right' | 'left';
type Stance = { foot: Foot; d: number; tc: number; to: number; phiC: number; phiO: number };
type Key = { t: number; v: number; w: number };
const other = (f: Foot): Foot => (f === 'right' ? 'left' : 'right');
const RAD = Math.PI / 180;
const L = WARDEN_LEG;
const { lift: FOOT_LIFT, side: SOLE_SIDE, half: HALF, rr: RR, alpha: ALPHA } = WARDEN_FOOT;

/** 镜像一层（左右部件对调，绕竖轴、前后轴的转角取反） */
export const mirrorLayer = (layer: WardenLayer): WardenLayer => {
  const swap = (n: string) => (n.startsWith('right_') ? n.replace('right_', 'left_') : n.startsWith('left_') ? n.replace('left_', 'right_') : n);
  const out: Record<string, unknown> = {};
  for (const [name, d] of Object.entries(layer)) {
    if (!d) continue;
    out[swap(name)] = {
      ...(d.rot ? { rot: [d.rot[0], -d.rot[1], -d.rot[2]] } : {}),
      ...(d.pos ? { pos: [-d.pos[0], d.pos[1], d.pos[2]] } : {}),
      ...(d.scale ? { scale: d.scale } : {}),
    };
  }
  return out as WardenLayer;
};

/**
 * 肩撞（右肩在前）：弓 60°、身子往左拧 42° 让右肩冲前、右肩压低 16°，头扭回来盯前面、缩在右肩后面；两臂往后拖：右臂从肩头往后下、往外斜（拳在肩后 1 格），
 * 左臂往后上拖，右肩是最前面的那一点。手臂是一整根没有肘，收在胸前就伸到肩前面去了，读起来像伸手够东西，不像拿肩撞。触须往后贴。
 */
export const SHOULDER_RAM: WardenLayer = {
  body: { rot: [60, -42, -16] },
  head: { rot: [-50, 34, 12] },
  right_arm: { rot: [0, 14, 14] },
  left_arm: { rot: [22, 0, -24] },
  right_tendril: { rot: [6, 34, 2] },
  left_tendril: { rot: [6, -34, -2] },
};

// 一条腿的摆动：关键点之间按三次 Hermite（给了每点的角度和角速度）
const hermiteTrack = (keys: readonly Key[]) => (t: number) => {
  if (t <= keys[0]!.t) return keys[0]!.v;
  const last = keys[keys.length - 1]!;
  if (t >= last.t) return last.v;
  let i = 1;
  while (keys[i]!.t < t) i++;
  const a = keys[i - 1]!;
  const b = keys[i]!;
  const h = b.t - a.t;
  return hermite(a.v, a.w * h, b.v, b.w * h, (t - a.t) / h);
};

export const wardenSprint = (o: SprintOptions): WardenMove => {
  const V = o.speed ?? 18;
  const A = o.accelSec ?? 0.4;
  const W = o.windupSec ?? 0.1;
  const C = o.cadence ?? 3.3;
  const leanTop = o.lean ?? 32;
  const armAmp = o.armSwing ?? 62;
  const g = o.gravity ?? 40;
  const phiC = (o.contactDeg ?? 34) * RAD;
  const phiO = (o.toeOffDeg ?? 22) * RAD;
  const first: Foot = o.firstFoot ?? 'right';
  const tm = o.startSec + W; // 根开始动
  const reachC = RR * Math.sin(phiC - ALPHA); // 着地时脚跟棱在髋前多远
  const reachO = 2 * HALF + RR * Math.sin(phiO - ALPHA); // 蹬离时髋在脚跟棱前多远（脚尖棱在髋后）

  // ---------- 路 ----------
  const pts = o.path;
  if (pts.length < 2) throw new Error('wardenSprint：path 至少两个点');
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1]! + Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1]));
  const total = cum[cum.length - 1]!;
  const segYaw = pts.slice(1).map((p, i) => (Math.atan2(p[0] - pts[i]![0], -(p[1] - pts[i]![1])) * 180) / Math.PI);
  const segAt = (s: number) => {
    let i = 0;
    while (i < pts.length - 2 && s > cum[i + 1]!) i++;
    return i;
  };
  const pointAt = (s: number): V3 => {
    const i = segAt(s);
    const len = cum[i + 1]! - cum[i]! || 1;
    const k = (s - cum[i]!) / len; // 过了尽头沿最后一段往外推
    return lerpV(pts[i]!, pts[i + 1]!, k);
  };
  const headingAt = (s: number) => {
    const i = segAt(s);
    let yaw = segYaw[i]!;
    const R = 0.8;
    if (i > 0 && s < cum[i]! + R) yaw = segYaw[i - 1]! + angleDiff(segYaw[i - 1]!, yaw) * smoothstep01((s - (cum[i]! - R)) / (2 * R));
    else if (i < segYaw.length - 1 && s > cum[i + 1]! - R) yaw = yaw + angleDiff(yaw, segYaw[i + 1]!) * smoothstep01((s - (cum[i + 1]! - R)) / (2 * R));
    return yaw;
  };

  // ---------- 速度、走过的路（按 1/960 秒积分；时间从 tm 起） ----------
  const bumps = (o.bumps ?? []).map((b) => ({ sec: b.sec, slow: b.slow ?? 0.35, dur: b.dur ?? 0.18, force: b.force ?? 0.9 }));
  const bumpFactor = (t: number) => bumps.reduce((f, b) => f * (1 - b.slow * (t < b.sec ? 0 : Math.min(1, (t - b.sec) / 0.02) * Math.exp(-Math.max(0, t - b.sec - 0.02) / b.dur))), 1);
  const vRun = (t: number) => (t <= tm ? 0 : V * (t - tm >= A ? 1 : 1 - (1 - (t - tm) / A) ** 2) * bumpFactor(t));
  const DT = 1 / 960;
  const ts: number[] = [tm];
  const ss: number[] = [0];
  while (ss[ss.length - 1]! < total + 12) {
    const t = ts[ts.length - 1]!;
    ss.push(ss[ss.length - 1]! + 0.5 * (vRun(t) + vRun(t + DT)) * DT);
    ts.push(t + DT);
  }
  // 急停：从着地那一刻起匀减速，正好停在路尽头
  let skid: { t: number; s: number; v: number; dec: number; tEnd: number } | undefined;
  const sAt = (t: number) => {
    if (skid && t >= skid.t) {
      const u = Math.min(t - skid.t, skid.tEnd - skid.t);
      return skid.s + skid.v * u - 0.5 * skid.dec * u * u + GATHER * smoothstep01((t - tGather) / gatherSec);
    }
    if (t <= tm) return 0;
    const i = Math.min(ts.length - 2, Math.floor((t - tm) / DT));
    return lerp(ss[i]!, ss[i + 1]!, (t - ts[i]!) / DT);
  };
  const vAt = (t: number) => (skid && t >= skid.t ? Math.max(0, skid.v - skid.dec * (t - skid.t)) : vRun(t));
  const tAtS = (s: number) => {
    if (s <= 0) return tm;
    let lo = 0;
    let hi = ss.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (ss[mid]! < s) lo = mid;
      else hi = mid;
    }
    return lerp(ts[lo]!, ts[hi]!, (s - ss[lo]!) / (ss[hi]! - ss[lo]! || 1));
  };

  // ---------- 落脚 ----------
  const cadence = (v: number) => C * (0.55 + 0.45 * clamp01(v / V));
  const stepLen = (v: number) => Math.max(reachC + reachO + 0.35, v / Math.max(0.5, cadence(v)));
  const stances: Stance[] = [];
  // 起跑：两脚并着放平（脚跟棱在 −HALF，脚底中心正在根下）；蹬地脚（另一只）滚到脚尖蹬离，先迈的那只在 tm 抬起
  stances.push({ foot: first, d: -HALF, tc: -Infinity, to: tm, phiC: 0, phiO: 0 });
  stances.push({ foot: other(first), d: -HALF, tc: -Infinity, to: tAtS(-HALF + reachO), phiC: 0, phiO: phiO });
  let foot = first;
  let d = -HALF;
  // 急停：滑停在 total − GATHER，再往前收脚站到 total（前脚绕脚跟棱转回竖直，根走 GATHER）
  const GATHER = reachC + HALF;
  const runEnd = o.stop === 'skid' ? total - GATHER : total;
  while (d - reachC < runEnd) {
    const v = Math.max(vRun(tAtS(d)), vRun(tAtS(d) + 0.15));
    d += stepLen(v);
    stances.push({ foot, d, tc: tAtS(d - reachC), to: tAtS(d + reachO), phiC, phiO });
    foot = other(foot);
  }
  if (o.stop === 'skid') {
    // 最后一个落在 runEnd − 滑行距离 之前的落脚：两脚一起落地（前脚跟棱、后脚尖棱压地），从那里滑到 runEnd
    const dec = 115;
    let k = stances.length - 1;
    while (k > 2 && stances[k]!.d - reachC > runEnd - (vRun(stances[k]!.tc) ** 2) / (2 * dec)) k--;
    stances.length = k + 1;
    const land = stances[k]!;
    const sLand = land.d - reachC;
    const vL = vRun(land.tc);
    const rem = Math.max(0.3, runEnd - sLand);
    const decel = (vL * vL) / (2 * rem);
    skid = { t: land.tc, s: sLand, v: vL, dec: decel, tEnd: land.tc + vL / decel };
    land.to = Infinity;
  }
  const contacts = stances.filter((x) => x.tc > -Infinity);
  const skidLand = skid ? contacts[contacts.length - 1] : undefined;

  // ---------- 摆腿 ----------
  type Swing = { foot: Foot; t0: number; t1: number; track: (t: number) => number };
  const swings: Swing[] = [];
  // 着地脚的腿角速度（弧度/秒）：根以 v 往前走、压地的棱不动
  const legRate = (t: number, phi: number) => Math.max(0.5, vAt(t)) / (RR * Math.cos(Math.abs(phi) - ALPHA));
  for (const f of ['right', 'left'] as const) {
    const mine = stances.filter((x) => x.foot === f);
    for (let i = 0; i + 1 < mine.length; i++) {
      const a = mine[i]!;
      const b = mine[i + 1]!;
      const t0 = a.to;
      const t1 = b.tc;
      const kv = clamp01(vRun(0.5 * (t0 + t1)) / V);
      const backMax = (14 + 28 * kv) * RAD;
      const fwdMax = (40 + 16 * kv) * RAD;
      // 这段摆动中间另一只脚的那次着地
      const mid = stances.find((x) => x.foot !== f && x.tc > -Infinity && x.tc >= t0 - 1e-9 && x.tc < t1);
      const keys: Key[] = [{ t: t0, v: a.phiO, w: a.phiO ? legRate(t0, a.phiO) : 0 }];
      const clear1 = phiC + 4 * RAD;
      const clear2 = phiO + 4 * RAD;
      if (mid && mid.to < t1) {
        const om = (clear1 + clear2) / (mid.to - mid.tc);
        const tBack = t0 + 0.28 * (mid.tc - t0);
        if (tBack - t0 > 0.02 && Math.max(backMax, clear1 + 6 * RAD) > a.phiO) keys.push({ t: tBack, v: Math.max(backMax, clear1 + 6 * RAD), w: 0 });
        keys.push({ t: mid.tc, v: clear1, w: -om }, { t: mid.to, v: -clear2, w: -om });
        keys.push({ t: mid.to + 0.6 * (t1 - mid.to), v: -Math.max(fwdMax, phiC + 8 * RAD), w: 0 });
      } else if (!mid && a.tc === -Infinity && a.to === tm) {
        // 先迈的那只脚的头一下：蹬地脚踩着的时候往前甩开（根在降，得比蹬地脚转得快）
        const push = stances[1]!;
        const om = clear2 / Math.max(0.03, push.to - tm);
        keys.push({ t: push.to, v: -clear2, w: -om }, { t: push.to + 0.6 * (t1 - push.to), v: -Math.max(fwdMax, phiC + 8 * RAD), w: 0 });
      } else {
        keys.push({ t: lerp(t0, t1, 0.6), v: -Math.max(fwdMax, phiC + 8 * RAD), w: 0 });
      }
      // 急停那一步落地后腿角定住（脚底跟着根滑），落地那一刻不再往后刨
      keys.push({ t: t1, v: -b.phiC, w: b.phiC && b !== skidLand ? legRate(t1, b.phiC) : 0 });
      swings.push({ foot: f, t0, t1, track: hermiteTrack(keys) });
    }
  }
  // 急停时另一只脚：它最后一次蹬离以后摆到髋后 phiC，和落地脚同一刻落下
  if (skidLand) {
    const f = other(skidLand.foot);
    const lastOwn = [...stances].reverse().find((x) => x.foot === f)!;
    const t0 = lastOwn.to;
    const t1 = skidLand.tc;
    swings.push({
      foot: f,
      t0,
      t1,
      track: hermiteTrack([
        { t: t0, v: lastOwn.phiO, w: legRate(t0, lastOwn.phiO) },
        { t: lerp(t0, t1, 0.4), v: phiC + 14 * RAD, w: 0 },
        { t: t1, v: phiC, w: 0 },
      ]),
    });
  }
  const tSkidEnd = skid ? skid.tEnd : Infinity;
  const tGather = tSkidEnd + 0.12; // 滑停以后把后脚收上来
  const gatherSec = 0.32;

  // ---------- 某一刻：两条腿的角度、根的高度 ----------
  const legState = (t: number) => {
    const s = sAt(t);
    // planted：这只脚压在地上（着地、或急停时两脚贴地滑）；没压地的脚擦地时要缩腿
    const out: Record<Foot, { phi: number; planted?: boolean }> = { right: { phi: 0 }, left: { phi: 0 } };
    let h: number | undefined;
    for (const f of ['right', 'left'] as const) {
      const st = stances.find((x) => x.foot === f && t >= x.tc && t <= x.to);
      if (st) {
        const phi = stanceAngle(s, st.d);
        out[f] = { phi, planted: true };
        h = Math.min(h ?? Infinity, legDepth(phi) - L - FOOT_LIFT);
      } else {
        const sw = swings.find((x) => x.foot === f && t >= x.t0 && t <= x.t1);
        out[f] = { phi: sw ? sw.track(t) : 0 };
      }
    }
    if (skid && t >= skid.t) {
      // 滑：两腿定在 ±phiC（前脚跟棱、后脚尖棱压地），跟着根滑；停下以后前脚绕脚跟棱转回竖直（根走到前脚上方），后脚收上来
      const front = skidLand!.foot;
      const phiF = t < tGather ? -phiC : stanceAngle(s, runEnd + reachC);
      out[front] = { phi: phiF, planted: true };
      out[other(front)] = { phi: lerp(phiC, 0, smoothstep01((t - tGather) / (gatherSec * 0.8))), planted: t < tGather };
      h = legDepth(phiF) - L - FOOT_LIFT;
    }
    if (h === undefined) {
      // 腾空：上一次蹬离到下一次着地之间走抛物线
      const prev = stances.filter((x) => x.to <= t && x.to > -Infinity).sort((x, y) => y.to - x.to)[0];
      const next = stances.filter((x) => x.tc > t).sort((x, y) => x.tc - y.tc)[0];
      if (prev && next) {
        const F = next.tc - prev.to;
        const h0 = legDepth(prev.phiO) - L - FOOT_LIFT;
        const h1 = legDepth(-next.phiC) - L - FOOT_LIFT;
        const w = (h1 - h0 + 0.5 * g * F * F) / F;
        const u = t - prev.to;
        h = h0 + w * u - 0.5 * g * u * u;
      } else h = -FOOT_LIFT;
    }
    return { s, h, legs: out };
  };

  // 脚掌落下的那几刻（抬腿后的摆动脚不算）
  const contactTimes = contacts.map((x) => x.tc);
  const cyclePhase = (t: number) => {
    // 右脚着地 = 0，左脚着地 = π；之间按时间线性
    const base = (x: Stance) => (x.foot === 'right' ? 0 : Math.PI);
    if (!contacts.length) return 0;
    let i = 0;
    while (i < contacts.length - 1 && contacts[i + 1]!.tc <= t) i++;
    const a = contacts[i]!;
    const b = contacts[i + 1];
    const theta0 = base(contacts[0]!) + i * Math.PI;
    if (t < a.tc) {
      const span = (contacts[1]?.tc ?? a.tc + 0.3) - a.tc;
      return theta0 - (Math.PI * (a.tc - t)) / span;
    }
    const span = b ? b.tc - a.tc : (contacts[i]!.tc - (contacts[i - 1]?.tc ?? a.tc - 0.3)) || 0.3;
    return theta0 + (Math.PI * (t - a.tc)) / span;
  };

  const shoulderPose = o.shoulder?.side === 'left' ? mirrorLayer(SHOULDER_RAM) : SHOULDER_RAM;
  const shoulderW = (t: number) => {
    const sh = o.shoulder;
    if (!sh) return 0;
    return smoothstep01((t - sh.from) / 0.15) * (sh.to === undefined ? 1 : 1 - smoothstep01((t - sh.to) / 0.15));
  };

  const at = (tIn: number): WardenMoveFrame => {
    const t = Math.max(tIn, o.startSec);
    const { s, h, legs } = legState(t);
    const v = vAt(t);
    const kv = clamp01(v / V);
    const ground = pointAt(Math.min(s, total));
    const xy = pointAt(s);
    const yaw = headingAt(Math.min(s, total));
    // 上身
    const wind = smoothstep01((t - o.startSec) / Math.max(1e-3, W)) * (1 - smoothstep01((t - tm) / 0.16));
    const theta = cyclePhase(t);
    const ph = Math.cos(theta - 0.28);
    let crunch = 0;
    let nod = 0;
    let flick = 0;
    for (const tc of contactTimes) {
      if (tc > t || t - tc > 0.5) continue;
      const k = clamp01(vRun(tc) / V);
      crunch += 9 * k * pulse(t - tc, 0.022, 0.075);
      nod += 6 * k * pulse(t - tc - 0.018, 0.028, 0.085);
      flick += 20 * k * pulse(t - tc, 0.015, 0.06);
    }
    // 撞上东西：上身往前一磕、头往后甩、两臂甩开，0.1 秒的时间常数回来
    let jolt = 0;
    for (const b of bumps) jolt += 1.6 * b.force * pulse(t - b.sec, 0.016, 0.1);
    const skidK = skid ? smoothstep01((t - skid.t) / 0.12) * (1 - smoothstep01((t - tSkidEnd - 0.1) / 0.45)) : 0;
    const settle = skid ? smoothstep01((t - tSkidEnd) / 0.5) : 0;
    const kRun = kv * (1 - settle);
    const lean = lerp(10, leanTop, kRun ** 0.7) + crunch + 14 * wind - 26 * skidK;
    // 手臂挂在弓着的身子上：世界里离竖直的角度 = 身子前压 + 手臂转角（都是 x+ 往后），所以摆的中心要减掉前压
    const armC = lerp(2, -16, kRun) - lean;
    const amp = armAmp * kRun ** 0.8;
    const arms = { r: armC + amp * ph, l: armC - amp * ph };
    const skidArms = -55 * skidK; // 急停：两臂往前甩
    const look = o.lookAt ? clamp(angleDiff(yaw, Math.atan2(o.lookAt[0] - xy[0], -(o.lookAt[1] - xy[1])) * (180 / Math.PI)), -50, 50) : 0;
    const twist = 9 * kRun * ph;
    const roll = -4 * kRun * Math.cos(theta - 0.1);
    const run: WardenLayer = {
      body: { rot: [lean + 10 * jolt, twist, roll] },
      head: { rot: [-0.82 * (lean - 10) - 8 + nod - 16 * jolt + 18 * skidK, -twist + look, -roll * 0.6] },
      right_arm: { rot: [arms.r + skidArms + 8 * jolt, -6 * kRun, 9 + 7 * kRun * Math.max(0, ph) + 14 * jolt] },
      left_arm: { rot: [arms.l + skidArms + 8 * jolt, 6 * kRun, -9 - 7 * kRun * Math.max(0, -ph) - 14 * jolt] },
      right_tendril: { rot: [5 * kRun * ph, 26 * kRun, 10 - flick + 12 * jolt] },
      left_tendril: { rot: [-5 * kRun * ph, -26 * kRun, -10 + flick - 12 * jolt] },
    };
    const sw = shoulderW(t);
    // 手臂比身子先换进、晚换出（权重 sw^0.3）：身子弓着、肩低的时候手臂要是摆过竖直，拳头会擦进地里（和身子一起换时拳头擦进地 3 厘米，这样离地还有 12 厘米）
    const ram = sw > 0 ? sumLayers(shoulderPose, { body: { rot: [crunch + 10 * jolt, 0, 0] }, head: { rot: [nod - 12 * jolt, look, 0] } }) : undefined;
    const ramArms = ram ? lerpLayers(run, ram, sw ** 0.3) : undefined;
    const upper = ram && ramArms ? { ...lerpLayers(run, ram, sw), right_arm: ramArms.right_arm, left_arm: ramArms.left_arm } : run;
    // 腿：着地的照算出来的角度；摆着的脚底要擦地了就把腿缩一点
    const legLayer: WardenLayer = {};
    for (const f of ['right', 'left'] as const) {
      const phi = legs[f].phi;
      let sy = 1;
      if (!legs[f].planted) {
        // 最低那条棱不进地：13·sy·cos φ + 3·|sin φ| ≤ 髋高（像素）
        const need = ((h + FOOT_LIFT + L) * 16 - 3 * Math.abs(Math.sin(phi))) / (13 * Math.cos(phi));
        if (need < 1) sy = Math.max(0.85, need - 0.004);
      }
      legLayer[f === 'right' ? 'right_leg' : 'left_leg'] = { rot: [phi / RAD, 0, 0], ...(sy < 1 ? { scale: [1, sy, 1] as const } : {}) };
    }
    // 起跑前蓄势：两臂往后收、头压低盯前面（wind 在蹬出去以后 0.16 秒里褪掉）
    const base = wind > 0 ? sumLayers(upper, { right_arm: { rot: [30 * wind, 0, 0] }, left_arm: { rot: [30 * wind, 0, 0] }, head: { rot: [-10 * wind, 0, 0] } }) : upper;
    return {
      p: [xy[0], xy[1], ground[2] + h],
      entityYaw: yaw,
      props: { sec: tIn, layer: sumLayers(base, legLayer) },
    };
  };

  // ---------- 事件 ----------
  const soleAt = (st: Stance): V3 => {
    const yaw = headingAt(Math.min(st.d, total));
    const side = rightOf(yaw);
    const k = st.foot === 'right' ? SOLE_SIDE : -SOLE_SIDE;
    return add3(pointAt(Math.min(st.d + HALF, total + 6)), [side[0] * k, side[1] * k, 0]);
  };
  const events: WardenEvent[] = [];
  const push = stances[1]!;
  events.push({ kind: 'takeoff', sec: tm, p: soleAt(push), force: 0.6, dir: forwardOf(headingAt(0)) });
  for (const st of contacts) {
    if (st.tc > (skid ? skid.t : Infinity) + 1e-9) continue;
    if (skidLand && st === skidLand) continue;
    events.push({ kind: 'footfall', sec: st.tc, foot: st.foot, p: soleAt(st), force: 0.25 + 0.45 * clamp01(vRun(st.tc) / V), dir: forwardOf(headingAt(Math.min(st.d, total))) });
  }
  if (skid && skidLand) {
    const p0 = pointAt(skid.s);
    events.push({ kind: 'land', sec: skid.t, p: p0, force: 0.75, dir: forwardOf(headingAt(skid.s)) });
    events.push({ kind: 'skid', sec: skid.t, endSec: skid.tEnd, from: p0, to: pointAt(runEnd), force: clamp01(skid.v / V) });
  }
  for (const b of bumps) {
    const f = at(b.sec);
    const mats = wardenPartMatrices(f as WardenPlacement);
    const lead = o.shoulder?.side === 'left' ? 9 : -9;
    events.push({ kind: 'ram', sec: b.sec, p: wardenPointOn(mats, 'body', [lead, -10, -4]), dir: forwardOf(f.entityYaw), force: b.force });
  }
  const tEnd = skid ? tGather + gatherSec + 0.2 : tAtS(total);
  // 跑到尽头以后才落的那几脚不算（动作到 tEnd 就停在那一帧）
  const kept = events.filter((e) => e.sec <= tEnd + 1e-9).sort((a, b) => a.sec - b.sec);
  const keys = [
    { name: '蓄', sec: o.startSec },
    { name: '蹬', sec: tm },
    { name: '全速', sec: tm + A },
    ...contacts.filter((x) => x.tc <= tEnd).map((x, i) => ({ name: `${x.foot === 'right' ? '右' : '左'}脚${i + 1}`, sec: x.tc })),
    ...(skid ? [{ name: '滑停', sec: skid.tEnd }] : []),
  ];
  const endFrame = at(tEnd);
  return {
    name: o.shoulder ? '肩撞' : '疾冲',
    t0: o.startSec,
    t1: tEnd,
    at: (t) => at(Math.min(t, tEnd)),
    events: kept,
    keys,
    end: { p: [endFrame.p[0], endFrame.p[1], pointAt(Math.min(sAt(tEnd), total))[2]], entityYaw: endFrame.entityYaw },
  };
};

/** 疾冲的根这一刻走了多快（格/秒）：数值差分，给编排、核对列峰值速度 */
export const moveSpeedAt = (m: WardenMove, t: number, dt = 1 / 120) => {
  const a = m.at(t - dt / 2).p;
  const b = m.at(t + dt / 2).p;
  return Math.hypot(b[0] - a[0], b[1] - a[1]) / dt;
};

/** 身子中心走过的路（场景坐标、带时刻），给方块崩碎的 capsule 撞穿用（库/特效/方块崩碎计划.ts 的 CapsuleBreak.path） */
export const moveBodyPath = (m: WardenMove, from: number, to: number, step = 1 / 30) => {
  const out: { sec: number; p: V3 }[] = [];
  for (let t = from; t < to + 1e-9; t += step) {
    const f = m.at(t);
    out.push({ sec: t, p: wardenPointOn(wardenPartMatrices(f as WardenPlacement), 'body', [0, -2.5, 1.5]) });
  }
  return out;
};
