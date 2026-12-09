// 刘心忠、黄叛：
// - 6-二人登场（t < cues.cutToPit）：前半 0～5.92s 完全保留原城墙站位、对话与挥手动作；
//   末 2 秒方案 A（用户 12-04 拍板）：废除旧落水池，两人从城墙内沿蹬垛腾空跃出，向西南铜瓦屋顶与东运河高空滑索俯冲。
// - 6-追进竖井（t >= cues.cutToPit）：机械动力立体跑酷——
//   黄叛走高线：俯冲砸落氧化铜瓦挑台（firstCopperRoof）→ 蹬瓦腾空单手勾住 Create 6.0 高空 chain_conveyor 铁链滑索
//   （Span 1 + 凌空跨中继链轮 + Span 2）→ 甩身大跃稳踏井北龙门南挑蹬跳台（gantryLaunch）→ 凌空俯冲扎入粗糙塌陷竖井核心；
//   刘心忠走下线：高速切入连踏三座 5m 旋转大水车轮顶（含 waterwheelRimPad）借转轮切向力二次冲天腾跃 → 落踏龙门台西侧 → 先一步扎入竖井。
import type { V3 } from '@engine/model/parts.tsx';
import { clamp01, lerp, lerpV, rad, smoothstep01 } from '@engine/core/数学.ts';
import { standPose, type FigurePose } from '@库/角色/骨架姿势.ts';
import { liuHeight } from '../../../../角色/追兵姿势.ts';
import { PARKOUR_LANDMARK_ANCHORS } from '../../../../地点/边城/布局/地标动力.ts';
import { groundZ } from '../../边城下坠/编排.ts';
import { D2R, add, sub, town } from './工具.ts';
import { poolJump, type PoolJump } from './落水.ts';
import { chaseSpeed } from '../../../../地点/古城4x/布局/强者.ts';
import { cues } from './时间线.ts';
import { faceShaft, huangStand, liuStand, shaftMouth, WALK } from './站位.ts';

// ---------- 姿势插值工具 ----------
type PosePart = Partial<FigurePose>;
const FIELDS = [
  'pitch',
  'squash',
  'headPitch',
  'headYaw',
  'legR',
  'legL',
  'armR',
  'armL',
  'armRRoll',
  'armLRoll',
  'armRYaw',
  'armLYaw',
  'yaw',
  'twist',
  'legRRoll',
  'legLRoll',
  'kneeR',
  'kneeL',
  'elbowR',
  'elbowL',
  'ground',
] as const;

const blend = (keys: [number, PosePart][], t: number, base: FigurePose): FigurePose => {
  const out: FigurePose = { ...base, loc: [...base.loc] };
  for (const field of FIELDS) {
    const pts = keys.filter(([, k]) => k[field] !== undefined).map(([t0, k]) => [t0, k[field] as number] as [number, number]);
    if (!pts.length) continue;
    let value = pts[pts.length - 1]![1];
    if (t <= pts[0]![0]) value = pts[0]![1];
    else
      for (let i = 1; i < pts.length; i++)
        if (t <= pts[i]![0]) {
          value = lerp(pts[i - 1]![1], pts[i]![1], smoothstep01((t - pts[i - 1]![0]) / (pts[i]![0] - pts[i - 1]![0])));
          break;
        }
    (out as Record<string, unknown>)[field] = value;
  }
  return out;
};

const swayArms = (pose: FigurePose, t: number, phase: number): FigurePose => {
  const tickCount = t * 20 + phase;
  const z = (Math.cos(tickCount * 0.09) * 0.05 + 0.05) / D2R;
  const x = (Math.sin(tickCount * 0.067) * 0.05) / D2R;
  return { ...pose, armR: pose.armR + x, armL: pose.armL - x, armRRoll: pose.armRRoll - z, armLRoll: pose.armLRoll - z };
};

const mixPose = (a: FigurePose, b: FigurePose, k: number): FigurePose => {
  const s = smoothstep01(k);
  const yawDiff = ((((b.yaw ?? 0) - (a.yaw ?? 0) + 540) % 360) - 180);
  return {
    loc: lerpV(a.loc, b.loc, s),
    pitch: lerp(a.pitch, b.pitch, s),
    squash: lerp(a.squash, b.squash, s),
    headPitch: lerp(a.headPitch, b.headPitch, s),
    headYaw: lerp(a.headYaw, b.headYaw, s),
    legR: lerp(a.legR, b.legR, s),
    legL: lerp(a.legL, b.legL, s),
    armR: lerp(a.armR, b.armR, s),
    armRRoll: lerp(a.armRRoll, b.armRRoll, s),
    armL: lerp(a.armL, b.armL, s),
    armLRoll: lerp(a.armLRoll, b.armLRoll, s),
    kneeR: lerp(a.kneeR ?? 0, b.kneeR ?? 0, s),
    kneeL: lerp(a.kneeL ?? 0, b.kneeL ?? 0, s),
    elbowR: lerp(a.elbowR ?? 0, b.elbowR ?? 0, s),
    elbowL: lerp(a.elbowL ?? 0, b.elbowL ?? 0, s),
    ground: lerp(a.ground ?? 1, b.ground ?? 1, s),
    yaw: (a.yaw ?? 0) + yawDiff * s,
    twist: lerp(a.twist ?? 0, b.twist ?? 0, s),
    legRRoll: lerp(a.legRRoll ?? 0, b.legRRoll ?? 0, s),
    legLRoll: lerp(a.legLRoll ?? 0, b.legLRoll ?? 0, s),
    armRYaw: lerp(a.armRYaw ?? 0, b.armRYaw ?? 0, s),
    armLYaw: lerp(a.armLYaw ?? 0, b.armLYaw ?? 0, s),
  };
};

