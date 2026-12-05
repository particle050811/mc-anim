// 监守者的招式和反应（纯模块）：跳扑砸地（也能只跳不砸、往后跳开）、横扫两连、单臂直拳、转身甩头、吼（原版加大）、嗅（原版）、听（歪头）、
// 挨打踉跄（中箭、被炸、被砍）、音爆的蓄力过程（用户 12-01「那个音波攻击是瞬时完成，应该也有个攻击过程」）。都从 READY 起、回 READY。
// 脚交给 poseMove 统一算：两只脚踩在地上（方块脚滚着贴地，监守者骨架.ts 的 stanceAngle），根往哪挪腿就怎么斜，迈步时抬脚，要蹲就把腿缩一点（最多三成，硬腿没有膝）。
// 姿势关键帧（layerTrack）按世界里的样子摆：手臂挂在弓着的身子上，世界里离竖直的角度 = 身子前压 + 手臂转角（arm()、见 监守者疾冲.ts 的同一条坑）。
// 关键时刻、事件的秒数都在动作的钟上（startSec 起算）；音爆的胸口随时间走 chestAt(秒)，蓄力的光、往里收的能量对准它（库/特效/监守者音爆过程.tsx 的 SonicBoomFx 的 chest）。
import type { V3 } from '../../engine/core/坐标.ts';
import { clamp, clamp01, lerp, smoothstep01 } from '../../engine/core/数学.ts';
import {
  legDepth, legScaleToReach, stanceAngle, WARDEN_FOOT, WARDEN_LEG, WARDEN_REST, wardenChestPoint, wardenPartMatrices, wardenPointOn,
  type WardenLayer, type WardenPlacement,
} from './监守者骨架.ts';
import {
  add3, angleDiff, ballistic, flatDist, forwardOf, layerTrack, numberTrack, pulse, READY, rightOf, scale3, sub3, sumLayers, wobble, yawToward,
  type LayerKey, type WardenEvent, type WardenMove, type WardenMoveFrame,
} from './监守者动作.ts';

const { lift: FOOT_LIFT, half: HALF, side: SOLE_SIDE, rr: RR, alpha: ALPHA } = WARDEN_FOOT;
const L = WARDEN_LEG;
const RAD = Math.PI / 180;
type Foot = 'right' | 'left';
type Start = { p: V3; entityYaw: number };

// ======================= 共用：姿势动作 =======================
/** 迈一步：这只脚 lift 秒抬起、land 秒落下，脚跟棱落到前后轴上 to 格（动作开始时两脚并着，脚跟棱在 −HALF，前后轴 = 开始时的朝向） */
export type Step = { foot: Foot; lift: number; land: number; to: number };
type PoseSpec = {
  name: string;
  from: Start;
  startSec: number;
  length: number;
  /** 上身（和别的要叠的）姿势层，动作内秒 τ 的函数；腿由脚算，不用写 */
  pose: (τ: number) => WardenLayer;
  /** 根沿开始时朝向往前挪几格、往右几格、往上几格（跳：> 0.004 时两脚离地，腿角定住）、下蹲（≤ 0，腿缩着够） */
  fwd?: (τ: number) => number;
  side?: (τ: number) => number;
  up?: (τ: number) => number;
  crouch?: (τ: number) => number;
  /** 朝向在开始朝向上加几度 */
  yaw?: (τ: number) => number;
  steps?: readonly Step[];
  /** 两脚跟着根滑多少（0～1，被炸往后滑出去这种）：脚底在地上一起挪，腿不跟着斜 */
  feetFollow?: number;
  /** 原版动作、触须摆、受伤变红这些；τ 不夹（开始前是负的，受伤变红这种要看它） */
  props?: (τ: number) => Partial<WardenMoveFrame['props']>;
  keys: readonly { name: string; τ: number }[];
  events?: (frameAt: (τ: number) => WardenMoveFrame) => WardenEvent[];
};

const footAt = (steps: readonly Step[], foot: Foot, τ: number) => {
  let d = -HALF;
  for (const s of steps) {
    if (s.foot !== foot) continue;
    if (τ >= s.land) d = s.to;
    else if (τ > s.lift) {
      const u = (τ - s.lift) / (s.land - s.lift);
      return { d: lerp(d, s.to, smoothstep01(u)), lift: 0.24 * Math.sin(Math.PI * u), planted: false };
    } else break;
  }
  return { d, lift: 0, planted: true };
};

/** 照 PoseSpec 拼一个动作：脚、根的高度、腿角和缩放在这里算 */
export const poseMove = (o: PoseSpec): WardenMove => {
  const steps = [...(o.steps ?? [])].sort((a, b) => a.lift - b.lift);
  const F = forwardOf(o.from.entityYaw);
  const R = rightOf(o.from.entityYaw);
  const frameAt = (τIn: number): WardenMoveFrame => {
    const τ = clamp(τIn, 0, o.length);
    const x = o.fwd?.(τ) ?? 0;
    const up = o.up?.(τ) ?? 0;
    const airborne = up > 0.004;
    const feet = { right: footAt(steps, 'right', τ), left: footAt(steps, 'left', τ) };
    if (o.feetFollow) for (const f of ['right', 'left'] as const) feet[f].d += x * o.feetFollow;
    const phi = { right: stanceAngle(x, feet.right.d), left: stanceAngle(x, feet.left.d) };
    let h = o.crouch?.(τ) ?? 0;
    for (const f of ['right', 'left'] as const) if (feet[f].planted) h = Math.min(h, legDepth(phi[f]) - L - FOOT_LIFT);
    // 离地时：根至少高到两条腿最低那条棱都不进地。取两条腿里伸得最深的，不是最斜的：腿角离 13°（脚底对角线）越近棱越低
    if (airborne) h = Math.max(h, Math.max(legDepth(phi.right), legDepth(phi.left)) - L - FOOT_LIFT - up);
    const pivot = h + FOOT_LIFT + L;
    const legs: WardenLayer = {};
    for (const f of ['right', 'left'] as const) {
      // 髋离地 pivot + up。没在迈的脚离地时够不着地、伸直；迈着步蹬离的脚照样往抬脚的高度缩，落地那一刻腿不跳
      const sy = clamp(legScaleToReach(phi[f], pivot + up - feet[f].lift), 0.7, 1);
      legs[f === 'right' ? 'right_leg' : 'left_leg'] = { rot: [phi[f] / RAD, 0, 0], ...(sy < 0.9995 ? { scale: [1, sy, 1] as const } : {}) };
    }
    const side = o.side?.(τ) ?? 0;
    const p = add3(add3(o.from.p, add3(scale3(F, x), scale3(R, side))), [0, 0, h + up]);
    return { p, entityYaw: o.from.entityYaw + (o.yaw?.(τ) ?? 0), props: { sec: o.startSec + τ, ...o.props?.(τIn), layer: sumLayers(o.pose(τ), legs) } };
  };
  const at = (t: number) => {
    const f = frameAt(t - o.startSec);
    return { ...f, props: { ...f.props, sec: t } };
  };
  const endF = frameAt(o.length);
  const endGround = add3(o.from.p, add3(scale3(F, o.fwd?.(o.length) ?? 0), scale3(R, o.side?.(o.length) ?? 0)));
  const shift = (e: WardenEvent): WardenEvent => ({ ...e, sec: e.sec + o.startSec, ...(e.kind === 'skid' ? { endSec: e.endSec + o.startSec } : {}) }) as WardenEvent;
  return {
    name: o.name,
    t0: o.startSec,
    t1: o.startSec + o.length,
    at,
    events: (o.events?.(frameAt) ?? []).map(shift).sort((a, b) => a.sec - b.sec),
    keys: o.keys.map((k) => ({ name: k.name, sec: o.startSec + k.τ })),
    end: { p: endGround, entityYaw: endF.entityYaw },
  };
};

