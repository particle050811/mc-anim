// 招式和招式真碰上（纯模块）：刀磕箭、刀对爪/拳、箭扎进监守者、刀劈炮弹。每种给：打中那一下（打中计划.ts 的 HitBurstPlan，这种碰法特有的火星、亮线已经并进它的 sparks、streaks，
//   直接交给 <HitBursts>）+ 碰完以后两边怎么动（箭打着转飞走、两边被推开、箭杆抖）。刀砍护盾、拳打护盾在 护盾裂纹.ts。
// 碰法特有的火星：刀磕箭沿刀刃一溜（从接触点往刀尖扫过去）；刀对爪一大扇（压在两人之间那个面里往外喷）；箭扎进去一圈（压在和箭垂直的面里）；刀劈炮弹沿切面喷。
// 坐标：场景坐标（Z 朝上，1 = 1 格）；时间：秒。
import type { V3 } from '../../engine/core/坐标.ts';
import { clamp01, easeOutCubic, lerp } from '../../engine/core/数学.ts';
import { planHitBurst, tierOf, TIERS, withExtras, type HitBurstPlan } from './打中计划.ts';
import type { SparkEmitter } from './火星.ts';
import { vAdd, vBasis, vCross, vDot, vLen, vMad, vNorm, vRotate, vScale, vSub } from './向量.ts';

const tierSparks = (strength: number) => TIERS[tierOf(strength)].sparks;

// ---------------- 刀磕箭 ----------------
export type ParryOptions = {
  sec: number;
  /** 刀碰到箭的那一点 */
  contact: V3;
  /** 那一刻刀根、刀尖（场景坐标） */
  bladeRoot: V3;
  bladeTip: V3;
  /** 箭飞来的速度（米/秒） */
  arrowVel: V3;
  strength?: number;
  /** 弹走的方向：不给按刀面把来箭反射过去 */
  deflect?: V3;
  /** 弹走的速度，默认来速的 0.35 */
  deflectSpeed?: number;
  /** 翻转圈/秒，默认 7 */
  tumble?: number;
  ground?: number;
  seed?: number;
  /** 这一下打中闪光的灯（亮度倍数、照多远、褪多快，同 打中计划.ts 的 light），不给照档 */
  light?: { scale?: number; distance?: number; decaySec?: number };
};
/** 弹走的箭：从 from 以 vel 飞、受重力，箭头绕 axis 每秒转 rate 圈（打着转），roll 跟着转 */
export type DeflectedArrow = { sec: number; from: V3; vel: V3; axis: V3; rate: number; gravity: number };
export type ParryPlan = { burst: HitBurstPlan; arrow: DeflectedArrow };

export const planParry = (o: ParryOptions): ParryPlan => {
  const strength = o.strength ?? 1.2;
  const seed = o.seed ?? 1;
  const blade = vNorm(vSub(o.bladeTip, o.bladeRoot));
  const vin = o.arrowVel;
  // 刀面法线：来箭反方向里和刀身垂直的那一份（朝箭来的那一侧）
  const back = vScale(vNorm(vin), -1);
  const face = vNorm(vSub(back, vScale(blade, vDot(back, blade))), vBasis(blade)[0]);
  const reflected = vSub(vin, vScale(face, 2 * vDot(vin, face)));
  const outDir = vNorm(o.deflect ?? reflected);
  const speed = o.deflectSpeed ?? vLen(vin) * 0.35;
  const burst = planHitBurst({ kind: 'parry', at: o.contact, sec: o.sec, strength, dir: vNorm(vin), normal: face, ground: o.ground, seed, ...(o.light ? { light: o.light } : {}) });
  // 沿刀刃一溜：接触点往刀尖 2 帧扫过去，往刀面外、偏刀尖方向溅
  const tipward = vDot(vSub(o.bladeTip, o.contact), blade) > 0 ? blade : vScale(blade, -1);
  const edgeEnd = vMad(o.contact, tipward, Math.max(0.15, Math.abs(vDot(vSub(o.bladeTip, o.contact), blade))) * 0.95);
  const edge: SparkEmitter = {
    sec: o.sec,
    at: o.contact,
    to: edgeEnd,
    sweepSec: 2 / 60,
    count: Math.round(tierSparks(strength) * 0.55),
    dir: vNorm(vMad(face, tipward, 0.8)),
    spread: 32,
    focus: 0.25,
    speed: [5, 24],
    drag: 6,
    gravity: 14,
    ground: o.ground,
    life: [0.15, 0.45],
    ember: [0.2, 0.5],
    width: 0.012,
    palette: 'steel',
    seed: seed * 53 + 1,
  };
  const axis = vNorm(vCross(outDir, blade), vBasis(outDir)[0]);
  return {
    burst: withExtras(burst, [edge], [{ from: o.contact, to: edgeEnd, sec: o.sec, durationSec: 3 / 60, w: 0.02 }]),
    arrow: { sec: o.sec, from: o.contact, vel: vScale(outDir, speed), axis, rate: o.tumble ?? 7, gravity: 20 },
  };
};