// ---------- 纯数学手部握持点正算（严格同 库/角色/骨架.tsx handMatrix，用于把黄叛右手精准锁到铁链滑索上） ----------
const rotX = (v: V3, deg: number): V3 => {
  const r = rad(deg);
  const c = Math.cos(r);
  const s = Math.sin(r);
  return [v[0], v[1] * c - v[2] * s, v[1] * s + v[2] * c];
};
const rotY = (v: V3, deg: number): V3 => {
  const r = rad(deg);
  const c = Math.cos(r);
  const s = Math.sin(r);
  return [v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c];
};
const rotZ = (v: V3, deg: number): V3 => {
  const r = rad(deg);
  const c = Math.cos(r);
  const s = Math.sin(r);
  return [v[0] * c - v[1] * s, v[0] * s + v[1] * c, v[2]];
};

/** 算右手握持点相对 pose.loc 脚底的精确世界坐标偏移（米，零 three 依赖） */
export const rightHandOffset = (pose: FigurePose, height = 1.875): V3 => {
  const reach = (a: number, knee: number) => 6 * Math.cos(rad(a + pose.pitch)) + 6 * Math.cos(rad(a + pose.pitch - knee));
  const grounded = Math.max(3, reach(pose.legR, pose.kneeR ?? 0), reach(pose.legL, pose.kneeL ?? 0));
  const hip = 12 + (pose.ground ?? 1) * (grounded - 12);
  let v: V3 = [0, 0, -5]; // 肘下 5px（ELBOW - 9）
  v = rotX(v, pose.elbowR ?? 0);
  v = [v[0], v[1], v[2] - 4]; // -ELBOW
  // YXZ Euler (armR, armRRoll, 0) = Ry(armRRoll) * Rx(armR) * v
  v = rotX(v, pose.armR);
  v = rotY(v, pose.armRRoll);
  if (pose.armRYaw) v = rotZ(v, pose.armRYaw);
  v = [v[0] + 6, v[1], v[2] + 22]; // 右肩位置
  if (pose.twist) v = rotZ(v, pose.twist);
  v = [v[0], v[1], (v[2] - 12) * pose.squash];
  v = rotX(v, pose.pitch);
  v = [v[0], v[1], v[2] + hip * pose.squash];
  const scale = height / 32;
  v = [v[0] * scale, v[1] * scale, v[2] * scale];
  if (pose.yaw) v = rotZ(v, pose.yaw);
  return v;
};

// ---------- 城墙前半段站位与对话姿势（0～5.92s 与旧版 100% 一致） ----------
const huangShaftGaze = faceShaft(huangStand);
const huangBase: FigurePose = { ...standPose(huangStand), yaw: huangShaftGaze.yaw, headPitch: huangShaftGaze.pitch, armL: 8, armLRoll: -4, armR: 0 };
const huangStandPose: PosePart = { yaw: huangShaftGaze.yaw, pitch: 0, armL: 8, armLYaw: 0, armLRoll: -4, armR: 0, armRRoll: 0, armRYaw: 0, headYaw: 0, headPitch: huangShaftGaze.pitch };
const HUANG_KEYS: [number, PosePart][] = [
  [0, huangStandPose],
  [cues.huangSpeaks - 0.1, huangStandPose],
  [cues.huangSpeaks + 0.35, { headYaw: -24, headPitch: huangShaftGaze.pitch + 4, armL: 58, armLYaw: 10, armLRoll: -6 }],
  [cues.chaseCue - 0.35, { yaw: huangShaftGaze.yaw, headYaw: -10, armL: 58, armR: 0, armRRoll: 0 }],
  [cues.chaseCue, { yaw: huangShaftGaze.yaw + 34, headYaw: 26, headPitch: 2, armL: 14, armLYaw: 0, armR: 96, armRRoll: -10 }],
  [cues.chaseCue + 0.3, { armR: 58 }],
  [cues.chaseCue + 0.55, { armR: 92 }],
  [cues.huangDone - 0.2, { yaw: huangShaftGaze.yaw + 20, headYaw: 10, armR: 30, armRRoll: 0 }],
  [cues.huangTakeoff - 0.14, { yaw: 168, pitch: -12, armL: 24, armLYaw: 0, armLRoll: -4, armR: 28, headYaw: 0, headPitch: -12 }],
];

const liuShaftGaze = faceShaft(liuStand);
const liuBase: FigurePose = { ...standPose(liuStand), yaw: liuShaftGaze.yaw, headPitch: liuShaftGaze.pitch, armR: 14, armRRoll: 0, armL: 0 };
const liuStandPose: PosePart = { yaw: liuShaftGaze.yaw, armR: 14, armRRoll: 0, armL: 0, armLRoll: 0, headPitch: liuShaftGaze.pitch, headYaw: 0, pitch: 0 };
const LIU_KEYS: [number, PosePart][] = [
  [0, liuStandPose],
  [cues.huangSpeaks + 0.2, liuStandPose],
  [cues.huangSpeaks + 0.7, { headYaw: 28, headPitch: 0 }],
  [cues.chaseCue + 0.15, { headYaw: 26, headPitch: 0 }],
  [cues.chaseCue + 0.32, { headPitch: -16 }],
  [cues.chaseCue + 0.5, { headPitch: 0, headYaw: 10 }],
  [cues.liuTakeoff - 0.35, { yaw: 168, headYaw: 0, headPitch: -8, armL: 0 }],
  [cues.liuTakeoff - 0.12, { yaw: 168, pitch: -12, armL: 26, armR: 24, headYaw: 0, headPitch: -12 }],
];

// 保留旧导出签名以免任何历史工具报错（画面已撤除跳水池水花）
const legacyJump = (standPos: V3, takeoffSec: number) => {
  const local = sub(standPos, town(0, 0, 0));
  return poolJump({ takeoffSec, x: local[0], y: local[1], vz0: 0.42, vh0: 0.48, wadeDelay: 0.1, topSpeed: chaseSpeed.elite });
};
const LEGACY_LIU_JUMP = legacyJump(liuStand, cues.liuTakeoff);
const LEGACY_HUANG_JUMP = legacyJump(huangStand, cues.huangTakeoff);
export const leaderPoolJump = (who: '刘' | '黄'): PoolJump => (who === '刘' ? LEGACY_LIU_JUMP : LEGACY_HUANG_JUMP);