/** 手臂按世界里的角度摆（度，+ 往后、− 往前抬，离竖直下垂）：挂在前压 bodyPitch 度的身子上要转多少 */
export const arm = (world: number, bodyPitch: number) => world - bodyPitch;
const lateral = (f: Foot) => (f === 'right' ? SOLE_SIDE : -SOLE_SIDE);
const soleWorld = (from: Start, d: number, f: Foot): V3 => add3(add3(from.p, scale3(forwardOf(from.entityYaw), d + HALF)), scale3(rightOf(from.entityYaw), lateral(f)));
const fistOf = (f: WardenMoveFrame, hand: Foot) => wardenPointOn(wardenPartMatrices(f as WardenPlacement), hand === 'right' ? 'right_arm' : 'left_arm', [0, 28, 0]);
/** 某几块方盒摆好后最低那一角的高 */
const lowestOf = (f: WardenMoveFrame, parts: readonly (keyof typeof WARDEN_REST)[]) => {
  const mats = wardenPartMatrices(f as WardenPlacement);
  let low = Infinity;
  for (const part of parts)
    for (const c of WARDEN_REST[part].cubes)
      for (let i = 0; i < 8; i++) low = Math.min(low, wardenPointOn(mats, part, [c.from[0] + (i & 1 ? c.size[0] : 0), c.from[1] + (i & 2 ? c.size[1] : 0), c.from[2] + (i & 4 ? c.size[2] : 0)])[2]);
  return low;
};
/** 两脚收拢：一只脚迈上来和另一只并齐，根走到两脚正上方 */
const gatherStep = (foot: Foot, lift: number, land: number, to: number): Step => ({ foot, lift, land, to });

// ======================= 跳扑砸地 =======================
export type LeapOptions = {
  from: Start;
  /** slam：两拳砸到的地面点；不砸：落地时脚底（根）落在这里 */
  to: V3;
  startSec: number;
  /** 默认 true：空中双臂举过头、落地双拳砸地；false = 只跳（往后跳开也用它） */
  slam?: boolean;
  /** 最高点比起跳的地面高几格，默认 0.22 × 水平距离，夹在 1～6 */
  apex?: number;
  /** 腾空的重力（格/秒²），默认 50：比玩家的 32 快，扑到 12 格外只飞 0.6 秒（根每秒约 16 格），落得也狠；32 时要飞 0.95 秒，看着慢 */
  gravity?: number;
  /** 'target' 起跳前转过去对着落点（默认）；'keep' 朝向不变（往后跳开） */
  face?: 'target' | 'keep';
  /** 下蹲蓄力几秒，默认 0.28 */
  crouchSec?: number;
};
/**
 * 下蹲蓄力（根往后坐 0.42 格、弓 48°、两臂往后甩）→ 蹬地（腿蹬直、两臂往前上抡）→ 腾空（最高点后仰、双臂举过头）→ 落地前 0.16 秒往下抡 →
 * 脚落地（land）→ 0.05 秒后双拳砸地（slam，砸点就是 to：拳头的角度按落地姿势现解，正好贴地）→ 定 0.16 秒、肩头一抖 → 0.5 秒起身（根往前走到脚上方）。
 */