/** 弹走的箭这一刻：位置、箭头朝向、绕自身转（给 <Arrow p dir spin>）；sec 之前给 null */
export const deflectedArrowAt = (a: DeflectedArrow, sec: number): { p: V3; dir: V3; spin: number } | null => {
  const t = sec - a.sec;
  if (t < 0) return null;
  const p = vAdd(vMad(a.from, a.vel, t), [0, 0, -0.5 * a.gravity * t * t]);
  const turn = a.rate * Math.PI * 2 * t;
  return { p, dir: vRotate(vNorm(a.vel), a.axis, turn), spin: turn * 0.6 };
};

// ---------------- 刀对爪、对拳 ----------------
export type ClashOptions = {
  sec: number;
  contact: V3;
  /** 从 B 指向 A：A 被往这边推开，B 往反方向 */
  push: V3;
  strength?: number;
  /** 两边各被推开多远（格），默认按强度 0.4～1.2；推开用 pushSec 秒（默认 0.22），先快后慢 */
  pushA?: number;
  pushB?: number;
  pushSec?: number;
  ground?: number;
  seed?: number;
};
export type ClashPlan = { burst: HitBurstPlan; push: V3; pushA: number; pushB: number; sec: number; pushSec: number };

export const planClash = (o: ClashOptions): ClashPlan => {
  const strength = o.strength ?? 2;
  const seed = o.seed ?? 1;
  const push = vNorm([o.push[0], o.push[1], 0], [1, 0, 0]);
  const burst = planHitBurst({ kind: 'clash', at: o.contact, sec: o.sec, strength, dir: push, normal: [0, 0, 1], ground: o.ground, seed, sparkScale: 0.6 });
  // 一大扇：压在两人之间那个面里（法线 = 推开的方向），往上半圈喷，偏上
  const fan: SparkEmitter = {
    sec: o.sec,
    at: o.contact,
    count: Math.round(tierSparks(strength) * 0.9),
    dir: [0, 0, 1],
    spread: 105,
    fanNormal: push,
    fanThickness: 14,
    focus: 0.2,
    speed: [8, 42],
    drag: 5,
    gravity: 15,
    ground: o.ground,
    bounce: 0.38,
    life: [0.35, 1.2],
    ember: [0.4, 1.2],
    width: 0.016,
    palette: 'gold',
    seed: seed * 59 + 1,
  };
  const k = clamp01((strength - 0.3) / 2.7);
  // 两人之间再炸开一团金色光点（原片 0:48.7 那一大蓬满屏亮点）：往四面飘、几乎不落、活 1～2.2 秒
  const motes: SparkEmitter = {
    sec: o.sec,
    at: o.contact,
    count: Math.round(lerp(60, 220, k)),
    dir: [0, 0, 1],
    spread: 180,
    focus: 0,
    speed: [2, 11],
    drag: 2.4,
    gravity: 0.8,
    life: [1, 2.2],
    width: 0.032,
    heat: 0.85,
    shutter: 1 / 200,
    palette: 'gold',
    seed: seed * 59 + 2,
  };
  return { burst: withExtras(burst, [fan, motes]), push, pushA: o.pushA ?? lerp(0.4, 1.2, k), pushB: o.pushB ?? lerp(0.4, 1.2, k), sec: o.sec, pushSec: o.pushSec ?? 0.22 };
};