// ---------- 边城跑酷统一实心锚点（直接消费 B2 PARKOUR_LANDMARK_ANCHORS，零手抄魔数！） ----------
const ANCHORS = PARKOUR_LANDMARK_ANCHORS;
// 北工坊氧化铜瓦挑台露天南半边（x∈[18,21], y∈[176,178], z=15.5 实心顶面，头顶 100% 无北天桥遮挡）
const COPPER_LAND_LOCAL: V3 = [ANCHORS.firstCopperRoof[0] + 0.7, ANCHORS.firstCopperRoof[1] - 1.0, ANCHORS.firstCopperRoof[2]];
// 三座 5m 旋转大水车精确轮顶踏点（轴心 [15.5, wy+0.5, 4.5]，半径 2.438 → 轮顶 6.94）
const WHEEL_1_LOCAL: V3 = [ANCHORS.canalLargeWaterwheels[0]![0] + 0.5, ANCHORS.canalLargeWaterwheels[0]![1] + 0.5, ANCHORS.waterwheelRimPad[2]];
const WHEEL_2_LOCAL: V3 = [ANCHORS.canalLargeWaterwheels[1]![0] + 0.5, ANCHORS.canalLargeWaterwheels[1]![1] + 0.5, ANCHORS.waterwheelRimPad[2]];
const WHEEL_3_LOCAL: V3 = ANCHORS.waterwheelRimPad;
// 井北龙门南挑实心工业铁台（x∈[3,6], y∈[112,114], z=11.2）：黄叛踏中心、刘心忠踏西侧，错位 0.8m 零碰撞
const HUANG_GANTRY_LOCAL: V3 = ANCHORS.gantryLaunch;
const LIU_GANTRY_LOCAL: V3 = [ANCHORS.gantryLaunch[0] - 0.8, ANCHORS.gantryLaunch[1] + 0.2, ANCHORS.gantryLaunch[2]];
// 粗糙塌陷竖井核心净空扎入点（井心 [-0.5, 100.5]，核心净空 r <= 2.05m 零刮壁）
const LIU_SHAFT_ENTRY_LOCAL: V3 = [ANCHORS.shaftCenter[0] - 0.35, ANCHORS.shaftCenter[1] - 0.2, ANCHORS.shaftCenter[2]];
const HUANG_SHAFT_ENTRY_LOCAL: V3 = [ANCHORS.shaftCenter[0] + 0.4, ANCHORS.shaftCenter[1] + 0.3, ANCHORS.shaftCenter[2]];

// 6-二人登场 末帧 → 6-追进竖井 首帧的物理无缝衔接点（城墙内沿跃出后高空俯冲至铜瓦屋顶/运河上空）
const LIU_WALL_EDGE_LOCAL: V3 = [20.5, 196.9, WALK];
const HUANG_WALL_EDGE_LOCAL: V3 = [22.0, 196.9, WALK];
const LIU_HANDOFF_LOCAL: V3 = [17.4, 174.5, 15.6]; // 越过 y=178..182 北天桥顶 z=18.8 后顺势俯冲切向第 1 座大水车
const HUANG_HANDOFF_LOCAL: V3 = [20.1, 183.6, 22.8]; // 俯冲逼近氧化铜瓦挑台 COPPER_LAND_LOCAL

// ---------- 抛物线与 Create 6.0 高空滑索西股铁链精确采样 ----------
const arcPoint = (a: V3, b: V3, lift: number, u: number): V3 => {
  const s = clamp01(u);
  return [lerp(a[0], b[0], s), lerp(a[1], b[1], s), lerp(a[2], b[2], s) + 4 * lift * s * (1 - s)];
};

const cubicPoint = (p0: V3, p1: V3, p2: V3, p3: V3, u: number): V3 => {
  const s = clamp01(u);
  const inv = 1 - s;
  const b0 = inv * inv * inv;
  const b1 = 3 * inv * inv * s;
  const b2 = 3 * inv * s * s;
  const b3 = s * s * s;
  return [
    b0 * p0[0] + b1 * p1[0] + b2 * p2[0] + b3 * p3[0],
    b0 * p0[1] + b1 * p1[1] + b2 * p2[1] + b3 * p3[1],
    b0 * p0[2] + b1 * p1[2] + b2 * p2[2] + b3 * p3[2],
  ];
};

const yawAlong = (a: V3, b: V3): number => Math.atan2(-(b[0] - a[0]), b[1] - a[1]) / D2R;

/** 严格按 机械动力/渲染器.tsx ZipLineLayer 公式求西股铁链（side = -1，halfTrack = 0.72）精确坐标（边城局部） */
const zipWestChainLocal = (from: V3, to: V3, sag: number, u: number): V3 => {
  const s = clamp01(u);
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const dz = to[2] - from[2];
  const horiz = Math.hypot(dx, dy) || 1;
  const perpX = -dy / horiz;
  const perpY = dx / horiz;
  const side = -1;
  const halfTrack = 0.72;
  return [
    from[0] + dx * s + perpX * halfTrack * side,
    from[1] + dy * s + perpY * halfTrack * side,
    from[2] + dz * s - 4 * sag * s * (1 - s),
  ];
};

// 黄叛滑索时间段（相对 cues.cutToPit；结合链轮 28rpm 动态位移速度 2.785m/s 避开全部滑动纸箱）：
// - Span 1 西股铁链 [16.5,172,19] → [16.5,152,15.5] (sag=0.26)：u ∈ [0.50, 0.88] → y: 162.0 → 154.4（避开 0.53s 时位于 y≈164.8 的 pkg2 与 0.85s 位于 y≈152.4 的 pkg1）
// - 凌空向西外摆飞跃过 y=152 中继链轮与 0.98s 位于 y≈148.7 的 Span 2 pkg2
// - Span 2 西股铁链 [16.5,152,15.5] → [16.5,132,14] (sag=0.24)：u ∈ [0.30, 0.65] → y: 146.0 → 139.0（避开 pkg2 与 1.33s 位于 y≈136.5 的 pkg1，全线零穿箱！）
export const HUANG_ZIP_SPAN1 = { start: 0.56, end: 0.82, u0: 0.5, u1: 0.88 } as const;
export const HUANG_ZIP_SPAN2 = { start: 1.0, end: 1.32, u0: 0.3, u1: 0.65 } as const;

