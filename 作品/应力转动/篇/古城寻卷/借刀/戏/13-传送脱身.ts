// 7-传送脱身（合 2，第五轮重构，用户 12-04 第 5 / 7 条，彻底去除「假死」演戏与墙头围观）：
// - 正面按石满刻传走（0.00–1.55s）：承接 7-交手 段尾，李樱正面低姿戒备面对东侧起蓄音爆的监守者，右手扣柄、左手腰侧前自然攥紧传送石（绝不背手藏掖）；
//   于 1.10s（第 32 刻）紫光骤闪 + 128 颗原版传送粒子炸开果断传走（顿 3 帧），留足 0.50s 空巷紫粒飘散画面，观众 100% 明确他已果断撤离！
// - 贯街级音爆贯通巨沟（1.55–2.95s）：1.60s（第 34 刻）监守者轰出贯街级 sonicTrench 音爆（顿 10 帧），粗壮冷青声波柱击穿空巷并向西直贯 20+ 米，
//   将西巷尾整栋高 6 格深板岩废墟轰塌出爆楼级贯通豁口，滚滚烟海翻涌冲天！
// - 百米外东逃惊回远望烟海（2.95–6.80s）：切至百米外北墙东豁口西沿（x≈-826..-822, y=-45, z=212.35）正背对西边全力东逃的二人，
//   被身后撕破黑雾的冷青强光与扑背气浪震停急刹回头 → 同轴视线匹配中长焦望西 0.5 秒（架于 x=-894 避开 48m 雾限黑屏）就切 7-撤。
// 第六轮（用户 12-05「音频生成挺烂的，能不搞就不搞」）：删「……死了？」整句和那一镜，回头看烟交代；空巷压到 0.25 秒、音爆后静烟切掉，段长 6.8 → 4.27 秒。纯函数。
import type { V3 } from '@engine/core/坐标.ts';
import type { FigurePose } from '@库/角色/骨架姿势.ts';
import { clamp01, lerp, smoothstep01 } from '@engine/core/数学.ts';
import { sprintPose } from '@库/角色/疾跑.ts';
import { onGround, pointAt } from '@库/角色/着地.ts';
import { READY, sumLayers, wardenChain, yawToward, type WardenMove } from '@库/生物/监守者动作.ts';
import { wardenSniff } from '@库/生物/监守者招式.ts';
import type { FxLight } from '@库/特效/动态光.tsx';
import { Glow } from '@库/特效/光片项.ts';
import { hexRgb, type GlowItem } from '@库/特效/命中火花状态.ts';
import { dustColors, dustJet, type Puff } from '@库/特效/烟尘计划.ts';
import { drawBowPose } from '../../../../角色/追兵姿势.ts';
import { add3, bump, dist3, lerpV, mixJoints, norm3, poseTrack, restJoints, scale3, sub3, win, yawFromTo, type Joints } from '../动作/关键帧.ts';
import { placePose, poses, sheathed, type Pose } from '../动作/姿势库.ts';
import { easeSeams } from '../动作/去跳.ts';
import { dollyShot, smoothShot } from '../动作/镜头.ts';
import { G4 } from '../../../../地点/古城4x/古城4x坐标.ts';
import { storyAt } from '../时钟.ts';
import * as b12 from './12-交手.ts';
import { buildEastBrake13, DECK_FEET, DECK_Z, hpBrakePos, liStand, liuBrakePos, strideCycles, WALK_Z, type ParkourTrack } from './合-走位.ts';
import { wardenStateOf } from './监守者帧.ts';
import { actionTime, screenTime, type Beat, type BreakDef, type EnvDef, type HitStop, type HuangPanState, type LiuState, type LiYingState, type ScreenFx, type WardenState } from './类型.ts';

const key = '7-传送脱身';
const f = (n: number) => n / 60;
const SEC = 256 / 60;
const up = (p: V3, h: number): V3 => [p[0], p[1], p[2] + h];
const flat = (v: V3): V3 => norm3([v[0], v[1], 0]);
const FLOOR_Z = G4(0, -51, 0)[2];
const ground = (p: V3): V3 => [p[0], p[1], FLOOR_Z];

// ---------- 接 7-交手 段尾（32 刻传送 vs 34 刻音爆精确跨段对齐） ----------
const T12 = b12.endA;
const tail: WardenMove = { ...b12.wardenTail, name: '接 7-交手', t0: b12.wardenTail.t0 - T12, t1: b12.wardenTail.t1 - T12, at: (t) => b12.wardenTail.at(t + T12), events: [], keys: [] };

const chargeA = b12.wardenBoom.t0 - T12; // -0.10s
export const fireA = b12.wardenBoom.fireSec - T12; // 1.60s
export const warpA = fireA - 0.5; // 1.10s（留足 0.50s 空巷紫粒飘散画面！）
const pressA = b12.PRESS_A - T12; // -0.50s
if (Math.abs(pressA - (warpA - 1.6)) > 1e-6) throw new Error('7-传送脱身：按住传送石到传走不是精确 32 刻（1.60s）');