export const wardenLeap = (o: LeapOptions): WardenMove => {
  const slam = o.slam ?? true;
  const g = o.gravity ?? 50;
  const c = o.crouchSec ?? 0.28;
  const faceYaw = o.face === 'keep' ? o.from.entityYaw : yawToward(o.from.p, o.to);
  const dYaw = angleDiff(o.from.entityYaw, faceYaw);
  const F = forwardOf(faceYaw);
  const tTake = c + 0.1;
  // 起跳时根在脚上方往前 0.12（脚尖棱压地），落地腿往前斜 40°
  const takeX = 0.12;
  const phiLand = -40 * RAD;
  const landReach = RR * Math.sin(-phiLand - ALPHA); // 落地时脚跟棱在根前多远
  const phiTake = stanceAngle(takeX, -HALF);
  // 蹬地那一刻腿转到脚尖棱上、不缩：根比站直时略高（腿斜 8° 时高 1.8 厘米），离地那一下腿不会忽然变长插进地里
  const hTake = legDepth(phiTake) - L - FOOT_LIFT;
  const hLand = legDepth(phiLand) - L - FOOT_LIFT;
  // 砸地姿势：身子弓 68°，手臂世界角在下面现解
  const slamBody = 68;
  // 落地那一下往下压（腿缩）：落地后 u 秒压下去多少格
  const squashAt = (u: number) => (slam ? 0.08 * pulse(u, 0.025, 0.12) : 0.06 * pulse(u, 0.02, 0.1));
  const hSlam = hLand - squashAt(0.05);
  const slamPose = (armWorld: number): WardenLayer => ({
    body: { rot: [slamBody, 0, 0] },
    head: { rot: [-46, 0, 0] },
    right_arm: { rot: [arm(armWorld, slamBody), 0, 6] },
    left_arm: { rot: [arm(armWorld, slamBody), 0, -6] },
    right_tendril: { rot: [10, 30, -6] },
    left_tendril: { rot: [10, -30, 6] },
    right_leg: { rot: [phiLand / RAD, 0, 0] },
    left_leg: { rot: [phiLand / RAD, 0, 0] },
  });
  // 解手臂角：根落在原点、地面 z = 0 时，两臂最低那一角正好在地面（按砸地那一刻的时间算：待机晃动会让身子差 ±1.4°）
  const groundTo = o.to[2];
  const slamArmAt = (sec: number) => {
    let lo = -80;
    let hi = 10;
    const lowAt = (a: number) => lowestOf({ p: [0, 0, hSlam], entityYaw: 0, props: { sec, layer: slamPose(a) } }, ['right_arm', 'left_arm']);
    for (let i = 0; i < 40; i++) {
      const mid = (lo + hi) / 2;
      if (lowAt(mid) > 0) lo = mid; // 还够不着地：手臂往下（往竖直）转
      else hi = mid;
    }
    return (lo + hi) / 2;
  };
  const fistReachAt = (a: number, sec: number) => {
    const f: WardenMoveFrame = { p: [0, 0, hSlam], entityYaw: 0, props: { sec, layer: slamPose(a) } };
    const r = fistOf(f, 'right');
    const l = fistOf(f, 'left');
    return -(r[1] + l[1]) / 2; // 实体朝 −Y：前方距离
  };
  // 砸地时刻取决于落点（飞多久），落点又取决于拳头伸多远：先按大概的时间解一遍，再按算出来的时间解一遍
  let slamArm = slamArmAt(o.startSec + c + 1);
  let fistReach = fistReachAt(slamArm, o.startSec + c + 1);
  // 根的落点、起跳点（世界）、飞多久
  const takeRoot: V3 = add3(o.from.p, [F[0] * takeX, F[1] * takeX, hTake]);
  const flight = (reach: number) => {
    const landRoot: V3 = slam ? [o.to[0] - F[0] * reach, o.to[1] - F[1] * reach, groundTo + hLand] : [o.to[0], o.to[1], groundTo + hLand];
    const apexZ = o.from.p[2] + (o.apex ?? clamp(0.22 * flatDist(o.from.p, landRoot), 1, 6));
    const vz0 = Math.sqrt(2 * g * Math.max(0.05, apexZ - takeRoot[2]));
    const tUp = vz0 / g;
    const T = tUp + Math.sqrt((2 * Math.max(0.05, apexZ - landRoot[2])) / g);
    return { landRoot, apexZ, tUp, T };
  };
  let fl = flight(fistReach);
  if (slam) {
    const sec = o.startSec + tTake + fl.T + 0.05;
    slamArm = slamArmAt(sec);
    fistReach = fistReachAt(slamArm, sec);
    fl = flight(fistReach);
  }
  const { landRoot, apexZ, tUp, T } = fl;
  const tLand = tTake + T;
  const tSlam = slam ? tLand + 0.05 : tLand;
  const holdEnd = tSlam + (slam ? 0.16 : 0.08);
  const length = holdEnd + (slam ? 0.52 : 0.36);
  const fly = ballistic(takeRoot, landRoot, tTake, tLand, g);
  // 起身：脚跟棱定在落地时的位置，根往前走 landReach + HALF 到脚上方
  const riseDist = landReach + HALF;
  const riseK = (τ: number) => smoothstep01((τ - holdEnd) / (length - holdEnd - 0.04));

  // ---------- 上身关键帧 ----------
  const crouchBody = 48;
  const keys: LayerKey[] = [
    { t: 0, layer: READY },
    {
      t: c,
      ease: 'out',
      layer: {
        body: { rot: [crouchBody, 0, 0] },
        head: { rot: [-40, 0, 0] },
        right_arm: { rot: [arm(66, crouchBody), 0, 16] },
        left_arm: { rot: [arm(66, crouchBody), 0, -16] },
        right_tendril: { rot: [0, 30, -4] },
        left_tendril: { rot: [0, -30, 4] },
      },
    },
    {
      t: tTake,
      ease: 'snap',
      layer: { body: { rot: [14, 0, 0] }, head: { rot: [-14, 0, 0] }, right_arm: { rot: [arm(-125, 14), 0, 10] }, left_arm: { rot: [arm(-125, 14), 0, -10] }, right_tendril: { rot: [6, 40, 10] }, left_tendril: { rot: [6, -40, -10] } },
    },
  ];
  if (slam) {
    const air = { body: { rot: [-14, 0, 0] as const }, head: { rot: [24, 0, 0] as const }, right_arm: { rot: [arm(-176, -14), 0, 14] as const }, left_arm: { rot: [arm(-176, -14), 0, -14] as const }, right_tendril: { rot: [-10, 36, 26] as const }, left_tendril: { rot: [-10, -36, -26] as const } };
    keys.push({ t: tTake + tUp, ease: 'out', layer: air }, { t: Math.max(tTake + tUp + 0.02, tLand - 0.16), ease: 'inOut', layer: { ...air, body: { rot: [-18, 0, 0] }, right_arm: { rot: [arm(-182, -18), 0, 14] }, left_arm: { rot: [arm(-182, -18), 0, -14] } } });
    keys.push({ t: tLand, ease: 'in', layer: { body: { rot: [44, 0, 0] }, head: { rot: [-36, 0, 0] }, right_arm: { rot: [arm(-75, 44), 0, 8] }, left_arm: { rot: [arm(-75, 44), 0, -8] }, right_tendril: { rot: [4, 34, 8] }, left_tendril: { rot: [4, -34, -8] } } });
    const sp = slamPose(slamArm);
    keys.push({ t: tSlam, ease: 'linear', layer: { body: sp.body!, head: sp.head!, right_arm: sp.right_arm!, left_arm: sp.left_arm!, right_tendril: sp.right_tendril!, left_tendril: sp.left_tendril! } });
    // 定住：身子再压 3°，手臂跟着往回转 3°，拳头还按在砸点上
    keys.push({
      t: holdEnd,
      ease: 'out',
      layer: { body: { rot: [slamBody + 3, 0, 0] }, head: { rot: [-48, 0, 0] }, right_arm: { rot: [arm(slamArm, slamBody + 3), 0, 6] }, left_arm: { rot: [arm(slamArm, slamBody + 3), 0, -6] }, right_tendril: { rot: [16, 26, -18] }, left_tendril: { rot: [16, -26, 18] } },
    });
    // 起身：先用拳头撑地把上身推起来（拳头往前上抬离地），再站直
    keys.push({ t: holdEnd + 0.2, ease: 'out', layer: { body: { rot: [36, 0, 0] }, head: { rot: [-30, 0, 0] }, right_arm: { rot: [arm(-48, 36), 0, 10] }, left_arm: { rot: [arm(-48, 36), 0, -10] } } });
  } else {
    keys.push(
      { t: tTake + tUp, ease: 'out', layer: { body: { rot: [6, 0, 0] }, head: { rot: [-6, 0, 0] }, right_arm: { rot: [arm(-40, 6), 0, 30] }, left_arm: { rot: [arm(-40, 6), 0, -30] }, right_tendril: { rot: [0, 30, 18] }, left_tendril: { rot: [0, -30, -18] } } },
      { t: tLand, ease: 'inOut', layer: { body: { rot: [26, 0, 0] }, head: { rot: [-24, 0, 0] }, right_arm: { rot: [arm(-30, 26), 0, 22] }, left_arm: { rot: [arm(-30, 26), 0, -22] } } },
      { t: holdEnd, ease: 'out', layer: { body: { rot: [30, 0, 0] }, head: { rot: [-26, 0, 0] }, right_tendril: { rot: [8, 26, -10] }, left_tendril: { rot: [8, -26, 10] } } },
    );
  }
  keys.push({ t: length, ease: 'inOut', layer: READY });
  const upper = layerTrack(keys);
  // 空中两腿：蹬直往后 → 收在身下（一前一后）→ 落地前伸到 −40°
  const legAir = (τ: number, which: Foot) => {
    const k = (τ - tTake) / T;
    const tuck = which === 'right' ? -28 : -8;
    if (k < 0.1) return lerp(phiTake / RAD, 22, smoothstep01(k / 0.1));
    if (k < 0.35) return lerp(22, tuck, smoothstep01((k - 0.1) / 0.25));
    if (k < 0.75) return tuck;
    return lerp(tuck, phiLand / RAD, smoothstep01((k - 0.75) / 0.25));
  };

  const frameAt = (τIn: number): WardenMoveFrame => {
    const τ = clamp(τIn, 0, length);
    const yaw = o.from.entityYaw + dYaw * smoothstep01(τ / Math.max(0.01, c * 0.8));
    let p: V3;
    const legs: WardenLayer = {};
    if (τ < tTake) {
      // 蹲：根往后坐、下沉（脚不动，腿往前斜、再缩一点）；蹬：根往前顶到脚尖上方
      const x = τ < c ? lerp(0, -0.42, smoothstep01(τ / c)) : lerp(-0.42, takeX, smoothstep01((τ - c) / (tTake - c)));
      const want = τ < c ? -0.14 * smoothstep01(τ / c) : lerp(-0.14, hTake, smoothstep01((τ - c) / (tTake - c)));
      const phi = stanceAngle(x, -HALF);
      const h = Math.min(want, legDepth(phi) - L - FOOT_LIFT);
      const sy = clamp(legScaleToReach(phi, h + FOOT_LIFT + L), 0.7, 1);
      for (const leg of ['right_leg', 'left_leg'] as const) legs[leg] = { rot: [phi / RAD, 0, 0], ...(sy < 0.9995 ? { scale: [1, sy, 1] as const } : {}) };
      p = add3(o.from.p, [F[0] * x, F[1] * x, h]);
    } else if (τ < tLand) {
      p = fly.at(τ);
      legs.right_leg = { rot: [legAir(τ, 'right'), 0, 0] };
      legs.left_leg = { rot: [legAir(τ, 'left'), 0, 0] };
    } else {
      // 落地：脚跟棱压地（腿往前 40°）；起身时根往前走、腿转回竖直
      const heel = landReach;
      const x = riseDist * riseK(τ);
      const phi = stanceAngle(x, heel);
      // 落地那一下往下压一点（腿缩），再起
      const h = legDepth(phi) - L - FOOT_LIFT - squashAt(τ - tLand);
      const sy = clamp(legScaleToReach(phi, h + FOOT_LIFT + L), 0.7, 1);
      for (const leg of ['right_leg', 'left_leg'] as const) legs[leg] = { rot: [phi / RAD, 0, 0], ...(sy < 0.9995 ? { scale: [1, sy, 1] as const } : {}) };
      p = add3([landRoot[0], landRoot[1], groundTo], [F[0] * x, F[1] * x, h]);
    }
    // 砸地后肩头一抖、头一点：身子只抖 1.6°、手臂反着转同样多（拳头按在地上不动；身子抖 4° 时拳头会往地里扎 18 厘米）
    const shake = slam ? 4 * wobble(τ - tSlam, 16, 0.07) : 0;
    const layer = sumLayers(upper(τ), legs, { body: { rot: [0.4 * shake, 0, 0] }, head: { rot: [-shake * 1.6, 0, 0] }, right_arm: { rot: [-0.4 * shake, 0, 0] }, left_arm: { rot: [-0.4 * shake, 0, 0] } });
    return { p, entityYaw: yaw, props: { sec: o.startSec + τ, layer, tendril: τ > tSlam && τ < tSlam + 0.5 ? 1 - (τ - tSlam) / 0.5 : 0 } };
  };
  const at = (t: number) => {
    const f = frameAt(t - o.startSec);
    return { ...f, props: { ...f.props, sec: t } };
  };
  const between = (a: V3, b: V3): V3 => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
  const fromFeet = between(soleWorld({ p: o.from.p, entityYaw: faceYaw }, -HALF, 'right'), soleWorld({ p: o.from.p, entityYaw: faceYaw }, -HALF, 'left'));
  const landFeet: V3 = [landRoot[0] + F[0] * (landReach + HALF), landRoot[1] + F[1] * (landReach + HALF), groundTo];
  const s = o.startSec;
  const events: WardenEvent[] = [
    { kind: 'takeoff', sec: s + tTake, p: fromFeet, force: 0.8, dir: F },
    { kind: 'land', sec: s + tLand, p: landFeet, force: clamp01(0.45 + 0.1 * (apexZ - groundTo)), dir: F },
  ];
  if (slam) events.push({ kind: 'slam', sec: s + tSlam, p: [o.to[0], o.to[1], groundTo], force: 1, dir: F, radius: 2.5 });
  const endP: V3 = [landRoot[0] + F[0] * riseDist, landRoot[1] + F[1] * riseDist, groundTo];
  return {
    name: slam ? '跳扑砸地' : '跳开',
    t0: s,
    t1: s + length,
    at,
    events,
    keys: [
      { name: '蹲', sec: s },
      { name: '蹲到底', sec: s + c },
      { name: '起跳', sec: s + tTake },
      { name: '最高点', sec: s + tTake + tUp },
      { name: '落地', sec: s + tLand },
      ...(slam ? [{ name: '砸地', sec: s + tSlam }] : []),
      { name: '起身', sec: s + holdEnd },
      { name: '站定', sec: s + length },
    ],
    end: { p: endP, entityYaw: faceYaw },
  };
};