const span1ChainLocal = (s: number): V3 => zipWestChainLocal(ANCHORS.zipNorthPulley, ANCHORS.zipMidCanalPulley, 0.26, s);
const span2ChainLocal = (s: number): V3 => zipWestChainLocal(ANCHORS.zipMidCanalPulley, ANCHORS.zipSouthPulley, 0.24, s);

// 导出滑索右手精确世界坐标（供 画面.tsx 在抓索点渲染克制金属火星与测试验证）
export const huangZipHandWorldAt = (t: number): V3 | null => {
  const u = t - cues.cutToPit;
  if (u >= HUANG_ZIP_SPAN1.start && u <= HUANG_ZIP_SPAN1.end) {
    const f = (u - HUANG_ZIP_SPAN1.start) / (HUANG_ZIP_SPAN1.end - HUANG_ZIP_SPAN1.start);
    return town(...span1ChainLocal(lerp(HUANG_ZIP_SPAN1.u0, HUANG_ZIP_SPAN1.u1, f)));
  }
  if (u >= HUANG_ZIP_SPAN2.start && u <= HUANG_ZIP_SPAN2.end) {
    const f = (u - HUANG_ZIP_SPAN2.start) / (HUANG_ZIP_SPAN2.end - HUANG_ZIP_SPAN2.start);
    return town(...span2ChainLocal(lerp(HUANG_ZIP_SPAN2.u0, HUANG_ZIP_SPAN2.u1, f)));
  }
  return null;
};

// 导出刘心忠连踏三座大水车及两人在龙门台的爆发时刻（供 画面.tsx 借力气环与声音 cue 精准同步）
export const PARKOUR_BEATS = {
  // 6-二人登场 城墙跃出
  liuWallRunStart: cues.setOff + 0.03,
  liuWallTakeoff: cues.liuTakeoff,
  huangWallRunStart: cues.huangTakeoff - 0.24,
  huangWallTakeoff: cues.huangTakeoff,
  // 6-追进竖井 段内秒（相对 cues.cutToPit）
  huangCopperLand: 0.22,
  huangCopperLaunch: 0.28,
  huangZip1Grab: HUANG_ZIP_SPAN1.start,
  huangZip1Release: HUANG_ZIP_SPAN1.end,
  huangZip2Grab: HUANG_ZIP_SPAN2.start,
  huangZip2Release: HUANG_ZIP_SPAN2.end,
  huangGantryLand: 1.74,
  huangGantryLaunch: 1.88,
  huangShaftCross: 2.24,
  liuWheel1Hit: 0.34,
  liuWheel2Hit: 0.72,
  liuWheel3Hit: 1.12,
  liuWheel3Launch: 1.2,
  liuGantryLand: 1.56,
  liuGantryLaunch: 1.66,
  liuShaftCross: 2.02,
} as const;

export const LIU_WHEEL_BOOSTS: readonly { sec: number; pos: V3 }[] = [
  { sec: cues.cutToPit + PARKOUR_BEATS.liuWheel1Hit, pos: town(...WHEEL_1_LOCAL) },
  { sec: cues.cutToPit + PARKOUR_BEATS.liuWheel2Hit, pos: town(...WHEEL_2_LOCAL) },
  { sec: cues.cutToPit + PARKOUR_BEATS.liuWheel3Hit, pos: town(...WHEEL_3_LOCAL) },
];

// ---------- 各类高燃立体跑酷专用姿势模板 ----------
const heightOf = (who: '刘' | '黄') => (who === '刘' ? liuHeight : 1.875);

/** 城墙蹬垛高空俯冲姿态（前倾流线、一膝前收一腿后掠、手持兵器贴身收掠） */
const diveFlightPose = (loc: V3, yaw: number, progress: number, who: '刘' | '黄'): FigurePose => {
  const k = clamp01(progress);
  const legSwap = Math.sin(k * Math.PI * 0.85);
  return {
    ...standPose(loc),
    yaw,
    ground: 0,
    pitch: lerp(-24, -34, k),
    headPitch: lerp(12, 22, k),
    headYaw: 0,
    twist: who === '黄' ? 10 : -8,
    legR: lerp(38, 12, k) + 12 * legSwap,
    kneeR: lerp(56, 48, k),
    legL: lerp(-36, -44, k),
    kneeL: lerp(42, 68, k),
    armR: who === '刘' ? -22 : lerp(36, -28, k),
    elbowR: who === '刘' ? 68 : 44,
    armRRoll: who === '刘' ? 6 : -14,
    armL: who === '黄' ? -18 : lerp(48, 22, k),
    elbowL: 52,
    armLRoll: -12,
  };
};

/** 蹬踏蓄力微屈姿态（落地缓冲或起跳压低蓄力，脚底 100% 实踩地面 ground = 1） */
const plantLaunchPose = (loc: V3, yaw: number, k01: number, who: '刘' | '黄'): FigurePose => {
  const k = clamp01(k01);
  // k=0 刚落脚压深，k=1 猛蹬伸展弹出
  const crouch = Math.sin(k * Math.PI);
  return {
    ...standPose(loc),
    yaw,
    ground: 1,
    squash: 1 - 0.1 * crouch,
    pitch: lerp(-26, -34, k),
    headPitch: lerp(18, 26, k),
    headYaw: 0,
    twist: who === '黄' ? 12 : -10,
    legR: lerp(44, -22, k),
    kneeR: lerp(68, 22, k),
    legL: lerp(-18, 52, k),
    kneeL: lerp(52, 74, k),
    armR: who === '刘' ? -18 : lerp(-28, 72, k),
    elbowR: who === '刘' ? 66 : 70,
    armRRoll: 6,
    armL: lerp(52, -26, k),
    elbowL: 64,
    armLRoll: 4,
  };
};