const W = ground(tail.at(0).p);
const li = liStand;
const back = flat(sub3(li, W));
const wPress = ground(tail.at(chargeA).p);
const boomTarget = b12.BOOM_TARGET;
const boomFrom = b12.wardenBoom.chestAt(b12.wardenBoom.fireSec);
/** 音爆出手扭曲球心沿射向离胸口前移 1.35m，避免折射球与空气扭曲管盖过监守者后背导致折纸畸变 */
const boomOrigin = add3(boomFrom, scale3(back, 1.35));
const BOOM_SPEED = 120;
export const hitA = fireA + dist3(boomOrigin, boomTarget) / BOOM_SPEED;

// 停顿：传走顿 3 帧 + 贯街音爆击中顿 10 帧 = 共 13 帧（0.2167s）
const stops: HitStop[] = [{ t: warpA, hold: f(3) }, { t: hitA, hold: f(10) }];
export const endA = SEC - stops.reduce((s, x) => s + x.hold, 0);

// ---------- 镜头切点（动作秒，严格对齐 05 / 09 交卷 7 镜节奏） ----------
const SHOT_PRESSURE = 0.45;
const SHOT_WARP = 0.85;
// 传走后空巷只留 0.25 秒、音爆打完烟一停就切（看片丁 12-05 节奏 4、5）；东逃那一串整体比第五轮早 0.5 秒
const SHOT_BOOM = warpA + 0.25;
const SHOT_EAST_BRAKE = 2.25;
const EAST_SHIFT = -0.5;
const SHOT_FAR_SMOKE = 4.05 + EAST_SHIFT;

/** 背后气浪扫过触发急刹与回头的时刻（声音.ts 的远距气浪对这里） */
export const SHOCK_WAVE_A = 3.05 + EAST_SHIFT;
export const times = { pressA, chargeA, warpA, fireA, hitA, endA, shockWave: SHOCK_WAVE_A, farSmoke: SHOT_FAR_SMOKE };
const storyOfA = (a: number) => storyAt(key, screenTime(a, stops));

// ---------- 监守者：蓄音爆 → 贯街级音爆轰塌西巷尾整栋废墟 → 步至沟头东北实测整格 W_SNIFF 低头嗅探 ----------
const trenchFrom = Math.hypot(li[0] - boomOrigin[0], li[1] - boomOrigin[1]) - 0.6;
/** 往西延伸 17m 贯通西巷尾 x=-935..-948 整栋高 6 格深板岩废墟 */
const BOOM_OVERSHOOT = 17;
export const trenchHead = add3(li, scale3(back, -0.6));
export const trenchMid = add3(li, scale3(back, 5.5));
const wBoomEnd = ground(b12.wardenBoom.end.p);
/** 沟头东北侧实测完整实心格 (-924,-52,219)，距贯街音爆沟头 5.5m、距上段砸坑与次元斩坑均留安全余量，绝不悬空 */
export const W_SNIFF = G4(-923.5, -51.0, 219.2);
// 段尾（远望烟海）前走到沟头开嗅，7-撤 段首从嗅接着演
const walkA = [fireA + 1.0, fireA + 2.2] as const;
const walkYaw = yawToward(wBoomEnd, W_SNIFF);
const walk: WardenMove = {
  name: '迈至沟头',
  t0: walkA[0],
  t1: walkA[1],
  at: (t) => {
    const p = lerpV(wBoomEnd, W_SNIFF, smoothstep01(win(t, walkA[0], walkA[1]))) as V3;
    const head = smoothstep01(win(t, walkA[0], walkA[0] + 0.55));
    return { p, entityYaw: walkYaw, props: { sec: t, layer: sumLayers(READY, { body: { rot: [8 * head, 0, 0] }, head: { rot: [26 * head, 0, 0] } }), walkCycle: { legPhase: dist3(wBoomEnd, p), amplitude: 0.58 } } };
  },
  events: [],
  keys: [],
  end: { p: W_SNIFF, entityYaw: walkYaw },
};
const sniff = wardenSniff({ from: { p: W_SNIFF, entityYaw: walkYaw }, startSec: walkA[1] });
// 触须发光照原版（库/生物/监守者.tsx 文件头：实体事件 61 把 tendrilAnimation 置 10、每刻减 1）：灭是 0.5 秒线性淡出，不是一下没。
//   音爆蓄力（wardenSonicBoom）给的是 0/1 台阶，灭那头照原版淡出；亮那头本体正被音爆蓄力的青光照得比全亮贴图还亮，发光层一叠上去触须反倒一下暗了
//   （看片 12-05 第 12 帧「一帧熄灭」），所以亮也缓 TENDRIL_IN 秒
const TENDRIL_IN = 0.2;
const TENDRIL_OUT = 0.5;
const glowLikeVanilla = (m: WardenMove): WardenMove => {
  const raw = (t: number) => m.at(t).props.tendril ?? 0;
  // 台阶亮、灭那一刻（二分）：本段只有音爆蓄力这一回亮
  const edge = (lo: number, hi: number, rising: boolean) => {
    for (let i = 0; i < 40; i++) {
      const mid = (lo + hi) / 2;
      if (raw(mid) > 0.5 === rising) hi = mid;
      else lo = mid;
    }
    return hi;
  };
  const on = edge(chargeA, fireA, true);
  const off = edge(fireA, endA, false);
  const glow = (t: number) => (t < on ? 0 : t < off ? smoothstep01((t - on) / TENDRIL_IN) : Math.max(0, 1 - (t - off) / TENDRIL_OUT));
  return {
    ...m,
    at: (t) => {
      const fr = m.at(t);
      return { ...fr, props: { ...fr.props, tendril: glow(t) } };
    },
  };
};
const wMove = glowLikeVanilla(wardenChain([tail, walk, sniff]));
// 监守者的游戏秒（待机晃动、心跳、脉动斑纹）接着 7-交手 段尾往下走：两段同一机位顺接，按本段故事秒算比 7-交手 段尾多出 0.65 秒（7-交手 的顿帧），
//   接缝那一帧头往左上跳、触须上的斑纹变样（看片 12-05）。本段段尾切镜接 7-撤，那里跳一下看不出
const WARDEN_SEC0 = storyAt('7-交手', T12);
export const wardenAt = (a: number): WardenState => ({ ...wardenStateOf(wMove.at(a), { heartbeatTicks: 10 }), sec: WARDEN_SEC0 + a });