// ======================= 横扫两连 =======================
export type SweepOptions = { from: Start; target?: V3; startSec: number; firstHand?: Foot };
/**
 * 右臂从右往左横扫（0.20 秒打到）、左臂从左往右扫回（0.33 秒打到），每扫一下往前垫一步、腰带着转（拧 ±40°）；扫完 0.5 秒收、后脚并上来站定（0.85 秒）。
 * 手臂举到胸口高横着扫（世界里往前 90°，再绕身子的竖轴从一边扫到另一边），strike 事件给扫到正前方那一刻的拳头位置。
 */
export const wardenSweeps = (o: SweepOptions): WardenMove => {
  const yaw0 = o.target ? yawToward(o.from.p, o.target) : o.from.entityYaw;
  const from = { p: o.from.p, entityYaw: yaw0 };
  const flip = o.firstHand === 'left';
  const k1 = 0.2;
  const k2 = 0.33;
  const hor = (bodyPitch: number) => arm(-92, bodyPitch); // 横着往前伸
  const base: LayerKey[] = [
    { t: 0, layer: READY },
    {
      t: 0.14,
      ease: 'out',
      layer: {
        body: { rot: [6, 38, -4] }, head: { rot: [-6, -36, 0] },
        right_arm: { rot: [hor(6), 72, 12] }, left_arm: { rot: [arm(-50, 6), -12, -12] },
        right_tendril: { rot: [0, 28, 10] }, left_tendril: { rot: [0, -28, -10] },
      },
    },
    { t: k1, ease: 'linear', layer: { body: { rot: [18, -8, 2] }, head: { rot: [-16, 6, 0] }, right_arm: { rot: [hor(18), 2, 6] }, left_arm: { rot: [arm(-20, 18), 0, -10] } } },
    {
      t: 0.25,
      ease: 'out',
      layer: { body: { rot: [20, -42, 4] }, head: { rot: [-17, 32, 0] }, right_arm: { rot: [hor(20), -78, 6] }, left_arm: { rot: [hor(20), -72, -12] }, right_tendril: { rot: [0, 40, 4] }, left_tendril: { rot: [0, -16, -16] } },
    },
    { t: k2, ease: 'linear', layer: { body: { rot: [18, 10, -2] }, head: { rot: [-16, -8, 0] }, right_arm: { rot: [arm(-30, 18), -10, 12] }, left_arm: { rot: [hor(18), -2, -6] } } },
    {
      t: 0.39,
      ease: 'out',
      layer: { body: { rot: [20, 44, -4] }, head: { rot: [-17, -34, 0] }, right_arm: { rot: [arm(-14, 20), 0, 14] }, left_arm: { rot: [hor(20), 78, -6] }, right_tendril: { rot: [0, 16, 16] }, left_tendril: { rot: [0, -40, -4] } },
    },
    { t: 0.52, ease: 'inOut', layer: { body: { rot: [16, 14, 0] }, head: { rot: [-12, -12, 0] }, right_arm: { rot: [arm(-10, 16), 0, 10] }, left_arm: { rot: [arm(-26, 16), 18, -10] } } },
    { t: 0.85, ease: 'inOut', layer: { ...READY, body: { rot: [10, 0, 0] } } },
  ];
  const track = layerTrack(base);
  const mirror = (l: WardenLayer): WardenLayer => {
    const out: Record<string, unknown> = {};
    for (const [n, d] of Object.entries(l)) {
      if (!d) continue;
      const name = n.startsWith('right_') ? n.replace('right_', 'left_') : n.startsWith('left_') ? n.replace('left_', 'right_') : n;
      out[name] = { ...(d.rot ? { rot: [d.rot[0], -d.rot[1], -d.rot[2]] } : {}), ...(d.pos ? { pos: [-d.pos[0], d.pos[1], d.pos[2]] } : {}), ...(d.scale ? { scale: d.scale } : {}) };
    }
    return out as WardenLayer;
  };
  const lead: Foot = flip ? 'right' : 'left';
  const trail: Foot = flip ? 'left' : 'right';
  const fwd = numberTrack([
    { t: 0, v: 0 },
    { t: 0.1, v: -0.08 },
    { t: k1 + 0.02, v: 0.5, ease: 'snap' },
    { t: 0.27, v: 0.56 },
    { t: k2 + 0.02, v: 1.05, ease: 'snap' },
    { t: 0.5, v: 1.12 },
    { t: 0.85, v: 1.2 + HALF },
  ]);
  const steps: Step[] = [
    { foot: lead, lift: 0.08, land: k1 + 0.02, to: 0.62 },
    { foot: trail, lift: 0.23, land: k2 + 0.03, to: 1.2 },
    gatherStep(lead, 0.55, 0.78, 1.2),
  ];
  const strikeAt = (frameAt: (τ: number) => WardenMoveFrame, τ: number, hand: Foot, sweepDir: number): WardenEvent => {
    const f = frameAt(τ);
    return { kind: 'strike', sec: τ, hand, move: 'sweep', p: fistOf(f, hand), dir: scale3(rightOf(yaw0), sweepDir), force: 0.8 };
  };
  return poseMove({
    name: '横扫两连',
    from,
    startSec: o.startSec,
    length: 0.85,
    pose: (τ) => (flip ? mirror(track(τ)) : track(τ)),
    fwd,
    steps,
    keys: [
      { name: '拧腰', τ: 0.14 },
      { name: '第一扫', τ: k1 },
      { name: '换手', τ: 0.25 },
      { name: '第二扫', τ: k2 },
      { name: '扫完', τ: 0.39 },
      { name: '收', τ: 0.52 },
      { name: '站定', τ: 0.85 },
    ],
    props: (τ) => ({ tendril: τ > k1 - 0.02 && τ < 0.6 ? 0.6 : 0 }),
    events: (frameAt) => [strikeAt(frameAt, k1, flip ? 'left' : 'right', flip ? 1 : -1), strikeAt(frameAt, k2, flip ? 'right' : 'left', flip ? -1 : 1)],
  });
};