/** 腾空大跨步爆发跃姿（劈腿舒展、高速向前压身） */
const vaultLeapPose = (loc: V3, yaw: number, u: number, who: '刘' | '黄', flipBias = 0): FigurePose => {
  const s = clamp01(u);
  return {
    ...standPose(loc),
    yaw,
    ground: 0,
    pitch: lerp(-28, -22, s) - flipBias * Math.sin(s * Math.PI),
    headPitch: lerp(20, 14, s),
    headYaw: 0,
    twist: (who === '黄' ? 14 : -14) * (1 - 0.4 * s),
    legR: lerp(54, -14, s),
    kneeR: lerp(66, 36, s),
    legL: lerp(-46, 48, s),
    kneeL: lerp(38, 68, s),
    armR: who === '刘' ? -18 + 10 * s : lerp(92, 138, s),
    elbowR: who === '刘' ? 66 : lerp(46, 28, s),
    armRRoll: who === '刘' ? 6 : 10,
    armL: who === '黄' ? lerp(-24, -40, s) : lerp(74, -22, s),
    elbowL: 58,
    armLRoll: -14,
  };
};

/** 黄叛 Create 6.0 高空铁链滑索单手抓吊高速飞掠姿（自动精确反推 loc，使右手掌心严丝合缝握住西股铁链下沿、头肩完全在链下清晰舒展！） */
const huangZipPoseOnChain = (chainLocal: V3, progress: number, speedSway: number): FigurePose => {
  const s = clamp01(progress);
  const basePose: FigurePose = {
    ...standPose([0, 0, 0]),
    // 面朝南偏西 16° + 胸口舒展拧向右肩，右手笔直向前上方拉紧西股铁链，头与躯干稳悬链下 0.45m 零遮挡、零擦链
    yaw: 164,
    twist: 30,
    ground: 0,
    squash: 1,
    pitch: -28 - 4 * Math.sin(s * Math.PI) + speedSway,
    headPitch: 20,
    headYaw: -22,
    // 右臂拉直前上伸抓铁链（armR=150°、elbowR=6°、略外展 armRRoll=-6°，在俯拍视角下与头部完全分离、一眼看清抓索动作！）
    armR: 150,
    elbowR: 6,
    armRRoll: -6,
    armRYaw: 4,
    // 左手持弓向后下方展开保持高速平衡
    armL: -42 + 10 * Math.sin(s * Math.PI * 2),
    elbowL: 44,
    armLRoll: -30,
    armLYaw: -12,
    // 双腿随 45m/s 强风向后掠起微屈，充满高速滑索动感
    legR: -28 - 8 * Math.sin(s * Math.PI),
    kneeR: 48,
    legL: -48 + 8 * Math.sin(s * Math.PI),
    kneeL: 68,
    legRRoll: -4,
    legLRoll: -4,
  };
  const handOff = rightHandOffset(basePose, heightOf('黄'));
  const chainWorld = town(...chainLocal);
  return {
    ...basePose,
    loc: [chainWorld[0] - handOff[0], chainWorld[1] - handOff[1], chainWorld[2] - 0.04 - handOff[2]],
  };
};

// ---------- 入井后的原版重力下坠表（保留 1 处原版下落公式以匹配 pipeline/检查/副本表.tsv 登记） ----------
const shaftDropTables = new Map<number, number[]>();
const shaftDropTable = (vz0: number): number[] => {
  const cached = shaftDropTables.get(vz0);
  if (cached) return cached;
  const out: number[] = [0];
  let z = 0;
  let vz = vz0;
  for (let k = 0; k < 100; k++) {
    z += vz;
    vz = (vz - 0.08) * 0.98;
    out.push(z);
  }
  shaftDropTables.set(vz0, out);
  return out;
};
const shaftDropAt = (vz0: number, sec: number): number => {
  const table = shaftDropTable(vz0);
  const k = Math.max(0, sec) * 20;
  const i = Math.min(Math.floor(k), table.length - 2);
  return lerp(table[i]!, table[i + 1]!, k - i);
};

// ---------- 6-二人登场 末 2 秒方案 A：城墙内沿助跑两步 + 腾空斜跃俯冲（无跳水池！） ----------
const wallTakeoffState = (
  who: '刘' | '黄',
  keys: [number, PosePart][],
  base: FigurePose,
  t: number,
  phase: number,
  standPos: V3,
  edgeLocal: V3,
  handoffLocal: V3,
  runStart: number,
  takeoffSec: number,
): Person => {
  let pose = blend(keys, t, base);
  pose = swayArms(pose, t, phase);
  if (t <= runStart) return { pose: { ...pose, loc: [...standPos] }, present: true };

  const standLocal = sub(standPos, town(0, 0, 0));
  const jumpYaw = yawAlong(edgeLocal, handoffLocal);

  // 1. 走道内沿最后 0.20~0.24s 爆发助跑两步直冲内沿并蹬砖起跳
  if (t < takeoffSec) {
    const u = clamp01((t - runStart) / (takeoffSec - runStart));
    const curLocal = lerpV(standLocal, edgeLocal, u * u * (3 - 2 * u));
    const runLoc = town(...curLocal);
    const stepCycle = Math.sin(u * Math.PI * 2);
    const dashPose: FigurePose = {
      ...standPose(runLoc),
      yaw: jumpYaw,
      ground: 1,
      squash: 1 - 0.08 * smoothstep01((u - 0.65) / 0.35),
      pitch: lerp(-8, -28, u),
      headPitch: lerp(-8, 14, u),
      headYaw: 0,
      legR: 48 * stepCycle,
      kneeR: 46 + 22 * Math.max(0, -stepCycle),
      legL: -48 * stepCycle,
      kneeL: 46 + 22 * Math.max(0, stepCycle),
      armR: who === '刘' ? -14 : -46 * stepCycle,
      elbowR: who === '刘' ? 64 : 74,
      armRRoll: 4,
      armL: 46 * stepCycle,
      elbowL: 74,
      armLRoll: 4,
    };
    return { pose: mixPose({ ...pose, loc: runLoc }, dashPose, smoothstep01(u / 0.35)), present: true };
  }

  // 2. 离开城墙内沿：凌空大抛物线俯冲切向西南下方铜瓦屋顶 / 东运河高空（z=28.5 → handoffLocal，高出 y=178..182 北天桥零碰擦！）
  const flightDur = cues.cutToPit - takeoffSec;
  const u = clamp01((t - takeoffSec) / flightDur);
  // 起跳瞬间略微向上腾跃（lift = 3.2m，清晰看见纵身跃起剪影），随后加速俯冲切向下方边城机械群
  const posLocal = arcPoint(edgeLocal, handoffLocal, who === '刘' ? 3.0 : 3.4, u);
  return { pose: diveFlightPose(town(...posLocal), jumpYaw, u, who), present: true };
};

