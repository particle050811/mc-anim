// 幻影剑（纯模块）：七八把蓝色幻影剑在李樱身后两侧一对一对展开，一齐射出去，扎在目标身上，停一下一把把炸开（玻璃碎的那种：闪一下、火星四散）。
// 出处：拔刀剑：重锋 1.9.65（字节码）：急袭幻剑阵 EntityBlisteringSwords——rank S 8 把，第 i 把 k = i/2，局部偏移 x = ±(1 − 0.1k)（偶数在左）、y = 0.25k、z = −0.1k，
//   基点 = 脚底 + 眼高 × 0.8，剑尖朝视线；松手后第 i 把在第 i 刻射出，速度 3 格/刻（60 格/秒）、每刻 ×0.99；扎进实体后插着 100 刻再 burst
//   （GLASS_BREAK + 16 颗 CRIT，散布 0.5、速度 0.25），这里插 0.35 秒就炸（打斗节奏，用户 12-02 要快）。幻影剑模型 ss.obj（缩放 0.0075：剑尖在原点前 2.25 格、
//   剑柄尾在后 1.49 格），贴图纯白乘刀色、只画一层加在画面上（SummonedSwordRenderer）；阵型照原样放大 spread 倍、往后挪，让剑在身后展开（任务书：「在身后展开」）。
// 输出：每把剑这一刻的位置、朝向（幻影剑.tsx 画）、拖尾和剑脊的光片、闪光、火星、灯、冲击扭曲。坐标：场景坐标（格）；时间：秒。
import type { V3 } from '../../../engine/core/坐标.ts';
import { clamp01, easeOutCubic } from '../../../engine/core/数学.ts';
import type { FxLight } from '../动态光.tsx';
import type { Shock } from '../冲击扭曲状态.ts';
import type { GlowItem } from '../命中火花状态.ts';
import { SA_COLORS, easeOutBack, glowLine, rgbHex, rngFor, sparkGlows, unitOnSphere, vAdd, vAddScaled, vCross, vDist, vNorm, vScale, vSub, type SparkBirth } from './共用.ts';
import type { Flare } from './闪光状态.ts';

export type SummonedSwords = {
  /** 开始召唤（第一把出来）的时刻 */
  sec: number;
  /** 李樱脚底（场景） */
  feet: V3;
  /** 李樱朝向（度，同 骨架.tsx：0 朝 +Y，正 = 往左转） */
  yaw: number;
  /** 打哪（监守者胸口） */
  target: V3;
  /** 扎在目标上散开多大（格），默认 0.9 */
  targetSpread?: number;
  /** 几把，默认 8（rank S） */
  count?: number;
  /** 眼高，默认 1.62（玩家） */
  eyeHeight?: number;
  /** 一把把出来的间隔，默认 0.035 秒 */
  spawnStagger?: number;
  /** 召唤后多久一齐射出，默认 0.5 秒 */
  fireAt?: number;
  /** 一齐射出时每把的间隔，默认 1/60 秒（模组 1 刻，「一齐」压到一帧） */
  fireStagger?: number;
  /** 格/秒，默认 60 */
  speed?: number;
  /** 扎进去以后多久炸，默认 0.35 秒（每把再晚 0.02） */
  stickSec?: number;
  /** 阵型放大倍数，默认 1.7 */
  spread?: number;
  /** 阵型往身后挪多少格，默认 1.6 */
  back?: number;
  seed?: number;
};

/** 模型尺寸（格）：剑尖在原点前、剑柄尾在原点后 */
export const SS_TIP = 2.25;
export const SS_POMMEL = 1.49;
const D2R = Math.PI / 180;

type Plan = {
  spawn: number;
  fire: number;
  hit: number;
  burst: number;
  hover: V3;
  hitPoint: V3;
  dir: V3;
  roll: number;
  seed: number;
};
export type SwordState = { at: V3; dir: V3; roll: number; scale: number; alpha: number; phase: 'spawn' | 'hover' | 'fly' | 'stuck' | 'burst' };

const axesOf = (yaw: number) => {
  const f: V3 = [-Math.sin(yaw * D2R), Math.cos(yaw * D2R), 0];
  const left = vCross([0, 0, 1], f);
  return { f, left, up: [0, 0, 1] as V3 };
};

