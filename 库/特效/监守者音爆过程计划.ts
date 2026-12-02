// 监守者音爆的过程（纯模块）：原版第 34 刻一整条线同时出现、瞬时打到（监守者音波.tsx）；这里拆成蓄力、出手、飞行、打中，时间和 Warden 的音爆动作对齐。
// - 蓄力（chargeStartSec → fireSec）：Warden 的 音爆 = 秒 − chargeStartSec。胸口一团白蓝光越来越亮；几圈往胸口收的扭曲环（implode）和淡淡的光环；
//   出手前 0.4 秒原版 sonic_boom 贴图前 8 帧（碎片往里聚成一点）在胸口放一遍。
// - 出手（fireSec，默认 chargeStartSec + 1.7 = 原版第 34 刻；动作里这时肋骨张开、身子往前送）：胸口炸开一圈大冲击 + 闪光，胸口那颗接着放贴图后 8 帧（炸开成环、散掉）。
// - 飞行：波前按 speed（默认 120 格/秒，40 格 1/3 秒）沿直线跑，每跑过 ringSpacing 格（默认 2；原版每格一个，排太密像弹簧）放一个音爆环（贴图第 9～15 帧，0.35 秒散完）；波前带一个大环和一点亮光；
//   跑过的地方空气鼓成一根管子（ShockTube），0.35 秒恢复。线照原版穿过目标再往后 overshoot 格。
// - 打中（hitSec = fireSec + 距离 / speed）：打到点再炸一圈大冲击 + 白蓝火花 + 闪光。
// 坐标：场景坐标（Z 朝上，格）；时间：秒（开始时刻留 START_EPS 容差）。画在 监守者音爆过程.tsx；扭曲交给 ShockDistortion（plan.shocks、plan.tube）。
import type { V3 } from '../../engine/core/坐标.ts';
import { clamp01, easeInQuad, easeOutCubic, lerp, mulberry32, smoothstep } from '../../engine/core/数学.ts';
import { START_EPS, type Shock, type ShockTube } from './冲击扭曲状态.ts';
import { hexRgb, sparkPresets, type GlowItem, type HitSpark } from './命中火花状态.ts';
import type { Impact } from './震屏.ts';

export type SonicBoomFxOptions = {
  /** 出手那一刻的胸口（场景坐标）。原版的起点是脚底 + 1.6；跟着动作走的胸口用 监守者音爆过程.tsx 的 wardenChest 算 */
  origin: V3;
  /** 打到的点 */
  target: V3;
  /** 音爆动作从头播的那一刻（秒） */
  chargeStartSec: number;
  /** 出手（秒），默认 chargeStartSec + 1.7（原版第 34 刻） */
  fireSec?: number;
  /** 波前速度（格/秒），默认 120 */
  speed?: number;
  /** 打到以后线再往后伸几格，默认 6（原版） */
  overshoot?: number;
  /** 线上的环隔几格一个，默认 2 */
  ringSpacing?: number;
  /** 冲击、光、环的大小倍数，默认 1 */
  scale?: number;
  seed?: number;
};

/** 线上一个音爆环：位置、波前到这里的时刻、灰度、大小倍数 */
export type BoomRing = { p: V3; sec: number; gray: number; size: number };

export type SonicBoomFxPlan = {
  origin: V3;
  target: V3;
  dir: V3;
  /** 起点到打到点（格） */
  distance: number;
  /** 起点到线的尽头（格） */
  reach: number;
  chargeStartSec: number;
  fireSec: number;
  hitSec: number;
  /** 最后一个环散完 */
  endSec: number;
  speed: number;
  scale: number;
  /** 蓄力时往里收的环各从几秒开始收、收几秒（扭曲环和光环同一张表） */
  convergeSecs: number[];
  convergeLengthSec: number;
  /** 给 ShockDistortion：蓄力时往里收的环（中心在出手那一刻的胸口；跟着胸口走用 sonicBoomShocksAt）、出手和打中的两圈大冲击 */
  shocks: Shock[];
  /** 给 ShockDistortion：沿途的空气管子 */
  tube: ShockTube;
  rings: BoomRing[];
  /** 打中那一下的火花 */
  sparks: HitSpark[];
  /** 建议的震屏（出手一下、打中一下重的），镜头要不要震由编排定 */
  impacts: Impact[];
};

const SONIC_BOOM_FIRE_SEC = 1.7; // 原版 SonicBoom.TICKS_BEFORE_PLAYING_SOUND = 34 刻，同 库/生物/监守者.tsx 的 WARDEN.sonicBoomHitSec
const RING_FIRST_FRAME = 9; // 第 8 帧是实心的圆，线上一串实心圆像一根管子，从第 9 帧（环）起放
const RING_LIFE_SEC = (16 - RING_FIRST_FRAME) / 20; // 一刻一帧
const CONVERGE_SEC = 0.4; // 贴图前 8 帧
const CONVERGE_RING_SEC = 0.42;