// ======================= 单臂直拳 =======================
export type PunchOptions = {
  from: Start;
  /** 要打到的点（场景坐标）：护盾面、胸口 */
  target: V3;
  startSec: number;
  hand?: Foot;
};
/**
 * 拧腰拉拳（0.18 秒：右肩往后、右臂往后收、左臂护前）→ 0.07 秒出拳（腰拧回来、弓身、肩往前送 3 像素、对侧脚往前垫一步）→ 拳面到 target（strike）→
 * 定 0.11 秒（后脚跟上来）→ 收拳（0.75 秒站定）。往前垫多远按 target 现算，最多 0.6 格：拳面够得着的距离约 2.7 格，再远先跑近。
 * 手臂的俯仰按目标高度现解，整只再转一点让拳头（在肩那一侧）对准目标。
 */
export const wardenPunch = (o: PunchOptions): WardenMove => {
  const hand = o.hand ?? 'right';
  const yawT = yawToward(o.from.p, o.target);
  const hitT = 0.25;
  const sgn = hand === 'right' ? 1 : -1;
  const other: Foot = hand === 'right' ? 'left' : 'right';
  const dist = flatDist(o.from.p, o.target);
  const bodyHit = 20;
  const hitLayer = (armWorld: number): WardenLayer => ({
    body: { rot: [bodyHit, -26 * sgn, -2 * sgn] },
    head: { rot: [-18, 24 * sgn, 0] },
    [hand === 'right' ? 'right_arm' : 'left_arm']: { rot: [arm(armWorld, bodyHit), -8 * sgn, 4 * sgn], pos: [0, 0, -3] },
    [hand === 'right' ? 'left_arm' : 'right_arm']: { rot: [arm(32, bodyHit), 0, -14 * sgn] },
    right_tendril: { rot: [8, 36, -6] },
    left_tendril: { rot: [8, -36, 6] },
  });
  // 出拳那一刻（根在原点、地面 z = 0）拳面的位置：手臂世界角解到拳面和目标一样高，再看离根多远、往前垫多少
  const fistAt = (a: number) => fistOf({ p: [0, 0, 0], entityYaw: 0, props: { sec: o.startSec + hitT, layer: hitLayer(a) } }, hand);
  const wantZ = o.target[2] - o.from.p[2];
  const hitWorld = (() => {
    let lo = -170; // 往前上
    let hi = -20; // 往前下
    for (let i = 0; i < 40; i++) {
      const mid = (lo + hi) / 2;
      if (fistAt(mid)[2] > wantZ) lo = mid;
      else hi = mid;
    }
    return (lo + hi) / 2;
  })();
  const fistLocal = fistAt(hitWorld);
  const reach = Math.hypot(fistLocal[0], fistLocal[1]);
  // 拳头在肩那一侧（离中线 0.8 格）：整只转一点，让拳头而不是胸口对准目标
  const aimFix = (Math.atan(fistLocal[0] / fistLocal[1]) * 180) / Math.PI;
  // 硬腿两脚都踩着时根最多挪 0.6 格（再远后腿就横过来了）：再远先跑近（够得着的距离 ≈ reach + 0.6，约 2.7 格）
  const lunge = clamp(dist - reach, 0, 0.6);
  const yaw0 = yawT + aimFix;
  const from = { p: o.from.p, entityYaw: yaw0 };
  const keys: LayerKey[] = [
    { t: 0, layer: READY },
    {
      t: 0.18,
      ease: 'out',
      layer: {
        body: { rot: [-4, 30 * sgn, 4 * sgn] },
        head: { rot: [-4, -28 * sgn, 0] },
        [hand === 'right' ? 'right_arm' : 'left_arm']: { rot: [arm(38, -4), 0, 18 * sgn], pos: [0, 0, 2] },
        [hand === 'right' ? 'left_arm' : 'right_arm']: { rot: [arm(-66, -4), -20 * sgn, -10 * sgn] },
        right_tendril: { rot: [0, 30, 4] },
        left_tendril: { rot: [0, -30, -4] },
      },
    },
    { t: hitT, ease: 'snap', layer: hitLayer(hitWorld) },
    { t: 0.36, ease: 'out', layer: { ...hitLayer(hitWorld - 4), body: { rot: [bodyHit + 3, -28 * sgn, -2 * sgn] } } },
    { t: 0.75, ease: 'inOut', layer: READY },
  ];
  const track = layerTrack(keys);
  const fwd = numberTrack([
    { t: 0, v: 0 },
    { t: 0.18, v: -0.14 },
    { t: hitT, v: lunge, ease: 'snap' },
    { t: 0.36, v: lunge - 0.05 },
    { t: 0.75, v: lunge + 0.3 + HALF },
  ]);
  return poseMove({
    name: '直拳',
    from,
    startSec: o.startSec,
    length: 0.75,
    pose: track,
    fwd,
    steps: [
      { foot: other, lift: 0.12, land: hitT + 0.01, to: lunge + 0.3 },
      gatherStep(hand, hitT + 0.08, hitT + 0.3, lunge + 0.3),
    ],
    keys: [
      { name: '拉拳', τ: 0.18 },
      { name: '打到', τ: hitT },
      { name: '定', τ: 0.36 },
      { name: '站定', τ: 0.75 },
    ],
    events: (frameAt) => {
      const f = frameAt(hitT);
      return [{ kind: 'strike', sec: hitT, hand, move: 'punch', p: fistOf(f, hand), dir: forwardOf(yaw0), force: 0.9 }];
    },
  });
};

// ======================= 转身甩头 =======================
export type TurnOptions = { from: Start; startSec: number; toYaw?: number; lookAt?: V3; sec?: number };
/**
 * 小跳着转（两脚离地 0.22 秒、最高 0.14 格），身子先转、头落后再甩过头 12% 回弹（甩头），触须跟着甩开（往外翘、往转的反方向掠），两臂被甩得往外张。落地出 land。
 */