// ---------- 6-追进竖井：黄叛高空机械动力立体跑酷（铜瓦 → Create 6.0 滑索 → 龙门台 → 扎井） ----------
const huangParkourAt = (t: number): Person => {
  const u = Math.max(0, t - cues.cutToPit);
  const b = PARKOUR_BEATS;

  // 1. [0.00 → 0.22s] 承接城墙俯冲砸落北工坊实心氧化铜瓦挑台 COPPER_LAND_LOCAL [19.2, 177.0, 15.5]
  if (u < b.huangCopperLand) {
    const k = u / b.huangCopperLand;
    const pos = arcPoint(HUANG_HANDOFF_LOCAL, COPPER_LAND_LOCAL, 0.55, k);
    const yaw = yawAlong(HUANG_HANDOFF_LOCAL, COPPER_LAND_LOCAL);
    const fly = diveFlightPose(town(...pos), yaw, 0.7 + 0.3 * k, '黄');
    const preLand = plantLaunchPose(town(...pos), yaw, 0, '黄');
    return { pose: k > 0.7 ? mixPose(fly, preLand, (k - 0.7) / 0.3) : fly, present: true };
  }

  // 2. [0.22 → 0.28s] 铜瓦挑台微屈蓄力大力蹬瓦（脚底严格踩实 z = 15.5）
  if (u < b.huangCopperLaunch) {
    const k = (u - b.huangCopperLand) / (b.huangCopperLaunch - b.huangCopperLand);
    const grabChain = span1ChainLocal(HUANG_ZIP_SPAN1.u0);
    const yaw = yawAlong(COPPER_LAND_LOCAL, grabChain);
    return { pose: plantLaunchPose(town(...COPPER_LAND_LOCAL), yaw, k, '黄'), present: true };
  }

  // 3. [0.28 → 0.56s] 蹬瓦爆发前跃，先向西上方大弧绕过 y=172 悬臂立柱、北链轮托座与 0.53s 位于 y≈164.8 的悬挂纸箱，再斜切抓向 y=162.0 的 Span 1 西股铁链
  const grab1Pose = huangZipPoseOnChain(span1ChainLocal(HUANG_ZIP_SPAN1.u0), 0, 0);
  const grab1Local = sub(grab1Pose.loc, town(0, 0, 0));
  if (u < b.huangZip1Grab) {
    const k = (u - b.huangCopperLaunch) / (b.huangZip1Grab - b.huangCopperLaunch);
    // 用三次贝塞尔绕开东岸立柱与 x=15.78, y=164.8 的捆扎纸箱，后段从西股铁链下方（z≈15.2，头肩低于铁链 z≈17.0）伸手向上扣链，彻底零穿箱、零铁链穿脸/胸
    const pos = cubicPoint(
      COPPER_LAND_LOCAL,
      [13.8, 173.2, 18.2],
      [13.6, 163.8, 15.1],
      grab1Local,
      k,
    );
    const yaw = yawAlong(COPPER_LAND_LOCAL, grab1Local);
    const leap = vaultLeapPose(town(...pos), yaw, k, '黄');
    return { pose: k > 0.65 ? mixPose(leap, { ...grab1Pose, loc: town(...pos) }, (k - 0.65) / 0.35) : leap, present: true };
  }

  // 4. [0.56 → 0.82s] Create 6.0 滑索 Span 1 高速飞掠（右手精确咬死西股铁链！）
  if (u <= b.huangZip1Release) {
    const k = (u - b.huangZip1Grab) / (b.huangZip1Release - b.huangZip1Grab);
    const s = lerp(HUANG_ZIP_SPAN1.u0, HUANG_ZIP_SPAN1.u1, k);
    return { pose: huangZipPoseOnChain(span1ChainLocal(s), k, 2 * Math.sin(k * Math.PI)), present: true };
  }

  // 5. [0.82 → 1.00s] 凌空向西外摆飞跃过 y=152 中继链轮座与 y≈148.7 动态纸箱，再切入 y=146.0 的 Span 2 西股铁链
  const rel1Pose = huangZipPoseOnChain(span1ChainLocal(HUANG_ZIP_SPAN1.u1), 1, 0);
  const grab2Pose = huangZipPoseOnChain(span2ChainLocal(HUANG_ZIP_SPAN2.u0), 0, 0);
  const rel1Local = sub(rel1Pose.loc, town(0, 0, 0));
  const grab2Local = sub(grab2Pose.loc, town(0, 0, 0));
  if (u < b.huangZip2Grab) {
    const k = (u - b.huangZip1Release) / (b.huangZip2Grab - b.huangZip1Release);
    const posLocal = cubicPoint(
      rel1Local,
      [13.6, 152.2, 16.5],
      [13.8, 147.6, 15.8],
      grab2Local,
      k,
    );
    const hop = vaultLeapPose(town(...posLocal), 174, k, '黄', 8);
    if (k < 0.25) return { pose: mixPose({ ...rel1Pose, loc: town(...posLocal) }, hop, k / 0.25), present: true };
    if (k > 0.72) return { pose: mixPose(hop, { ...grab2Pose, loc: town(...posLocal) }, (k - 0.72) / 0.28), present: true };
    return { pose: hop, present: true };
  }

  // 6. [1.00 → 1.32s] Create 6.0 滑索 Span 2 高速冲刺滑掠（脚下正同步掠过刘心忠踩踏的第 3 座 5m 大水车！）
  if (u <= b.huangZip2Release) {
    const k = (u - b.huangZip2Grab) / (b.huangZip2Release - b.huangZip2Grab);
    const s = lerp(HUANG_ZIP_SPAN2.u0, HUANG_ZIP_SPAN2.u1, k);
    return { pose: huangZipPoseOnChain(span2ChainLocal(s), k, -2 * Math.sin(k * Math.PI)), present: true };
  }

  // 7. [1.32 → 1.74s] 爆发向西甩离滑索（彻底避开前方 y≈136.5 纸箱），凌空高弧飞越龙门箱形桁架上空（z > 14.5），从龙门南侧净空直踏实心铁台 gantryLaunch [4.5, 112.5, 11.2]
  const rel2Pose = huangZipPoseOnChain(span2ChainLocal(HUANG_ZIP_SPAN2.u1), 1, 0);
  const rel2Local = sub(rel2Pose.loc, town(0, 0, 0));
  if (u < b.huangGantryLand) {
    const k = (u - b.huangZip2Release) / (b.huangGantryLand - b.huangZip2Release);
    const posLocal = cubicPoint(
      rel2Local,
      [11.6, 130.5, 19.2],
      [6.2, 111.6, 16.8],
      HUANG_GANTRY_LOCAL,
      k,
    );
    const yaw = yawAlong(rel2Local, HUANG_GANTRY_LOCAL);
    const leap = vaultLeapPose(town(...posLocal), yaw, k, '黄', 12);
    if (k < 0.18) return { pose: mixPose({ ...rel2Pose, loc: town(...posLocal) }, leap, k / 0.18), present: true };
    if (k > 0.78) return { pose: mixPose(leap, plantLaunchPose(town(...posLocal), yaw, 0, '黄'), (k - 0.78) / 0.22), present: true };
    return { pose: leap, present: true };
  }

  // 8. [1.74 → 1.88s] 龙门南挑实心工业铁台微屈蓄蹬（z = 11.2 严实踩地）
  const diveYaw = yawAlong(HUANG_GANTRY_LOCAL, HUANG_SHAFT_ENTRY_LOCAL);
  if (u < b.huangGantryLaunch) {
    const k = (u - b.huangGantryLand) / (b.huangGantryLaunch - b.huangGantryLand);
    return { pose: plantLaunchPose(town(...HUANG_GANTRY_LOCAL), diveYaw, k, '黄'), present: true };
  }

  // 9. [1.88 → 2.24s] 凌空俯冲弧直指粗糙竖井核心净空 HUANG_SHAFT_ENTRY_LOCAL [-0.1, 100.8, 0.5]
  if (u < b.huangShaftCross) {
    const k = (u - b.huangGantryLaunch) / (b.huangShaftCross - b.huangGantryLaunch);
    const posLocal = arcPoint(HUANG_GANTRY_LOCAL, HUANG_SHAFT_ENTRY_LOCAL, 2.2, k);
    return { pose: diveFlightPose(town(...posLocal), diveYaw, k, '黄'), present: true };
  }

  // 10. [2.24s 以后] 穿过粗糙竖井口沿原版重力高速直坠深井下 30m 隐出
  const dropSec = u - b.huangShaftCross;
  const dz = shaftDropAt(-1.65, dropSec);
  const loc = town(HUANG_SHAFT_ENTRY_LOCAL[0], HUANG_SHAFT_ENTRY_LOCAL[1], HUANG_SHAFT_ENTRY_LOCAL[2] + dz);
  const fallPose: FigurePose = {
    ...diveFlightPose(loc, diveYaw, 1, '黄'),
    pitch: -8,
    armR: 158,
    elbowR: 22,
    armL: 152,
    elbowL: 26,
    legR: 24,
    kneeR: 48,
    legL: -18,
    kneeL: 64,
  };
  return { pose: fallPose, present: loc[2] > groundZ - 30 };
};