export const sonicBoomFx = (o: SonicBoomFxOptions): SonicBoomFxPlan => {
  const fireSec = o.fireSec ?? o.chargeStartSec + SONIC_BOOM_FIRE_SEC;
  if (fireSec <= o.chargeStartSec) throw new Error(`音爆出手（${fireSec} 秒）要在蓄力开始（${o.chargeStartSec} 秒）之后`);
  const speed = o.speed ?? 120;
  const scale = o.scale ?? 1;
  const seed = o.seed ?? 1;
  const delta: V3 = [o.target[0] - o.origin[0], o.target[1] - o.origin[1], o.target[2] - o.origin[2]];
  const distance = Math.hypot(...delta) || 1e-6;
  const dir: V3 = [delta[0] / distance, delta[1] / distance, delta[2] / distance];
  const reach = distance + (o.overshoot ?? 6);
  const at = (d: number): V3 => [o.origin[0] + dir[0] * d, o.origin[1] + dir[1] * d, o.origin[2] + dir[2] * d];
  const hitSec = fireSec + distance / speed;
  const rand = mulberry32(seed * 7907 + 3);
  // 灰度照 SonicBoomParticle 0.4～1 随机，这里取 0.6～1 免得远处的环暗得看不见；大小差一点，不排成一样的一串
  const spacing = o.ringSpacing ?? 2;
  const rings: BoomRing[] = Array.from({ length: Math.floor(reach / spacing) }, (_, i) => {
    const d = (i + 1) * spacing;
    return { p: at(d), sec: fireSec + d / speed, gray: lerp(0.6, 1, rand()), size: lerp(0.85, 1.15, rand()) };
  });
  // 出手前 1.3 秒起每 0.3 秒收一圈，每圈 0.42 秒，最后一圈正好收进出手那一下
  const convergeSecs = [0, 1, 2, 3].map((j) => fireSec - 1.3 + j * 0.3).filter((t) => t >= o.chargeStartSec);
  const converging: Shock[] = convergeSecs.map((t) => ({ at: o.origin, sec: t, radius: 3.2 * scale, ringSec: CONVERGE_RING_SEC, strength: 1.1, chroma: 0.12, implode: true }));
  const shocks: Shock[] = [
    ...converging,
    { at: o.origin, sec: fireSec, radius: 5 * scale, ringSec: 0.3, strength: 1.1, chroma: 0.15, blur: 0.03 },
    { at: o.target, sec: hitSec, radius: 4 * scale, ringSec: 0.28, strength: 1.2, chroma: 0.15, blur: 0.05 },
  ];
  return {
    origin: o.origin,
    target: o.target,
    dir,
    distance,
    reach,
    chargeStartSec: o.chargeStartSec,
    fireSec,
    hitSec,
    endSec: fireSec + reach / speed + RING_LIFE_SEC,
    speed,
    scale,
    convergeSecs,
    convergeLengthSec: CONVERGE_RING_SEC,
    shocks,
    tube: { from: o.origin, to: at(reach), startSec: fireSec, speed, halfWidth: 0.9 * scale, strength: 1, chroma: 0.12, decaySec: 0.35 },
    rings,
    sparks: [{ ...sparkPresets.blade, at: o.target, sec: hitSec, size: 1.4 * scale, count: 14, color: '#bdf4ff', dir: [-dir[0], -dir[1], -dir[2]], focus: 0.2, seed: seed * 31 + 7 }],
    impacts: [
      { sec: fireSec, strength: 0.008, dir: [-dir[0], -dir[1], -dir[2]], durationSec: 0.2 },
      { sec: hitSec, strength: 0.018, dir, durationSec: 0.4 },
    ],
  };
};

/** plan.shocks 里往里收的那几圈换到这一刻的胸口（蓄力时身子往后仰、往前送，胸口跟着走）；chest 是这一秒的胸口 */
export const sonicBoomShocksAt = (plan: SonicBoomFxPlan, chest: V3): Shock[] => plan.shocks.map((s) => (s.implode ? { ...s, at: chest } : s));

/** 模型正面（−Y）转向 from → to 的实体转角（度，绕 Z，同画面里套在 Warden 外面那层 group 的 rotation） */
export const wardenYawToward = (from: readonly number[], to: readonly number[]) => (Math.atan2(to[0]! - from[0]!, -(to[1]! - from[1]!)) * 180) / Math.PI;

const CORE = hexRgb('#c6f7ff');
const HALO = hexRgb('#3fd3ee');