export const wardenTurn = (o: TurnOptions): WardenMove => {
  const toYaw = o.toYaw ?? (o.lookAt ? yawToward(o.from.p, o.lookAt) : o.from.entityYaw + 180);
  const d = angleDiff(o.from.entityYaw, toYaw);
  const T = o.sec ?? 0.34;
  const length = T + 0.5;
  const turnK = (τ: number) => smoothstep01((τ - 0.03) / (T - 0.06));
  const headK = (τ: number) => smoothstep01((τ - 0.08) / (T - 0.04));
  const s = Math.sign(d) || 1;
  return poseMove({
    name: '转身甩头',
    from: o.from,
    startSec: o.startSec,
    length,
    yaw: (τ) => d * turnK(τ),
    up: (τ) => 0.14 * Math.sin(Math.PI * clamp01((τ - 0.05) / 0.22)),
    crouch: (τ) => -0.05 * pulse(τ - 0.0, 0.02, 0.05) - 0.08 * pulse(τ - 0.27, 0.02, 0.09),
    pose: (τ) => {
      // 头的世界朝向落后于身子，之后甩过头再回来
      const headWorld = d * headK(τ) + d * 0.12 * wobble(τ - T, 2.4, 0.16);
      const headRel = headWorld - d * turnK(τ);
      const lag = clamp(Math.abs(d * turnK(τ) - d * headK(τ)) / 60, 0, 1);
      const fling = pulse(τ - 0.08, 0.05, 0.16);
      return sumLayers(READY, {
        body: { rot: [6 * fling, 0.14 * d * pulse(τ - 0.02, 0.04, 0.12), -6 * s * fling] },
        head: { rot: [-6 * fling, headRel, 8 * s * lag] },
        right_arm: { rot: [0, 0, 26 * fling] },
        left_arm: { rot: [0, 0, -26 * fling] },
        right_tendril: { rot: [12 * fling, -0.5 * headRel - 22 * s * lag, 20 * fling] },
        left_tendril: { rot: [-12 * fling, -0.5 * headRel - 22 * s * lag, -20 * fling] },
      });
    },
    props: (τ) => ({ tendril: τ > 0.05 && τ < T + 0.3 ? 0.8 : 0 }),
    keys: [
      { name: '起跳', τ: 0.05 },
      { name: '转一半', τ: T / 2 },
      { name: '落地', τ: 0.27 },
      { name: '甩过头', τ: T + 0.1 },
      { name: '站定', τ: length },
    ],
    events: () => [{ kind: 'land', sec: 0.27, p: o.from.p, force: 0.45, dir: forwardOf(toYaw) }],
  });
};

// ======================= 吼（原版加大） =======================
export type RoarOptions = { from: Start; startSec: number; gain?: number; lookAt?: V3 };
/**
 * 原版 吼叫（4.2 秒）的增量乘 gain（默认 1.4：举手举过头、后仰更狠、往前吼时压得更低、甩头更大），再叠：吼的那 1.4 秒触须竖起、发光抖动、肋骨张开 30°、
 * 往前顶 0.3 格。roar 事件在 1.5 秒（往前顶的那一下）：冲击从嘴往前推（推开尘土碎渣），持续 1.4 秒，往两边张 75°。
 * 嘴的位置是估的（纯模块读不到原版关键帧）：脚底往前 1.0、往上 2.2 格；要准用 监守者.tsx 的 wardenBodyPinAt。
 */
export const wardenRoar = (o: RoarOptions): WardenMove => {
  const gain = o.gain ?? 1.4;
  const yaw0 = o.lookAt ? yawToward(o.from.p, o.lookAt) : o.from.entityYaw;
  const dYaw = angleDiff(o.from.entityYaw, yaw0);
  const blast = 1.5;
  const roarOn = (τ: number) => smoothstep01((τ - 1.3) / 0.2) * (1 - smoothstep01((τ - 2.8) / 0.4));
  const length = 4.2;
  return poseMove({
    name: '吼',
    from: { p: o.from.p, entityYaw: yaw0 },
    startSec: o.startSec,
    length,
    yaw: (τ) => -dYaw * (1 - smoothstep01(τ / 0.5)),
    fwd: (τ) => 0.3 * smoothstep01((τ - 1.35) / 0.25) * (1 - smoothstep01((τ - 3.2) / 0.9)),
    pose: (τ) => {
      const k = roarOn(τ);
      // 原版吼完往前弓到 47.5°，乘 1.4 以后快趴下了：后半段把身子往回扳 14°、头再抬 8°
      const unbow = smoothstep01((τ - 1.8) / 0.6) * (1 - smoothstep01((τ - 3.4) / 0.8));
      return {
        body: { rot: [-14 * unbow, 0, 0] },
        head: { rot: [-8 * unbow, 0, 0] },
        right_tendril: { rot: [0, 10 * k, 34 * k] },
        left_tendril: { rot: [0, -10 * k, -34 * k] },
        right_ribcage: { rot: [0, 30 * k, 0] },
        left_ribcage: { rot: [0, -30 * k, 0] },
      };
    },
    props: (τ) => ({ 吼叫: τ, animGain: { 吼叫: gain }, tendril: roarOn(τ) }),
    keys: [
      { name: '举手', τ: 0.72 },
      { name: '后仰', τ: 1.24 },
      { name: '吼', τ: blast },
      { name: '甩头', τ: 2.04 },
      { name: '吼完', τ: 3.0 },
      { name: '站定', τ: length },
    ],
    events: () => {
      const F = forwardOf(yaw0);
      return [{ kind: 'roar', sec: blast, origin: add3(o.from.p, [F[0] * 1.0, F[1] * 1.0, 2.2]), dir: F, force: 0.8, durSec: 1.4, spreadDeg: 75 }];
    },
  });
};

// ======================= 嗅（原版） =======================
/** 原版 嗅（4.16 秒），触须跟着微微竖起 */
export const wardenSniff = (o: { from: Start; startSec: number }): WardenMove =>
  poseMove({
    name: '嗅',
    from: o.from,
    startSec: o.startSec,
    length: 4.16,
    pose: (τ) => {
      const k = smoothstep01(τ / 0.4) * (1 - smoothstep01((τ - 3.3) / 0.6));
      return { right_tendril: { rot: [0, 0, 14 * k] }, left_tendril: { rot: [0, 0, -14 * k] } };
    },
    props: (τ) => ({ 嗅: τ }),
    keys: [
      { name: '左嗅', τ: 0.96 },
      { name: '低头嗅', τ: 1.52 },
      { name: '右嗅', τ: 2.8 },
      { name: '站定', τ: 4.16 },
    ],
  });

// ======================= 听（歪头） =======================
export type ListenOptions = { from: Start; startSec: number; source: V3; sec?: number };
/** 一激灵定住、触须竖起抖（原版触须动画）、头扭向声源并往那边歪 24°、身子微倾；sec（默认 1.4）后放下 */
export const wardenListen = (o: ListenOptions): WardenMove => {
  const length = o.sec ?? 1.4;
  const rel = clamp(angleDiff(o.from.entityYaw, yawToward(o.from.p, o.source)), -75, 75);
  const s = Math.sign(rel) || 1;
  return poseMove({
    name: '听',
    from: o.from,
    startSec: o.startSec,
    length,
    pose: (τ) => {
      const k = smoothstep01(τ / 0.14) * (1 - smoothstep01((τ - (length - 0.32)) / 0.3));
      const micro = 3 * Math.sin(τ * 7.3) * k;
      return sumLayers(READY, {
        body: { rot: [-4 * k, rel * 0.2 * k, -5 * s * k] },
        head: { rot: [6 * k, rel * 0.8 * k, 24 * s * k + micro] },
        right_arm: { rot: [6 * k, 0, 6 * k] },
        left_arm: { rot: [6 * k, 0, -6 * k] },
        right_tendril: { rot: [0, -8 * k, 30 * k] },
        left_tendril: { rot: [0, 8 * k, -30 * k] },
      });
    },
    props: (τ) => ({ tendril: τ > 0.05 && τ < length - 0.2 ? 1 : 0 }),
    keys: [
      { name: '一激灵', τ: 0.0 },
      { name: '歪头', τ: 0.14 },
      { name: '听', τ: length * 0.55 },
      { name: '放下', τ: length - 0.32 },
      { name: '站定', τ: length },
    ],
  });
};