const planCache = new WeakMap<SummonedSwords, Plan[]>();
export const swordPlans = (s: SummonedSwords): Plan[] => {
  const hit = planCache.get(s);
  if (hit) return hit;
  const n = s.count ?? 8;
  const { f, left, up } = axesOf(s.yaw);
  const base = vAdd(s.feet, [0, 0, (s.eyeHeight ?? 1.62) * 0.8]);
  const spread = s.spread ?? 1.7, back = s.back ?? 1.6;
  const speed = s.speed ?? 60;
  const plans = Array.from({ length: n }, (_, i): Plan => {
    const r = rngFor(s.seed ?? 21, i);
    const k = Math.floor(i / 2);
    const side = i % 2 === 0 ? 1 : -1;
    const hover = vAdd(base, vAdd(vScale(left, side * (1 - 0.1 * k) * spread), vAdd(vScale(up, 0.25 * k * spread + 0.25), vScale(f, -0.1 * k * spread - back))));
    // 扎在目标上：以目标为心、和来的方向垂直的圆盘里散开
    const toT = vNorm(vSub(s.target, hover));
    const ax = vNorm(vCross(toT, up));
    const ay = vCross(ax, toT);
    const ang = r() * Math.PI * 2, rad = (s.targetSpread ?? 0.9) * Math.sqrt(r());
    const hitPoint = vAdd(s.target, vAdd(vScale(ax, rad * Math.cos(ang)), vScale(ay, rad * Math.sin(ang))));
    const dir = vNorm(vSub(hitPoint, hover));
    const spawn = s.sec + i * (s.spawnStagger ?? 0.035);
    const fire = s.sec + (s.fireAt ?? 0.5) + i * (s.fireStagger ?? 1 / 60);
    // 剑尖从悬着的位置飞到扎点（扎进去 0.7 格）
    const travel = Math.max(0, vDist(hover, hitPoint) - SS_TIP + 0.7);
    const hitSec = fire + travel / speed;
    return { spawn, fire, hit: hitSec, burst: hitSec + (s.stickSec ?? 0.35) + 0.02 * i, hover, hitPoint, dir, roll: r() * 360, seed: (s.seed ?? 21) * 97 + i };
  });
  planCache.set(s, plans);
  return plans;
};

/** 每把剑这一刻：出来（从小撑开、闪一下）→ 悬着（剑尖朝扎点，微微浮）→ 飞 → 插着（扎进去那一下抖）→ 炸（0.04 秒没） */
export const swordStates = (s: SummonedSwords, sec: number): SwordState[] => {
  const out: SwordState[] = [];
  const speed = s.speed ?? 60;
  for (const p of swordPlans(s)) {
    if (sec < p.spawn || sec >= p.burst + 0.04) continue;
    const r = rngFor(p.seed, 5);
    const bob = 0.04 * Math.sin((sec - p.spawn) * 9 + r() * 6);
    if (sec < p.fire) {
      const t = sec - p.spawn;
      const grow = easeOutBack(clamp01(t / 0.08));
      out.push({ at: vAdd(p.hover, [0, 0, bob]), dir: p.dir, roll: p.roll, scale: Math.max(0.01, grow), alpha: clamp01(t / 0.05), phase: t < 0.08 ? 'spawn' : 'hover' });
    } else if (sec < p.hit) {
      const at = vAddScaled(p.hover, p.dir, speed * (sec - p.fire));
      out.push({ at, dir: p.dir, roll: p.roll, scale: 1, alpha: 1, phase: 'fly' });
    } else {
      const stuckAt = vAddScaled(p.hover, p.dir, speed * (p.hit - p.fire));
      const t = sec - p.hit;
      // 扎进去那一下：沿剑身来回抖两下
      const shake = 0.12 * Math.exp(-t / 0.03) * Math.sin(t * 160);
      const at = vAddScaled(stuckAt, p.dir, shake);
      const alpha = sec < p.burst ? 1 : 1 - (sec - p.burst) / 0.04;
      out.push({ at, dir: p.dir, roll: p.roll, scale: 1, alpha, phase: sec < p.burst ? 'stuck' : 'burst' });
    }
  }
  return out;
};

/** 剑脊（护手到剑尖一条淡青细线，让剑身利落；太亮了剑会看成一根白针，蓝色剑身反而没了）、飞的时候身后的拖尾 */
export const swordGlows = (s: SummonedSwords, sec: number): GlowItem[] => {
  const out: GlowItem[] = [];
  const plans = swordPlans(s);
  const states = swordStates(s, sec);
  states.forEach((st) => {
    const tip = vAddScaled(st.at, st.dir, SS_TIP * st.scale * 0.98);
    const guard = vAddScaled(st.at, st.dir, -0.35 * st.scale);
    out.push(...glowLine(guard, tip, 0.006 * st.scale, SA_COLORS.rim, 0.2 * st.alpha, 3, 0.12));
    if (st.phase === 'fly') {
      const tail = vAddScaled(st.at, st.dir, -SS_POMMEL);
      out.push(...glowLine(vAddScaled(tail, st.dir, -2.8), tail, 0.03, SA_COLORS.body, 0.45, 2.5, 0.35));
    }
  });
  out.push(...swordSparks(s, sec, plans));
  return out;
};