/** 这一秒的光片：胸口的蓄力光、往里收的光环、出手和打中的闪光、波前的亮点。chest 是这一刻的胸口（不给用 origin） */
export const sonicBoomGlows = (plan: SonicBoomFxPlan, sec: number, chest: V3 = plan.origin): GlowItem[] => {
  const s = plan.scale;
  const out: GlowItem[] = [];
  const bias = 0.6 * s;
  // 蓄力：越来越亮，出手后 0.35 秒褪掉；一点点闪（固定频率，不随机）
  const charge = smoothstep(plan.chargeStartSec + 0.15, plan.fireSec, sec);
  const after = sec >= plan.fireSec ? clamp01(1 - (sec - plan.fireSec) / 0.35) : 1;
  const k = sec < plan.chargeStartSec ? 0 : charge * after;
  if (k > 0.002) {
    const flicker = 0.88 + 0.12 * Math.sin(sec * 53) * Math.sin(sec * 31 + 1.3);
    out.push({ a: chest, w: (0.14 + 0.38 * k) * s, color: CORE, alpha: (0.3 + 0.7 * k * k) * flicker, hot: 0.9, bias });
    out.push({ a: chest, w: (0.7 + 1.1 * k) * s, color: HALO, alpha: (0.12 + 0.3 * k * k) * flicker, hot: 0, bias });
  }
  // 往里收的光环：和扭曲环同一张表，从 3.2 格收到胸口
  for (const startSec of plan.convergeSecs) {
    const u = (sec - startSec) / plan.convergeLengthSec;
    if (u < 0 || u >= 1) continue;
    out.push({ a: chest, w: lerp(3.2, 0.35, easeInQuad(u)) * s, color: HALO, alpha: 0.3 * Math.sin(Math.PI * u) * (0.4 + 0.6 * charge), shape: 'ring', bias });
  }
  // 出手：一下闪光 + 一圈往外跑的光环
  const fireTau = Math.max(0, sec - plan.fireSec);
  if (sec - plan.fireSec >= -START_EPS && fireTau < 0.25) {
    const u = fireTau / 0.25;
    if (u < 0.6) out.push({ a: chest, w: lerp(2.2, 1.2, u / 0.6) * s, color: CORE, alpha: (1 - u / 0.6) ** 2, hot: 1, bias });
    out.push({ a: chest, w: lerp(0.8, 5, easeOutCubic(u)) * s, color: HALO, alpha: 0.55 * (1 - u) ** 2, shape: 'ring', bias });
  }
  // 波前的亮点（跑到线的尽头为止）
  const front = (sec - plan.fireSec) * plan.speed;
  if (front > 0 && front < plan.reach) {
    const p: V3 = [plan.origin[0] + plan.dir[0] * front, plan.origin[1] + plan.dir[1] * front, plan.origin[2] + plan.dir[2] * front];
    out.push({ a: p, w: 0.55 * s, color: CORE, alpha: 0.85, hot: 0.8, bias });
    out.push({ a: p, w: 1.4 * s, color: HALO, alpha: 0.2, bias });
  }
  // 打中：闪光
  const hitTau = Math.max(0, sec - plan.hitSec);
  if (sec - plan.hitSec >= -START_EPS && hitTau < 0.14) out.push({ a: plan.target, w: lerp(1.8, 1.0, hitTau / 0.14) * s, color: CORE, alpha: (1 - hitTau / 0.14) ** 2, hot: 1, bias });
  return out;
};

/** 一张原版 sonic_boom 贴图：中心、半边长（格）、哪一帧（0～15）、灰度；facing：'beam' 平面垂直于线（侧面看是一道竖的椭圆），'camera' 朝镜头（原版） */
export type BoomSprite = { p: V3; half: number; frame: number; gray: number; facing: 'beam' | 'camera' };

/** 这一秒的音爆贴图：胸口那颗（出手前 0.4 秒放前 8 帧、出手后放后 8 帧）、线上的环（波前到了放第 9～15 帧）、波前的大环 */
export const sonicBoomSprites = (plan: SonicBoomFxPlan, sec: number, chest: V3 = plan.origin, ringFacing: 'beam' | 'camera' = 'beam'): BoomSprite[] => {
  const s = plan.scale;
  const out: BoomSprite[] = [];
  const tickSince = (t: number) => Math.floor((sec - t + START_EPS) * 20);
  const chestTick = tickSince(plan.fireSec - CONVERGE_SEC);
  if (chestTick >= 0 && chestTick < 16) out.push({ p: chest, half: 1.5 * s, frame: chestTick, gray: 1, facing: 'camera' });
  for (const ring of plan.rings) {
    const tick = tickSince(ring.sec);
    if (tick < 0 || RING_FIRST_FRAME + tick >= 16) continue;
    out.push({ p: ring.p, half: 1.5 * s * ring.size, frame: RING_FIRST_FRAME + tick, gray: ring.gray, facing: ringFacing });
  }
  const front = (sec - plan.fireSec) * plan.speed;
  if (front > 1 && front < plan.reach) {
    out.push({ p: [plan.origin[0] + plan.dir[0] * front, plan.origin[1] + plan.dir[1] * front, plan.origin[2] + plan.dir[2] * front], half: 2.1 * s, frame: 10, gray: 1, facing: ringFacing });
  }
  return out;
};