// ======================= 挨打踉跄 =======================
export type StaggerOptions = {
  from: Start;
  startSec: number;
  /** arrow 中箭（小，一顿）、blast 被炸（大，往后滑出去）、slash 被砍（往一边晃、退一步） */
  kind: 'arrow' | 'blast' | 'slash';
  /** 打来的方向：从哪个点打过来（场景坐标），或者推的方向（水平） */
  source?: V3;
  push?: V3;
  /** 打在哪（给事件），不给按胸口 */
  hitAt?: V3;
  /** 0～1.5，默认 1 */
  strength?: number;
};
/**
 * 往被推的方向倒：前后分量变成后仰/前栽（rot x）、左右分量变成侧歪（rot z）和拧腰（rot y），头比身子甩得更狠、晚 0.02 秒；到顶后「一顿」（arrow 停 0.05 秒），再弹回。
 * blast：根被推出去 0.9 格（两脚贴地滑，出 skid）、离地 0.1 格、两臂甩开；slash：退一步；arrow：原地。flinch 事件在开头。
 */
export const wardenStagger = (o: StaggerOptions): WardenMove => {
  const k = o.strength ?? 1;
  const yaw = o.from.entityYaw;
  const F = forwardOf(yaw);
  const Rt = rightOf(yaw);
  const push = o.push ?? (o.source ? sub3(o.from.p, o.source) : scale3(F, -1));
  const pl = Math.hypot(push[0], push[1]) || 1;
  const pf = (push[0] * F[0] + push[1] * F[1]) / pl; // + = 往前推
  const pr = (push[0] * Rt[0] + push[1] * Rt[1]) / pl; // + = 往右推
  const spec = {
    arrow: { pitch: 12, roll: 8, twist: 10, head: 1.5, rise: 0.03, hold: 0.05, back: 0.28, slide: 0, lift: 0, arms: 10, length: 0.55 },
    slash: { pitch: 14, roll: 18, twist: 24, head: 1.4, rise: 0.035, hold: 0.02, back: 0.3, slide: 0.45, lift: 0, arms: 22, length: 0.75 },
    blast: { pitch: 30, roll: 22, twist: 16, head: 1.3, rise: 0.05, hold: 0.03, back: 0.42, slide: 0.95, lift: 0.1, arms: 52, length: 1.15 },
  }[o.kind];
  // 推一下的形状：rise 秒到顶、停 hold、back 秒的时间常数回来
  const env = (τ: number, delay = 0) => {
    const u = τ - delay;
    if (u <= 0) return 0;
    if (u < spec.rise) return smoothstep01(u / spec.rise);
    if (u < spec.rise + spec.hold) return 1;
    return Math.exp(-(u - spec.rise - spec.hold) / spec.back) * (1 + 0.12 * Math.sin((u - spec.rise - spec.hold) * 14) * Math.exp(-(u - spec.rise - spec.hold) / 0.12));
  };
  const slideK = (τ: number) => 1 - Math.exp(-Math.max(0, τ) / 0.09);
  // 最后 0.15 秒收回 READY（接下一个动作不跳）
  const tailK = (τ: number) => 1 - smoothstep01((τ - (spec.length - 0.15)) / 0.15);
  return poseMove({
    name: { arrow: '中箭', slash: '被砍', blast: '被炸' }[o.kind],
    from: o.from,
    startSec: o.startSec,
    length: spec.length,
    fwd: (τ) => pf * spec.slide * k * slideK(τ),
    side: (τ) => pr * spec.slide * k * slideK(τ),
    up: (τ) => spec.lift * k * Math.sin(Math.PI * clamp01(τ / 0.16)),
    steps: o.kind === 'slash' ? [{ foot: pr >= 0 ? 'right' : 'left', lift: 0.03, land: 0.2, to: -HALF + pf * spec.slide * k - 0.1 }] : [],
    feetFollow: o.kind === 'blast' ? 1 : 0,
    pose: (τ) => {
      const b = env(τ) * k * tailK(τ);
      const hd = env(τ, 0.02) * k * spec.head * tailK(τ);
      return sumLayers(READY, {
        body: { rot: [spec.pitch * pf * b, -spec.twist * pr * b, -spec.roll * pr * b] },
        head: { rot: [spec.pitch * pf * hd, -spec.twist * pr * hd * 0.8, -spec.roll * pr * hd] },
        right_arm: { rot: [-spec.arms * 0.4 * b, 0, spec.arms * b] },
        left_arm: { rot: [-spec.arms * 0.4 * b, 0, -spec.arms * b] },
        right_tendril: { rot: [10 * b * pf, 20 * b, 16 * b] },
        left_tendril: { rot: [10 * b * pf, -20 * b, -16 * b] },
      });
    },
    // 原版受伤变红 10 刻
    props: (τ) => ({ hurt: τ >= 0 && τ < 0.5 ? 1 : 0, tendril: τ >= 0 && τ < 0.6 ? 0.7 : 0 }),
    keys: [
      { name: '挨打', τ: 0 },
      { name: '到顶', τ: spec.rise },
      { name: '一顿', τ: spec.rise + spec.hold },
      { name: '站定', τ: spec.length },
    ],
    events: (frameAt) => {
      const f = frameAt(0);
      const at = o.hitAt ?? wardenChestPoint(f as WardenPlacement, 0);
      const ev: WardenEvent[] = [{ kind: 'flinch', sec: 0, p: at, dir: [push[0] / pl, push[1] / pl, 0], force: clamp01(0.3 + 0.5 * k * (spec.slide + 0.4)) }];
      if (spec.slide > 0.5) ev.push({ kind: 'skid', sec: 0.02, endSec: 0.3, from: o.from.p, to: frameAt(0.3).p, force: 0.5 * k });
      return ev;
    },
  });
};

// ======================= 音爆的蓄力过程 =======================
export type SonicBoomOptions = {
  from: Start;
  /** 往哪打（场景坐标） */
  target: V3;
  /** 蓄力开始 */
  startSec: number;
  /** 出手，默认 startSec + 1.7（原版第 34 刻，同 库/特效/监守者音爆过程计划.ts 的默认） */
  fireSec?: number;
};
/**
 * 蓄：0.25 秒站直、两脚往前后分开站稳，之后到出手前 0.14 秒：身子后仰到 −34°、胸前两扇肋骨一点点张开到 115°（中间两次「吸气」）、
 * 两臂往后往外张成翅膀（离竖直 70°、往后偏外 50°）、头往后仰又压回来对准目标、触须竖起 45° 发光抖、全身越抖越快（1～2°）、腿缩一点扎稳。
 * 出：0.14 秒猛往前顶到 +30°、往前冲一步 0.6 格（前脚冲出去、后脚蹬离跟上）、两臂往后上甩、肋骨全开 125°、触须往后掠；fireSec 那一刻出 sonicFire（胸口、朝向）。
 * 收：0.35 秒顶着往回收一点，0.6 秒回 READY、肋骨合上。chestAt(秒)：胸口前方 0.5 格（随动作走），特效接光和往里收的能量。
 */