// ---------- 李樱：正面低姿戒备（绝不背手演假死），右手扣刀柄、左手腰侧前攥传送石，1.10s 按满 32 刻果断传走 ----------
const faceW = yawFromTo(li, W);
const pose12 = b12.liYingAt(T12).pose;
const standFront: Pose = { ...poses.tense, ...b12.HILT_GRIP, ...b12.HAND_FRONT_WARP };
const liTrack = poseTrack([
  { t: 0, pose: pose12 as Partial<Joints> },
  { t: 0.25, pose: { ...standFront, pitch: -13 }, ease: 'inOut' },
  { t: 0.85, pose: { ...standFront, pitch: -14, headPitch: 13, armL: 30, armLRoll: 24, elbowL: 62, legR: 24, kneeR: 36, legL: -18, kneeL: 28 }, ease: 'inOut' },
  { t: warpA, pose: { ...standFront, pitch: -15, headPitch: 14, armL: 32, armLRoll: 26, elbowL: 64, legR: 26, kneeR: 38, legL: -18, kneeL: 30 }, ease: 'inOut' },
]);
export const liYingAt = (a: number): LiYingState => {
  const pose = placePose(liTrack(a), li, faceW);
  if (a >= warpA) return { pose, blade: sheathed, hidden: true };
  const breathe = (1.2 - 0.8 * smoothstep01(win(a, 0, warpA))) * Math.sin(a * 7.5);
  return { pose: { ...pose, pitch: pose.pitch + 0.4 * breathe, headPitch: pose.headPitch + breathe * 0.3 }, blade: sheathed, handL: 'warp' };
};
// 光点照 7-交手 一样落在晶石上（第五轮 13 用手心、12 用晶石，段缝 6065→6066 光点跳，看片丁 12-05 必改 6）
const handAt = (a: number): V3 => b12.warpGemAt(liYingAt(Math.min(a, warpA - 1e-4)).pose);

// ---------- 追兵：百米外东逃冲上北墙东豁口西沿 → 被身后冷青音爆气浪震停急刹回头望烟海 ----------
const eastRunStart = 2.52 + EAST_SHIFT;
const hpFrom13 = G4(-830.6, DECK_FEET, WALK_Z);
const liuFrom13 = G4(-829.6, DECK_FEET, WALK_Z);
const hpBrakeTrack = buildEastBrake13(hpFrom13, eastRunStart, hpBrakePos, 11.5);
const liuBrakeTrack = buildEastBrake13(liuFrom13, eastRunStart, liuBrakePos, 11.8);
const TURN_WEST_0 = Math.max(hpBrakeTrack.t1, liuBrakeTrack.t1) - 0.14;
const TURN_WEST_1 = TURN_WEST_0 + 0.36;
const westRuins = G4(-934.0, -44.0, 221.5);