// ---------- 6-追进竖井：刘心忠下线爆发跑酷（连踏三座 5m 旋转大水车 → 冲天腾跃龙门台 → 先入竖井） ----------
const liuParkourAt = (t: number): Person => {
  const u = Math.max(0, t - cues.cutToPit);
  const b = PARKOUR_BEATS;

  // 1. [0.00 → 0.34s] 承接城墙俯冲直扑第 1 座 5m 大水车轮顶 [15.5, 162.5, 6.94]
  if (u < b.liuWheel1Hit) {
    const k = u / b.liuWheel1Hit;
    const pos = arcPoint(LIU_HANDOFF_LOCAL, WHEEL_1_LOCAL, 0.9, k);
    const yaw = yawAlong(LIU_HANDOFF_LOCAL, WHEEL_1_LOCAL);
    const fly = diveFlightPose(town(...pos), yaw, 0.55 + 0.45 * k, '刘');
    return { pose: k > 0.72 ? mixPose(fly, plantLaunchPose(town(...pos), yaw, 0, '刘'), (k - 0.72) / 0.28) : fly, present: true };
  }

  // 2. [0.34 → 0.72s] 踏第 1 座 5m 大水车借转轮切向弹射飞越过河拱桥，直踏第 2 座大水车 [15.5, 146.5, 6.94]
  if (u < b.liuWheel2Hit) {
    const k = (u - b.liuWheel1Hit) / (b.liuWheel2Hit - b.liuWheel1Hit);
    const yaw = 180;
    if (k < 0.14) return { pose: plantLaunchPose(town(...WHEEL_1_LOCAL), yaw, k / 0.14, '刘'), present: true };
    const f = (k - 0.14) / 0.86;
    const pos = arcPoint(WHEEL_1_LOCAL, WHEEL_2_LOCAL, 3.0, f);
    const leap = vaultLeapPose(town(...pos), yaw, f, '刘');
    return { pose: f > 0.82 ? mixPose(leap, plantLaunchPose(town(...pos), yaw, 0, '刘'), (f - 0.82) / 0.18) : leap, present: true };
  }

  // 3. [0.72 → 1.12s] 踏第 2 座大水车二次冲刺，精准踩上核心第 3 座 5m 大水车轮顶 waterwheelRimPad [15.5, 130.5, 6.94]
  if (u < b.liuWheel3Hit) {
    const k = (u - b.liuWheel2Hit) / (b.liuWheel3Hit - b.liuWheel2Hit);
    const yaw = 180;
    if (k < 0.14) return { pose: plantLaunchPose(town(...WHEEL_2_LOCAL), yaw, k / 0.14, '刘'), present: true };
    const f = (k - 0.14) / 0.86;
    const pos = arcPoint(WHEEL_2_LOCAL, WHEEL_3_LOCAL, 2.8, f);
    const leap = vaultLeapPose(town(...pos), yaw, f, '刘');
    return { pose: f > 0.82 ? mixPose(leap, plantLaunchPose(town(...pos), yaw, 0, '刘'), (f - 0.82) / 0.18) : leap, present: true };
  }

  // 4. [1.12 → 1.20s] 核心第 3 座 5m 大水车轮顶 waterwheelRimPad 蓄蹬停拍（--tele 望远验收脚底严实踏轮！）
  const toGantryYaw = yawAlong(WHEEL_3_LOCAL, LIU_GANTRY_LOCAL);
  if (u < b.liuWheel3Launch) {
    const k = (u - b.liuWheel3Hit) / (b.liuWheel3Launch - b.liuWheel3Hit);
    return { pose: plantLaunchPose(town(...WHEEL_3_LOCAL), toGantryYaw, k, '刘'), present: true };
  }

  // 5. [1.20 → 1.56s] 借大水车高速切向力爆发高跃，先略偏西避开 Span 3 悬挂纸箱，飞越龙门箱形桁架上空后从南侧净空落上龙门南挑台西侧 [3.7, 112.7, 11.2]
  if (u < b.liuGantryLand) {
    const k = (u - b.liuWheel3Launch) / (b.liuGantryLand - b.liuWheel3Launch);
    const pos = cubicPoint(
      WHEEL_3_LOCAL,
      [11.4, 125.0, 17.8],
      [5.4, 111.8, 16.5],
      LIU_GANTRY_LOCAL,
      k,
    );
    const leap = vaultLeapPose(town(...pos), toGantryYaw, k, '刘', 10);
    return { pose: k > 0.8 ? mixPose(leap, plantLaunchPose(town(...pos), toGantryYaw, 0, '刘'), (k - 0.8) / 0.2) : leap, present: true };
  }

  // 6. [1.56 → 1.66s] 龙门南挑铁台西侧微屈蓄蹬（z = 11.2 实踩）
  const diveYaw = yawAlong(LIU_GANTRY_LOCAL, LIU_SHAFT_ENTRY_LOCAL);
  if (u < b.liuGantryLaunch) {
    const k = (u - b.liuGantryLand) / (b.liuGantryLaunch - b.liuGantryLand);
    return { pose: plantLaunchPose(town(...LIU_GANTRY_LOCAL), diveYaw, k, '刘'), present: true };
  }

  // 7. [1.66 → 2.02s] 先黄叛一步凌空俯冲扎入粗糙塌陷竖井核心 LIU_SHAFT_ENTRY_LOCAL [-0.85, 100.3, 0.5]
  if (u < b.liuShaftCross) {
    const k = (u - b.liuGantryLaunch) / (b.liuShaftCross - b.liuGantryLaunch);
    const pos = arcPoint(LIU_GANTRY_LOCAL, LIU_SHAFT_ENTRY_LOCAL, 2.0, k);
    return { pose: diveFlightPose(town(...pos), diveYaw, k, '刘'), present: true };
  }

  // 8. [2.02s 以后] 沿原版重力高速直坠深井隐出
  const dropSec = u - b.liuShaftCross;
  const dz = shaftDropAt(-1.65, dropSec);
  const loc = town(LIU_SHAFT_ENTRY_LOCAL[0], LIU_SHAFT_ENTRY_LOCAL[1], LIU_SHAFT_ENTRY_LOCAL[2] + dz);
  const fallPose: FigurePose = {
    ...diveFlightPose(loc, diveYaw, 1, '刘'),
    pitch: -8,
    armR: -12,
    elbowR: 58,
    armL: 152,
    elbowL: 24,
    legR: 26,
    kneeR: 52,
    legL: -18,
    kneeL: 64,
  };
  return { pose: fallPose, present: loc[2] > groundZ - 30 };
};

export type Person = { pose: FigurePose; present: boolean };

/** 供测试或辅助读两位追兵实时脚底坐标 */
export const pitGround = (who: '刘' | '黄', t: number): V3 => (who === '刘' ? liuParkourAt(t).pose.loc : huangParkourAt(t).pose.loc) as V3;

export const huangPanState = (t: number): Person =>
  t >= cues.cutToPit
    ? huangParkourAt(t)
    : wallTakeoffState('黄', HUANG_KEYS, huangBase, t, 0, huangStand, HUANG_WALL_EDGE_LOCAL, HUANG_HANDOFF_LOCAL, PARKOUR_BEATS.huangWallRunStart, cues.huangTakeoff);

export const liuXinzhongState = (t: number): Person =>
  t >= cues.cutToPit
    ? liuParkourAt(t)
    : wallTakeoffState('刘', LIU_KEYS, liuBase, t, 37, liuStand, LIU_WALL_EDGE_LOCAL, LIU_HANDOFF_LOCAL, PARKOUR_BEATS.liuWallRunStart, cues.liuTakeoff);