/** 推开的位移（加在各自的位置上）：A 往 +push、B 往 −push，pushSec 里先快后慢 */
export const clashPushAt = (p: ClashPlan, sec: number, who: 'A' | 'B'): V3 => {
  const k = easeOutCubic(clamp01((sec - p.sec) / p.pushSec));
  return vScale(p.push, (who === 'A' ? p.pushA : -p.pushB) * k);
};

// ---------------- 箭扎进监守者 ----------------
export type ImpaleOptions = { sec: number; at: V3; /** 箭飞的方向 */ dir: V3; strength?: number; ground?: number; seed?: number };
export type ImpalePlan = { burst: HitBurstPlan; sec: number; dir: V3; axis: V3; amp: number; freq: number; decay: number };

export const planImpale = (o: ImpaleOptions): ImpalePlan => {
  const strength = o.strength ?? 1.6;
  const seed = o.seed ?? 1;
  const dir = vNorm(o.dir);
  const burst = planHitBurst({ kind: 'warden', at: o.at, sec: o.sec, strength, dir, normal: vScale(dir, -1), ground: o.ground, seed, sparkScale: 0.5 });
  // 一圈：压在和箭垂直的面里往四周喷
  const ring: SparkEmitter = {
    sec: o.sec,
    at: o.at,
    count: Math.round(tierSparks(strength) * 0.6),
    dir: [0, 0, 1],
    spread: 180,
    fanNormal: dir,
    fanThickness: 20,
    focus: 0,
    speed: [5, 20],
    drag: 6,
    gravity: 12,
    ground: o.ground,
    life: [0.2, 0.55],
    ember: [0.2, 0.6],
    width: 0.013,
    palette: 'sculk',
    seed: seed * 61 + 1,
  };
  return { burst: withExtras(burst, [ring]), sec: o.sec, dir, axis: vBasis(dir)[0], amp: 9, freq: 14, decay: 0.18 };
};

/** 扎进去以后箭杆抖：朝向绕和箭垂直的轴来回摆，幅度 amp° 按 decay 秒褪掉 */
export const impaleArrowDir = (p: ImpalePlan, sec: number): V3 => {
  const t = sec - p.sec;
  if (t < 0) return p.dir;
  const a = ((p.amp * Math.PI) / 180) * Math.exp(-t / p.decay) * Math.sin(2 * Math.PI * p.freq * t);
  return vRotate(p.dir, p.axis, a);
};

// ---------------- 刀劈炮弹 ----------------
export type CleaveOptions = {
  sec: number;
  /** 炮弹中心（刀劈过的那一点） */
  at: V3;
  /** 刀扫过的方向 */
  sweep: V3;
  /** 切面的法线（两半往 ±它分开，由「投射物」那一路给两半） */
  cutNormal: V3;
  /** 炮弹半径（格），默认 0.25：切口亮线这么长 */
  radius?: number;
  strength?: number;
  ground?: number;
  seed?: number;
};
export const planCleave = (o: CleaveOptions): HitBurstPlan => {
  const strength = o.strength ?? 1.8;
  const seed = o.seed ?? 1;
  const sweep = vNorm(o.sweep);
  const n = vNorm(o.cutNormal);
  const r = o.radius ?? 0.25;
  const burst = planHitBurst({ kind: 'cleave', at: o.at, sec: o.sec, strength, dir: sweep, normal: sweep, ground: o.ground, seed, sparkScale: 0.5 });
  // 沿切面喷：压在切面里，顺着刀扫过去的方向
  const fan: SparkEmitter = {
    sec: o.sec,
    at: o.at,
    count: Math.round(tierSparks(strength) * 0.8),
    dir: sweep,
    spread: 75,
    fanNormal: n,
    fanThickness: 6,
    focus: 0.3,
    speed: [8, 38],
    drag: 5,
    gravity: 14,
    ground: o.ground,
    life: [0.2, 0.7],
    ember: [0.3, 0.8],
    width: 0.015,
    palette: 'steel',
    seed: seed * 67 + 1,
  };
  // 切口：一道横过炮弹的亮线（在切面里、和刀扫的方向垂直）
  const across = vNorm(vCross(n, sweep));
  return withExtras(burst, [fan], [{ from: vMad(o.at, across, -r * 1.6), to: vMad(o.at, across, r * 1.6), sec: o.sec, durationSec: 4 / 60, w: 0.03 }]);
};