const eastRunner = (track: ParkourTrack, a: number, vRef: number, height: number) => {
  const p = track.at(a);
  const yaw = track.yaw(a);
  const air = track.air(a);
  if (air >= 0) {
    const j = poseTrack([
      { t: 0, pose: { ...poses.dash, pitch: -20 } },
      { t: 0.4, pose: { ...poses.leap, pitch: -10 }, ease: 'out' },
      { t: 0.85, pose: { ...poses.airSpread, pitch: -14, legR: 42, kneeR: 46 }, ease: 'inOut' },
      { t: 1, pose: { ...poses.dash, pitch: -24 }, ease: 'inOut' },
    ])(air);
    return { ...placePose(j, p, yaw), ground: air < 0.04 || air > 0.96 ? 1 : 0 };
  }
  return sprintPose(p, yaw, strideCycles(track, a, vRef), Math.max(5, track.speed(a)), { height });
};

// 急刹铲地（看片 12-05：疾跑一帧换成直身站定，用户 12-05 要像真人）：落地前在空中把前腿往前伸，落地就铲着地滑、后腿屈膝、上身往后坐，
//   滑到停前 SKID_OUT 秒缓成停下的弓步（settle）、接着回头。刹车那段不照疾跑减速摆腿：那样是慢动作迈步，停前还得一帧换成站姿
const SKID_OUT = 0.2;
// 着地那一下（前腿往前伸、后腿微屈，上身直起来）→ SKID_SET 秒压成铲地（前腿伸直往前铲、后腿屈膝、上身后坐）→ 滑到快停时坐得更低。
//   着地时腿还长（髋高 10.7 像素），空中缓进来时身子不用先往下沉（多沉就擦着 -827 缺口那块幽匿块）；铲地两条腿配成两脚都贴着地（髋高 8.6 → 8 像素）
const SKID_SET = 0.12;
const hpSkid: readonly [Pose, Pose, Pose] = [
  { pitch: 0, headPitch: -2, legR: 30, kneeR: 8, legL: -8, kneeL: 30, twist: -6, armR: 40, armRRoll: -24, elbowR: 26, armL: 48, armLRoll: -28, elbowL: 30 },
  { pitch: 6, headPitch: -6, legR: 44, kneeR: 12, legL: -6, kneeL: 64, twist: -8, armR: 40, armRRoll: -24, elbowR: 26, armL: 48, armLRoll: -28, elbowL: 30 },
  { pitch: 3, headPitch: -2, legR: 53, kneeR: 12, legL: -5, kneeL: 72, twist: -4, armR: 28, armRRoll: -16, elbowR: 34, armL: 36, armLRoll: -20, elbowL: 40 },
];
const liuSkid: readonly [Pose, Pose, Pose] = [
  { pitch: 0, headPitch: -2, legR: 30, kneeR: 8, legL: -8, kneeL: 30, twist: -4, armR: 54, armRRoll: 10, elbowR: 30, armL: 52, armLRoll: -14, elbowL: 36 },
  { pitch: 4, headPitch: -4, legR: 44, kneeR: 12, legL: -6, kneeL: 59, twist: -6, armR: 54, armRRoll: 10, elbowR: 30, armL: 52, armLRoll: -14, elbowL: 36 },
  { pitch: 2, headPitch: 0, legR: 52, kneeR: 12, legL: -5, kneeL: 68, twist: -3, armR: 46, armRRoll: 10, elbowR: 34, armL: 42, armLRoll: -8, elbowL: 44 },
];
/** 落地到停：着地 → 铲地 → 停下以后（settle）；朝向照 settle、位置照跑跳轨。落地前怎么从空中摆成着地那一下交给 hopSeams 的落地那处 */
const brakePose = (a: number, track: ParkourTrack, skid: readonly [Pose, Pose, Pose], settle: (a: number) => FigurePose, height: number): FigurePose => {
  const after = settle(a);
  const kOut = smoothstep01(win(a, track.t1 - SKID_OUT, track.t1 + 0.04));
  if (kOut >= 1) return after;
  const land = track.leaps[0]!.t1;
  const [touch, set, sink] = skid.map((p) => ({ ...restJoints, ...p }));
  const slide = a < land + SKID_SET ? mixJoints(touch!, set!, smoothstep01(win(a, land, land + SKID_SET))) : mixJoints(set!, sink!, smoothstep01(win(a, land + SKID_SET, track.t1 - SKID_OUT)));
  const j = mixJoints(slide, after, kOut);
  return onGround({ ...j, yaw: after.yaw, loc: track.at(a) }, DECK_Z, height, true);
};
// 起跳、落地两处接缝连朝向缓过去（跑的朝向和这一跳差 40°、落地又转回刹车方向 50°，不缓就一帧转过去、腿一帧甩 80～100°，姿势体检）。
//   落地那处在落地前 0.07 秒里转完、摆成着地那一下：再早腿就往下伸着扫到 -827 缺口那块幽匿块（anim verify collide）
const hopSeams = (track: ParkourTrack) => track.leaps.flatMap((l) => [{ t: l.t0, yaw: true, dur: 0.1 }, { t: l.t1, before: true, yaw: true, dur: 0.07 }]);