export const wardenSonicBoom = (o: SonicBoomOptions): WardenMove & { chestAt: (t: number) => V3; fireSec: number } => {
  const tf = (o.fireSec ?? o.startSec + 1.7) - o.startSec;
  if (!(tf > 0.5)) throw new Error(`监守者音爆：出手（${tf.toFixed(2)} 秒）离蓄力开始太近，至少 0.5 秒`);
  const yaw0 = yawToward(o.from.p, o.target);
  // 前后轴取对着目标的方向（往前冲那一步冲向目标），开头 0.25 秒从原来的朝向转过去
  const from = { p: o.from.p, entityYaw: yaw0 };
  const dYaw = angleDiff(o.from.entityYaw, yaw0);
  const snap = 0.14;
  const tc = tf - snap; // 蓄满
  const length = tf + 0.95;
  const archBody = -34;
  const chargeK = (τ: number) => smoothstep01((τ - 0.25) / (tc - 0.25));
  // 肋骨：两次吸气（张一下、回一点、再张）到 115°
  const ribs = (τ: number) => {
    const u = clamp01((τ - 0.25) / (tc - 0.25));
    return 115 * (0.48 * smoothstep01(u / 0.45) - 0.12 * Math.sin(Math.PI * clamp01((u - 0.4) / 0.2)) + 0.52 * smoothstep01((u - 0.5) / 0.5));
  };
  const charge = (τ: number): WardenLayer => {
    const kq = chargeK(τ);
    const body = lerp(10, archBody, kq);
    const tremble = (0.6 + 1.6 * kq) * kq;
    const tr = tremble * Math.sin(τ * 71) + 0.5 * tremble * Math.sin(τ * 113);
    const aimHead = lerp(-8, 22, kq) + 10 * Math.sin(Math.PI * clamp01((τ - 0.25) / 0.5)) * (1 - kq); // 先往后仰看一眼，再压回来对准
    return {
      body: { rot: [body + tr, 0, tr * 0.6] },
      head: { rot: [aimHead, 0, -tr * 0.4] },
      // 两臂往后往外张成翅膀（离竖直 70°、往后偏外 50°）：先往后转再往外，只往后转 80° 以上再绕前后轴转就只是拧手臂、张不开
      right_arm: { rot: [lerp(-8, 55, kq), lerp(0, -30, kq), lerp(9, 62, kq)] },
      left_arm: { rot: [lerp(-8, 55, kq), lerp(0, 30, kq), lerp(-9, -62, kq)] },
      right_ribcage: { rot: [0, ribs(τ), 0] },
      left_ribcage: { rot: [0, -ribs(τ), 0] },
      right_tendril: { rot: [tr, lerp(0, 8, kq), lerp(8, 45, kq)] },
      left_tendril: { rot: [-tr, lerp(0, -8, kq), lerp(-8, -45, kq)] },
    };
  };
  const release = (u: number): WardenLayer => {
    // u：出手后几秒（< 0 = 正在往前顶）
    const thrust = smoothstep01((u + snap) / snap);
    const settle = smoothstep01((u - 0.35) / 0.6);
    const body = lerp(lerp(archBody, 30, thrust), 14, smoothstep01(u / 0.35)) * (1 - settle) + 10 * settle;
    const k = 1 - settle;
    return {
      body: { rot: [body, 0, 0] },
      head: { rot: [lerp(lerp(22, -28, thrust), -16, smoothstep01(u / 0.35)) * k - 8 * settle, 0, 0] },
      // 出手：两臂往后上甩（高过肩 30°、往后偏外 40°），胸口整个顶出去
      right_arm: { rot: [lerp(lerp(55, 70, thrust), 60, smoothstep01(u / 0.35)) * k - 8 * settle, -30 * (1 - 0.33 * smoothstep01(u / 0.35)) * k, lerp(lerp(62, 50, thrust), 40, smoothstep01(u / 0.35)) * k + 9 * settle] },
      left_arm: { rot: [lerp(lerp(55, 70, thrust), 60, smoothstep01(u / 0.35)) * k - 8 * settle, 30 * (1 - 0.33 * smoothstep01(u / 0.35)) * k, -lerp(lerp(62, 50, thrust), 40, smoothstep01(u / 0.35)) * k - 9 * settle] },
      right_ribcage: { rot: [0, lerp(115, 125, thrust) * k, 0] },
      left_ribcage: { rot: [0, -lerp(115, 125, thrust) * k, 0] },
      right_tendril: { rot: [0, 40 * thrust * k, 45 * k + 8 * settle] },
      left_tendril: { rot: [0, -40 * thrust * k, -45 * k - 8 * settle] },
    };
  };
  const lunge = 0.6;
  const fwd = numberTrack([
    { t: 0, v: 0 },
    { t: 0.25, v: -0.12 },
    { t: tc, v: -0.18 },
    { t: tf, v: lunge, ease: 'snap' },
    { t: tf + 0.35, v: lunge - 0.06 },
    { t: length, v: lunge + 0.25 + HALF },
  ]);
  // 两脚一起蹬离那 0.15 秒（到前脚落地）身子真离地，走原版重力（32 格/秒²）的抛物线，最高 9 厘米：
  // 只缩腿抬脚、身子不抬，看着是贴着地飘过去，打击停顿停在这中间更明显
  const hop = [tc, tf + 0.01] as const;
  const up = (τ: number) => (τ > hop[0] && τ < hop[1] ? 0.5 * 32 * (τ - hop[0]) * (hop[1] - τ) : 0);
  const move = poseMove({
    name: '音爆',
    from,
    startSec: o.startSec,
    length,
    yaw: (τ) => -dYaw * (1 - smoothstep01(τ / 0.25)),
    pose: (τ) => (τ < tc ? charge(τ) : release(τ - tf)),
    fwd,
    up,
    crouch: (τ) => -0.06 * chargeK(τ) * (τ < tc ? 1 : 1 - smoothstep01((τ - tc) / snap)),
    // 前后分开站稳；出手那一下两脚一起蹬离往前冲（硬腿后脚够不着），前脚先落、后脚落在它后面；收的时候后脚并上来
    steps: [
      { foot: 'left', lift: 0.05, land: 0.24, to: -0.55 },
      { foot: 'right', lift: tc, land: tf + 0.01, to: lunge + 0.25 },
      { foot: 'left', lift: tc, land: tf + 0.12, to: lunge - 0.35 },
      gatherStep('left', tf + 0.45, tf + 0.66, lunge + 0.25),
    ],
    props: (τ) => ({ tendril: τ > 0.3 && τ < tf + 0.4 ? 1 : 0 }),
    keys: [
      { name: '蓄力', τ: 0 },
      { name: '站稳', τ: 0.25 },
      { name: '吸气', τ: 0.25 + (tc - 0.25) * 0.45 },
      { name: '蓄满', τ: tc },
      { name: '出手', τ: tf },
      { name: '收', τ: tf + 0.35 },
      { name: '站定', τ: length },
    ],
    events: (frameAt) => {
      const f = frameAt(tf);
      return [{ kind: 'sonicFire', sec: tf, origin: wardenChestPoint(f as WardenPlacement, 0.5), dir: forwardOf(yaw0) }];
    },
  });
  return { ...move, fireSec: o.startSec + tf, chestAt: (t: number) => wardenChestPoint(move.at(t) as WardenPlacement, 0.5) };
};