const sparkCache = new WeakMap<SummonedSwords, SparkBirth[]>();
const swordSparks = (s: SummonedSwords, sec: number, plans: Plan[]): GlowItem[] => {
  let births = sparkCache.get(s);
  if (!births) {
    births = [];
    for (const p of plans) {
      const r = rngFor(p.seed, 9);
      // 扎进去：往回溅几颗；炸开：16 颗（模组的 burst）往四面散
      for (let j = 0; j < 6; j++) births.push({ sec: p.hit, p: p.hitPoint, v: vAdd(vScale(p.dir, -(4 + 6 * r())), vScale(unitOnSphere(r), 5)) });
      for (let j = 0; j < 16; j++) births.push({ sec: p.burst + 0.01 * r(), p: vAddScaled(p.hitPoint, p.dir, -0.8), v: vScale(unitOnSphere(r), 5 + 10 * r()) });
    }
    sparkCache.set(s, births);
  }
  return sparkGlows(births, sec, { life: 0.4, drag: 6, gravity: 10, width: 0.02, color: SA_COLORS.spark, seed: (s.seed ?? 21) + 3 });
};

/** 闪光：出来那一下剑心一个小四芒星；炸的时候尖刺爆开 + 四芒星 + 放射环 */
export const swordFlares = (s: SummonedSwords, sec: number): Flare[] => {
  const out: Flare[] = [];
  for (const p of swordPlans(s)) {
    const r = rngFor(p.seed, 13);
    const ts = sec - p.spawn;
    if (ts >= 0 && ts < 0.1) out.push({ tex: 'Star', at: vAddScaled(p.hover, p.dir, 0.4), size: 0.5, rot: r() * 0.6, color: SA_COLORS.rim, alpha: 0.8 * (1 - ts / 0.1), bias: 0.3 });
    const th = sec - p.hit;
    if (th >= 0 && th < 0.08) out.push({ tex: 'Star', at: p.hitPoint, size: 0.6, rot: r() * 0.6, color: SA_COLORS.core, alpha: 1 - th / 0.08, bias: 0.5 });
    const tb = sec - p.burst;
    if (tb >= 0 && tb < 0.22) {
      const at = vAddScaled(p.hitPoint, p.dir, -0.8);
      const u = tb / 0.22;
      // 八把炸在一处，每把的闪光压淡一点，叠起来不糊成一团白
      if (tb < 0.1) out.push({ tex: 'Burst01', at, size: 0.9 + 0.5 * (tb / 0.1), rot: r() * Math.PI * 2, color: SA_COLORS.rim, alpha: 0.6 * (1 - tb / 0.1) ** 1.5, bias: 0.6 });
      if (tb < 0.06) out.push({ tex: 'Star', at, size: 0.8, rot: r() * 0.6, color: SA_COLORS.core, alpha: 0.8 * (1 - tb / 0.06), bias: 0.6 });
      out.push({ tex: 'Halo', at, size: 0.4 + 1.2 * easeOutCubic(u), rot: r() * Math.PI * 2, color: SA_COLORS.body, alpha: 0.8 * (1 - u) ** 2, bias: 0.6 });
    }
  }
  return out;
};

/** 灯：剑悬着的时候阵中一盏蓝光，飞的时候跟着剑群的中心，炸的时候在炸点闪 */
export const swordLights = (s: SummonedSwords, sec: number): FxLight[] => {
  const out: FxLight[] = [];
  const states = swordStates(s, sec).filter((st) => st.phase !== 'burst');
  if (states.length) {
    const mid = states.reduce<V3>((acc, st) => vAdd(acc, vScale(st.at, 1 / states.length)), [0, 0, 0]);
    out.push({ at: mid, color: rgbHex(SA_COLORS.body), intensity: 3 + 0.6 * states.length, distance: 9 });
  }
  for (const p of swordPlans(s)) {
    const tb = sec - p.burst;
    if (tb >= 0 && tb < 0.2) out.push({ at: p.hitPoint, color: rgbHex(SA_COLORS.rim), intensity: 9 * Math.exp(-tb / 0.05), distance: 6 });
  }
  return out;
};

export const swordShocks = (s: SummonedSwords): Shock[] => swordPlans(s).map((p) => ({ at: vAddScaled(p.hitPoint, p.dir, -0.8), sec: p.burst, radius: 1.1, strength: 0.7 }));