// 停下以后：弓步刹住 → 惊骇转身回望西边烟海
const hpSettle = (a: number): FigurePose => {
  const p = hpBrakeTrack.at(a);
  const yawEast = hpBrakeTrack.yaw(hpBrakeTrack.t1 - 0.05);
  const yawWest = yawFromTo(hpBrakePos, westRuins);
  // 从南侧拧身转过 180° 面向西边，镜头拍到完整正侧脸
  const turnK = smoothstep01(win(a, TURN_WEST_0, TURN_WEST_1));
  const yaw = lerp(yawEast, yawEast + ((((yawWest - yawEast) % 360) + 360) % 360), turnK);
  const skid = bump(a, hpBrakeTrack.t1 - 0.28, hpBrakeTrack.t1 + 0.12);
  const settled = smoothstep01(win(a, TURN_WEST_1, TURN_WEST_1 + 0.3));
  const breathe = Math.sin(a * 6.5) * settled;
  const pose = drawBowPose(p, yaw, 0, lerp(-8, 6, turnK) + 2.2 * breathe, 0.12);
  return onGround(
    {
      ...pose,
      pitch: lerp(-20, -10, turnK) + 14 * skid + 1.4 * breathe,
      legR: lerp(38, 18, turnK) + 16 * skid,
      kneeR: lerp(52, 22, turnK) + 18 * skid,
      legL: lerp(-24, -12, turnK),
      kneeL: lerp(28, 16, turnK),
      armL: (pose.armL ?? 0) + 18 * skid + 2.5 * breathe,
    },
    DECK_Z,
  );
};
const huangPanRaw = (a: number): HuangPanState => {
  if (a < SHOT_EAST_BRAKE - 0.15) return { pose: placePose(poses.dash, hpFrom13, yawFromTo(hpFrom13, hpBrakePos)), bowPull: 0, hidden: true };
  if (a < hpBrakeTrack.leaps[0]!.t1) return { pose: eastRunner(hpBrakeTrack, a, 12, 1.875), bowPull: 0 };
  return { pose: brakePose(a, hpBrakeTrack, hpSkid, hpSettle, 1.875), bowPull: 0 };
};
export const huangPanAt = easeSeams(huangPanRaw, hopSeams(hpBrakeTrack));

const liuSettle = (a: number): FigurePose => {
  const p = liuBrakeTrack.at(a);
  const yawEast = liuBrakeTrack.yaw(liuBrakeTrack.t1 - 0.05);
  const yawWest = yawFromTo(liuBrakePos, westRuins);
  const turnK = smoothstep01(win(a, TURN_WEST_0 + 0.04, TURN_WEST_1 + 0.04));
  const yaw = lerp(yawEast, yawEast + ((((yawWest - yawEast) % 360) + 360) % 360), turnK);
  const skid = bump(a, liuBrakeTrack.t1 - 0.28, liuBrakeTrack.t1 + 0.12);
  const breathe = Math.sin(a * 5.8 + 0.8) * smoothstep01(win(a, TURN_WEST_1, TURN_WEST_1 + 0.3));
  const base = placePose(
    {
      ...poses.tense,
      pitch: lerp(-18, -9, turnK) + 12 * skid + 1.1 * breathe,
      headPitch: lerp(-6, 5, turnK) + 1.0 * breathe,
      legR: lerp(34, 16, turnK) + 14 * skid,
      kneeR: lerp(42, 18, turnK) + 14 * skid,
      legL: lerp(-20, -10, turnK),
      kneeL: lerp(24, 14, turnK),
      armR: lerp(52, 42, turnK) + 16 * skid + 1.8 * breathe,
      armRRoll: 10,
      elbowR: 34,
      armL: lerp(38, 18, turnK) + 22 * skid + 1.5 * breathe,
      armLRoll: 18,
      elbowL: 52,
    },
    p,
    yaw,
  );
  return onGround(base, DECK_Z, 1.95);
};
const liuRaw = (a: number): LiuState => {
  if (a < SHOT_EAST_BRAKE - 0.15) return { pose: placePose(poses.dash, liuFrom13, yawFromTo(liuFrom13, liuBrakePos)), hidden: true };
  if (a < liuBrakeTrack.leaps[0]!.t1) return { pose: eastRunner(liuBrakeTrack, a, 12, 1.95) };
  return { pose: brakePose(a, liuBrakeTrack, liuSkid, liuSettle, 1.95) };
};
export const liuAt = easeSeams(liuRaw, hopSeams(liuBrakeTrack));

// ---------- 戏自配光与遮天烟海（故事秒） ----------
const PURPLE_CORE = hexRgb('#e9c8ff');
const PURPLE = hexRgb('#b45cff');
const pressS = storyOfA(pressA);
const warpS = storyOfA(warpA);
const hitS = storyOfA(hitA);
const shockS = storyOfA(SHOCK_WAVE_A);

/** 正面腰侧前左手传送石紫光：按满前渐强闪动，1.10s 按满轰然炸开紫环与闪光照亮空巷 */
const warpGlow = (t: number): ScreenFx => {
  const glows: GlowItem[] = [];
  const bloom: GlowItem[] = [];
  const lights: FxLight[] = [];
  if (t >= pressS && t < warpS) {
    const u = clamp01((t - pressS) / (warpS - pressS));
    const k = u ** 1.5;
    const hand = handAt(actionTime(t - storyAt(key, 0), stops));
    const flicker = 0.85 + 0.15 * Math.sin(t * 43) * Math.sin(t * 27 + 1.1) + 0.1 * k * Math.sin(t * 71);
    glows.push(new Glow(hand, undefined, 0.032 + 0.045 * k, PURPLE_CORE, (0.45 + 0.55 * k) * flicker, 0.45 + 0.5 * k, 0.15));
    glows.push(new Glow(hand, undefined, 0.08 + 0.12 * k, PURPLE, (0.14 + 0.22 * k) * flicker, 0, 0.15));
    bloom.push(new Glow(hand, undefined, 0.1 + 0.14 * k, PURPLE, (0.1 + 0.26 * k) * flicker, 0.35 * k));
    lights.push({ at: add3(hand, [0.15, -0.2, 0.05]), color: '#a855f7', intensity: (0.4 + 2.2 * k * k) * flicker, distance: 2.2 + 2.0 * k, decay: 1.8 });
  }
  const tau = t - warpS;
  if (tau >= -1e-6 && tau < 1.0) {
    const hand = handAt(warpA);
    const u = clamp01(tau / 0.32);
    if (tau < 0.12) glows.push(new Glow(hand, undefined, lerp(0.12, 0.34, tau / 0.12), PURPLE_CORE, 0.95 * (1 - tau / 0.12), 0.7, 0.2));
    if (tau < 0.32) {
      glows.push(new Glow(hand, undefined, lerp(0.28, 1.45, 1 - (1 - u) ** 2), PURPLE, 0.48 * (1 - u) ** 2, 0, 0.2, 'ring'));
      bloom.push(new Glow(hand, undefined, lerp(0.4, 0.75, u), PURPLE, 0.42 * (1 - u) ** 2, 0.5));
    }
    lights.push({ at: hand, color: '#b77bff', intensity: 32 * Math.exp(-tau / 0.065) + 6 * Math.exp(-tau / 0.35), distance: 12, decay: 1.5 });
  }
  return { glows, bloom, lights };
};

/** 镜 5「东逃惊回」背后冷青闪光气浪 + 镜 6「远望烟海」高空余辉 */
const eastReactionLights = (t: number): FxLight[] => {
  const out: FxLight[] = [];
  const sEast0 = storyOfA(SHOT_EAST_BRAKE), sSmoke0 = storyOfA(SHOT_FAR_SMOKE), sEnd = storyOfA(endA);
  // 镜 5：背后西边撕亮黑雾的冷青强闪光扫过东逃二人背影与脚下通道
  if (t >= sEast0 && t < sSmoke0) {
    const dt = t - shockS;
    const pulse = dt < 0 ? 0.18 : 0.2 + 1.0 * Math.exp(-dt / 0.24);
    out.push({ at: G4(-830.0, -41.0, 212.5), color: '#5be8ff', intensity: 22 * pulse, distance: 18, decay: 1.35 });
    // 补一盏温和正面轮廓光让急刹转身面庞清晰可读
    out.push({ at: G4(-821.2, -42.2, 215.0), color: '#86d6f0', intensity: 3.0, distance: 8, decay: 1.6 });
  }
  // 镜 6：远望烟海时西巷废墟上空的冷青音爆余辉，照亮滚滚翻涌的浓烟墙与残垣豁口（绝不黑屏！）
  if (t >= sSmoke0 - 0.05 && t < sEnd + 0.05) {
    const k = 1 - 0.35 * smoothstep01((t - sSmoke0) / Math.max(0.1, sEnd - sSmoke0));
    out.push({ at: G4(-928.0, -41.0, 221.5), color: '#5ce6ff', intensity: 28 * k, distance: 34, decay: 1.25 });
    out.push({ at: G4(-912.0, -42.5, 219.5), color: '#7ad8f5', intensity: 14 * k, distance: 26, decay: 1.35 });
  }
  return out;
};

/** 贯街级音爆巨沟 + 遮天翻涌烟海（同时导出供 7-撤 首镜续冒焦烟，并在镜 6 彻底遮蔽下方西巷地面！） */
const trenchLen = BOOM_OVERSHOOT + 2.4;
export const trenchSmoke: readonly Puff[] = (() => {
  const out: Puff[] = [];
  const n = 18;
  for (let i = 0; i < n; i++) {
    const k = (i + 0.5) / n;
    const at = add3(add3(trenchHead, scale3(back, k * trenchLen)), [0, 0, 0.4]);
    const sec = hitS + 0.18 + 0.55 * k;
    // 贴地翻涌浓烟
    out.push(...dustJet({ sec, at, dir: [0, 0, 1], speed: 1.6 + 0.8 * k, count: 4, cone: 1.3, size: 1.8 + 0.9 * k, life: 4.8, alpha: 0.54, color: dustColors.deepslate, floor: FLOOR_Z, seed: 1330 + i, spreadSec: 0.45 }));
    // 高耸冲天烟墙（升至 y=-44..-40 拱墙顶高度，镜 6 远望烟海厚重翻涌且物理严遮沟底）
    if (i % 2 === 0) {
      out.push(...dustJet({ sec: sec + 0.3, at: add3(at, [0, 0, 2.4]), dir: [0, 0, 1], speed: 2.2, count: 5, cone: 1.5, size: 3.4 + 0.9 * k, life: 6.4, alpha: 0.56, color: dustColors.deepslate, floor: FLOOR_Z, seed: 1380 + i, spreadSec: 0.6 }));
    }
    // 留几缕焦烟延续到 7-撤 沟头扑空镜
    if (i % 3 === 1) {
      out.push(...dustJet({ sec: sec + 0.9, at, dir: [0, 0, 1], speed: 0.45, count: 2, cone: 0.6, size: 0.9, life: 10, alpha: 0.28, color: dustColors.deepslate, floor: FLOOR_Z, seed: 1360 + i, spreadSec: 1.2 }));
    }
  }
  // 镜 5 东逃二人背后扑来的冲击尘灰气浪（视觉具象化冲击波吹掀二人）
  out.push(
    ...dustJet({
      sec: shockS - 0.04,
      at: G4(-829.0, -44.2, 212.5),
      dir: [1, 0, 0.12],
      speed: 14,
      count: 14,
      cone: 0.45,
      size: 1.1,
      life: 1.2,
      alpha: 0.34,
      color: dustColors.deepslate,
      floor: DECK_Z,
      seed: 1395,
      spreadSec: 0.25,
    }),
  );
  return out;
})();

const fx = (t: number): ScreenFx => {
  const w = warpGlow(t);
  return {
    glows: w.glows,
    bloom: w.bloom,
    lights: [...(w.lights ?? []), ...eastReactionLights(t)],
    puffs: trenchSmoke.filter((p) => t >= p.sec - 1e-6 && t < p.sec + p.life),
  };
};

// ---------- 7 镜平滑分镜（全程平滑曲线、绝不黑屏、绝无假死围观） ----------
const wChest = up(wPress, 1.65);
const eastBrakeCam = smoothShot(
  SHOT_EAST_BRAKE,
  SHOT_FAR_SMOKE,
  (a) => {
    const mid = lerpV(hpBrakeTrack.at(a), liuBrakeTrack.at(a), 0.5) as V3;
    const brakeK = smoothstep01(win(a, SHOT_EAST_BRAKE, TURN_WEST_1));
    // 抬高至 y=-39.9 俯越通道南沿幽匿块与感测体，让二人疾刹回头动作全身清晰可读
    return {
      pos: lerpV(add3(mid, [3.6, -4.0, 4.3]), G4(-819.6, -39.9, 216.0), brakeK) as V3,
      tgt: add3(mid, [0, 0, 1.05]),
      // 第六轮焦距收紧（21/23 → 27/31）：高俯拍两人太小，急刹回头读不清（看片丁 12-05 该改）
      lens: lerp(27, 31, brakeK),
    };
  },
  { posSigmaSec: 0.08, posZSigmaSec: 0.14, dirSigmaSec: 0.09 },
);

/** 清净前段 6-破墙追击 撞碎柱基后悬在半空的深色橡木亭顶（x=-839..-835, y=-43..-39, z=208..212），段首西巷机位 100m 外无声静默清零，避免镜 5 左上角出现浮空木块 */
const breaks: BreakDef[] = [
  {
    t: 0,
    kind: 'sphere',
    center: G4(-837.0, -40.8, 210.0),
    radius: 4.0,
    verticalScale: 0.85,
    jitter: 0,
    maxDebris: 0,
    chips: 0,
    particles: 0,
    dust: 0,
    rimTilt: false,
    seed: 1310,
  },
];

const env: EnvDef[] = [
  // 东逃急刹摩擦步（声音与灰尘同步）
  {
    kind: 'steps',
    t: SHOT_EAST_BRAKE + 0.05,
    steps: [SHOT_EAST_BRAKE + 0.05, SHOT_EAST_BRAKE + 0.2, SHOCK_WAVE_A + 0.08, SHOCK_WAVE_A + 0.2].map((t, i) => ({
      t,
      at: i % 2 === 0 ? hpBrakeTrack.at(t) : liuBrakeTrack.at(t),
      dir: [1, 0, 0] as V3,
    })),
    by: '人',
    seed: 1304,
  },
];

export const beat: Beat = {
  key,
  liYing: liYingAt,
  huangPan: huangPanAt,
  liuXinzhong: liuAt,
  warden: wardenAt,
  stops,
  // 贯街/爆楼级音爆贯通巨沟（宽 5.4~8.4 格 + 沟沿翘块 + 冷青亮线，往西轰塌整栋西巷深板岩废墟！）
  booms: [{ t: chargeA, fire: fireA, origin: boomOrigin, target: boomTarget, seed: 1301, overshoot: BOOM_OVERSHOOT, trench: { from: trenchFrom }, chargeRadius: 0.45, tier: 'mountain' }],
  // 按住阶段靠腰前精致紫光（warpGlow）表达，1.10s 按满原版 128 颗传送门粒子轰然炸开
  warps: [{ t: pressA, feet: li, look: flat(sub3(W, li)), seed: 1302, useParticles: 'none' }],
  breaks,
  env,
  fx,
  shots: [
    // 1. 对峙起蓄：监守者左肩后方东南高机位缓推，越肩俯看 8.6m 外正面低姿戒备握传送石的李樱
    //    起点就是 7-交手 镜 14「抢窗按石」的终点（同一构图跨段，机位、焦距不跳，看片丁 12-05 必改 6）
    { name: '对峙起蓄', t0: 0, t1: SHOT_PRESSURE, cam: dollyShot(0, SHOT_PRESSURE, b12.HOLD_SHOT_END, { pos: add3(b12.HOLD_SHOT_END.pos, [0.3, 0.15, 0.1]), tgt: b12.HOLD_SHOT_END.tgt, lens: 26.5 }) },
    // 2. 蓄力压迫：监守者前侧偏南平稳推镜，胸口冷青强光爆发吸起大片碎石（绝不切墙头看戏！）
    { name: '蓄力压迫', t0: SHOT_PRESSURE, t1: SHOT_WARP, cam: dollyShot(SHOT_PRESSURE, SHOT_WARP, { pos: add3(wPress, [-5.6, -3.2, 2.3]), tgt: wChest, lens: 24 }, { pos: add3(wPress, [-5.2, -3.3, 2.3]), tgt: up(wPress, 1.75), lens: 26 }) },
    // 3. 满刻传走：李樱侧前方中近景（正面腰前左手传送石与冷峻面容同框，画右远见巨兽强光）→ 1.10s 紫光炸开 128 颗粒子果断传走（顿 3 帧）→ 留足 0.50s 空巷紫粒飘散
    { name: '满刻传走', t0: SHOT_WARP, t1: SHOT_BOOM, cam: dollyShot(SHOT_WARP, SHOT_BOOM, { pos: G4(-927.3, -49.6, 222.7), tgt: G4(-929.2, -49.8, 220.6), lens: 28 }, { pos: G4(-927.5, -49.55, 222.8), tgt: G4(-928.6, -49.8, 220.7), lens: 28 }) },
    // 4. 贯街音爆：西巷南侧高空侧广角慢拉，避开正后方穿透监守者后背的扭曲视锥，清晰呈现音爆冲击环轰穿空巷撕碎西巷废墟（顿 10 帧）
    { name: '贯街音爆', t0: SHOT_BOOM, t1: SHOT_EAST_BRAKE, debrisCap: 0.22, cam: dollyShot(SHOT_BOOM, SHOT_EAST_BRAKE, { pos: G4(-921.6, -44.4, 227.6), tgt: G4(-932.2, -49.8, 221.2), lens: 16 }, { pos: G4(-920.6, -44.0, 228.0), tgt: G4(-933.5, -49.6, 221.4), lens: 16.5 }) },
    // 5. 东逃惊回：百米外北墙东豁口西沿平稳跟拍随刹——背对狂逃的二人被背后冷青强光气浪震停急刹回头
    { name: '东逃惊回', t0: SHOT_EAST_BRAKE, t1: SHOT_FAR_SMOKE, cam: eastBrakeCam },
    // 6. 远望烟海：同轴视线匹配中长焦望西 0.5 秒（架于 x=-894 距西巷 39m 避开 48m 黑暗雾黑屏），回头看烟交代完就切 7-撤
    { name: '远望烟海', t0: SHOT_FAR_SMOKE, t1: 99, cam: dollyShot(SHOT_FAR_SMOKE, endA, { pos: G4(-894.0, -43.0, 218.5), tgt: G4(-914.0, -43.4, 220.0), lens: 32 }, { pos: G4(-894.6, -43.0, 218.5), tgt: G4(-914.6, -43.3, 220.0), lens: 33.5 }) },
  ],
};
