// 监守者音爆的过程（纯模块）：原版第 34 刻一整条线同时出现、瞬时打到（监守者音波.tsx）；这里拆成蓄力、出手、飞行、打中，时间和 Warden 的音爆动作对齐。
// - 蓄力（chargeStartSec → fireSec）：Warden 的 音爆 = 秒 − chargeStartSec。胸口一团白蓝光越来越亮；几圈往胸口收的扭曲环（implode）和淡淡的光环；
//   出手前 0.4 秒原版 sonic_boom 贴图前 8 帧（碎片往里聚成一点）在胸口放一遍。
// - 出手（fireSec，默认 chargeStartSec + 1.7 = 原版第 34 刻；动作里这时肋骨张开、身子往前送）：胸口炸开一圈大冲击 + 闪光，胸口那颗接着放贴图后 8 帧（炸开成环、散掉）。
// - 飞行：波前按 speed（默认 120 格/秒，40 格 1/3 秒）沿直线跑，每跑过 ringSpacing 格（默认 2；原版每格一个，排太密像弹簧）放一个音爆环（贴图第 9～15 帧，0.35 秒散完）；波前带一个大环和一点亮光；
//   跑过的地方空气鼓成一根管子（ShockTube），0.35 秒恢复。线照原版穿过目标再往后 overshoot 格。
// - 打中（hitSec = fireSec + 距离 / speed）：打到点再炸一圈大冲击 + 白蓝火花 + 闪光。
// 用户 12-01「那个音波攻击是瞬时完成，应该也有个攻击过程」，12-02 要光特效、环境交互到《设身处地10》的量级，第三版加了：
// - 蓄力：胸口一团冷青色的光越来越亮、照亮它自己和周围（动态光 sonicBoomLights）；四周的能量线打着旋往胸口收（原片 0:46.7 那种，inflow），尘被吸进胸口、地上的细碎往上飘（puffs），
//   出手那一刻细碎被一下崩开；地上的碎块（真实贴图）被吸起来、成串地打着旋卷进胸口（原片 0:47.2 的一串方块，breakEvents 里的 suck，
//   一串走同一条螺旋、拖着连成亮带的青线），能量线少一点（10 条）但更长更亮、打着旋（带泛光）；蓄力的光球出手那一下 0.08 秒收掉，出手、打中只闪一个小白核 + 放射光芒；
// - 出手：一条粗的亮芯（白青，飞过以后 0.25 秒褪）+ 原版 sonic_boom 环 + 空气管子（粗一倍），波前带一盏灯一路照亮两边的墙；
// - 打中：白青闪光 + 一把亮线火星 + 一股尘，轰出一条沟（breakEvents：沿地面一条锥、打到点再一条锥穿过去，碎块往两边翻成看得见的弧，尘墙由崩碎计划的锥出、晚 0.35 秒起），调用处并进画布那份崩碎计划。
// 坐标：场景坐标（Z 朝上，格）；时间：秒（开始时刻留 START_EPS 容差）。画在 监守者音爆过程.tsx；扭曲交给 ShockDistortion（plan.shocks、plan.tube）。
import type { V3 } from '../../engine/core/坐标.ts';
import { clamp01, easeInQuad, easeOutCubic, lerp, mulberry32, smoothstep } from '../../engine/core/数学.ts';
import { mountainSonicTrench, type BreakEvent } from './方块崩碎预设.ts';
import { START_EPS, type Shock, type ShockTube } from './冲击扭曲状态.ts';
import type { FxLight } from './动态光.tsx';
import { Glow } from './光片项.ts';
import { hexRgb, sparkPresets, type GlowItem, type HitSpark, type Rgb } from './命中火花状态.ts';
import { Ember, emberGlows, Ray } from './爆炸计划.ts';
import { dustColors, dustJet, planeAxes, Puff, puffAt, suctionDust } from './烟尘计划.ts';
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
  /** 监守者脚下的地面高度（场景 z）：吸进来的尘、往上飘的细碎从这里起；不给按 origin 往下 1.6 */
  ground?: number;
  /** 轰出的沟：false 不碎方块；r0、r1 是沟起点、终点的半径（默认 1.0、2.0），from 是离起点多远开始（默认 3 格） */
  trench?: false | { r0?: number; r1?: number; from?: number };
  /** 尘的颜色（sRGB），默认古城深板岩灰 */
  dustColor?: Rgb;
  /** 动态光亮度倍数，默认 1 */
  light?: number;
  /** 蓄力时往胸口收的东西从多远起的倍数，默认 1：能量线 4～8 格、吸起来的碎块串 3.3～5.5 格、吸进来的尘 5.5 格。
   *  有人站在它跟前、镜头从人背后拍时调小，这些就不从人身上、镜头跟前扫过去 */
  chargeRadius?: number;
  /** 破坏规模档位：normal 保持原样；mountain 启用宽 5～8 格贯通巨沟、满屏多尺度飞石、沟沿翘块与加宽空气扭曲管（用户 12-04 第 7 条） */
  tier?: 'normal' | 'mountain';
};

/** 一条往胸口收的能量线：出生、收进去用几秒、从胸口往外的方向（单位）、起始离胸口多远、转几圈、宽 */
export class InflowLine {
  readonly sec: number;
  readonly dur: number;
  readonly dir: V3;
  readonly r0: number;
  readonly swirl: number;
  readonly width: number;
  constructor(sec: number, dur: number, dir: V3, r0: number, swirl: number, width: number) {
    this.sec = sec;
    this.dur = dur;
    this.dir = dir;
    this.r0 = r0;
    this.swirl = swirl;
    this.width = width;
  }
}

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
  ground: number;
  /** 轰出的沟（并进画布那份崩碎计划）；trench: false 时空 */
  breakEvents: BreakEvent[];
  /** 烟尘团：吸进胸口的尘、往上飘又被崩开的细碎、打中扬的尘 */
  puffs: Puff[];
  /** 往胸口收的能量线 */
  inflow: InflowLine[];
  /** 打中崩出的亮线火星 */
  hitEmbers: Ember[];
  /** 出手、打中那一下的放射光芒（不拿一个大白球盖住画面） */
  fireRays: Ray[];
  hitRays: Ray[];
  light: number;
};

const SPARK_HOT = hexRgb('#effdff');
const SPARK_COOL = hexRgb('#2fc6e8');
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
  const isMountain = o.tier === 'mountain';
  // 出手前 1.3 秒起每 0.3 秒收一圈，每圈 0.42 秒，最后一圈正好收进出手那一下
  const convergeSecs = [0, 1, 2, 3].map((j) => fireSec - 1.3 + j * 0.3).filter((t) => t >= o.chargeStartSec);
  const converging: Shock[] = convergeSecs.map((t) => ({ at: o.origin, sec: t, radius: (isMountain ? 4.8 : 3.2) * scale, ringSec: CONVERGE_RING_SEC, strength: 1.1, chroma: 0.12, implode: true }));
  const shocks: Shock[] = [
    ...converging,
    { at: o.origin, sec: fireSec, radius: (isMountain ? 8.5 : 5) * scale, ringSec: 0.34, strength: isMountain ? 1.35 : 1.1, chroma: 0.17, blur: 0.035, ...(isMountain ? { rim: 0.32, rimColor: [0.65, 0.96, 1] as const } : {}) },
    { at: o.target, sec: hitSec, radius: (isMountain ? 9.5 : 4) * scale, ringSec: 0.38, strength: isMountain ? 1.5 : 1.2, chroma: 0.2, blur: 0.055, ...(isMountain ? { rim: 0.36, rimColor: [0.65, 0.96, 1] as const } : {}) },
  ];
  // ---- 蓄力的能量线、尘、细碎 ----
  const ground = o.ground ?? o.origin[2] - 1.6;
  const dustColor = o.dustColor ?? dustColors.deepslate;
  const ir = mulberry32(seed * 6131 + 7);
  const inflow: InflowLine[] = [];
  const lineCount = Math.round(10 * scale);
  for (let i = 0; i < lineCount; i++) {
    const frac = (i + ir()) / lineCount;
    const dur = 0.55 + 0.35 * ir();
    // 越到后面越密：出生时刻按 frac^0.7 往出手前挤
    const birth = lerp(o.chargeStartSec + 0.1, fireSec - 0.12 - dur * 0.6, frac ** 0.7);
    if (birth < o.chargeStartSec) continue;
    const a = ir() * Math.PI * 2, z = lerp(-0.6, 0.8, ir());
    const h = Math.sqrt(1 - z * z);
    inflow.push(new InflowLine(birth, dur, [h * Math.cos(a), h * Math.sin(a), z], (4 + 4 * ir()) * scale * (o.chargeRadius ?? 1), (ir() < 0.5 ? -1 : 1) * (0.8 + 0.6 * ir()), (0.05 + 0.04 * ir()) * scale));
  }
  const puffs: Puff[] = [...suctionDust({ sec0: o.chargeStartSec + 0.1, sec1: fireSec - 0.3, to: o.origin, radius: 5.5 * scale * (o.chargeRadius ?? 1), ground, count: Math.round(40 * scale), color: dustColor, seed: seed * 3 + 1 })];
  // 地上的细碎往上飘（到出手那一刻），出手那一刻从胸口往外崩开
  const br = mulberry32(seed * 977 + 13);
  const bits = Math.round(70 * scale);
  for (let i = 0; i < bits; i++) {
    const birth = lerp(o.chargeStartSec + 0.15, fireSec - 0.25, br());
    const a = br() * Math.PI * 2, rr = (0.8 + 4.5 * Math.sqrt(br())) * scale;
    const p: V3 = [o.origin[0] + Math.cos(a) * rr, o.origin[1] + Math.sin(a) * rr, ground + 0.05];
    const rising = new Puff({ sec: birth, p, v: [0, 0, 0.6 + 1.4 * br()], drag: 0.6, rise: 0.4, r0: 0.035 + 0.04 * br(), r1: 0.05 + 0.05 * br(), life: fireSec - birth, alpha: 0.95, fadeIn: 0.15, fadeOut: 0.02, color: [0.12, 0.12, 0.13], angle: br() * 6.28, spin: (br() - 0.5) * 6, tex: i % 4 });
    puffs.push(rising);
    const at = puffAt(rising, fireSec - 1e-4);
    if (!at) continue;
    const away: V3 = [at.p[0] - o.origin[0], at.p[1] - o.origin[1], at.p[2] - o.origin[2] + 0.5];
    const n = Math.hypot(...away) || 1;
    const sp = 9 + 9 * br();
    puffs.push(new Puff({ sec: fireSec, p: at.p, v: [(away[0] / n) * sp, (away[1] / n) * sp, (away[2] / n) * sp], drag: 2.5, rise: -6, r0: at.r, r1: at.r, life: 0.5 + 0.5 * br(), alpha: 0.95, fadeIn: 0.001, fadeOut: 0.4, color: [0.12, 0.12, 0.13], angle: at.angle, spin: (br() - 0.5) * 10, tex: i % 4, floor: ground }));
  }
  // 打中：一股尘往前、往上翻；亮线火星往四周甩
  puffs.push(...dustJet({ sec: hitSec + 0.1, at: o.target, dir: [dir[0], dir[1], dir[2] + 0.6], speed: 9 * scale, count: Math.round(26 * scale), cone: 0.9, size: 0.85 * scale, life: 2.2, color: dustColor, floor: ground, seed: seed * 3 + 2, spreadSec: 0.08 }));
  const hitEmbers: Ember[] = [];
  const hr = mulberry32(seed * 3121 + 5);
  for (let i = 0; i < Math.round(120 * scale); i++) {
    const z = hr() * 2 - 1, a = hr() * Math.PI * 2, h = Math.sqrt(1 - z * z);
    const d: V3 = [h * Math.cos(a) * 0.7 - dir[0] * 0.5, h * Math.sin(a) * 0.7 - dir[1] * 0.5, Math.abs(z) * 0.8 + 0.1];
    const n = Math.hypot(...d) || 1;
    const sp = (18 + 30 * hr() * hr()) * scale;
    hitEmbers.push(new Ember(hitSec + 0.02 * hr(), o.target, [(d[0] / n) * sp, (d[1] / n) * sp, (d[2] / n) * sp], 2.4 + 2 * hr(), 14, 0.3 + 0.6 * hr(), 0.025 + 0.02 * hr(), 0.03 + 0.02 * hr(), SPARK_HOT, SPARK_COOL, 0, 0, ground));
  }
  // 沟：沿地面一条锥（从起点前 3 格起，越往前越宽、啃进地里越深），打到点再一条锥顺着线穿过去（打的是墙就是一个洞）
  const breakEvents: BreakEvent[] = [];
  if (o.trench !== false) {
    const t = o.trench ?? {};
    const start = t.from ?? 3;
    const flat = (d: number): V3 => [o.origin[0] + dir[0] * d, o.origin[1] + dir[1] * d, ground + (isMountain ? 0.2 : 0.45)];
    if (isMountain) {
      const r0 = t.r0 ?? 2.6, r1 = t.r1 ?? 4.2;
      const trails = { count: Math.round(115 * scale), dur: 0.55, color: [0.55, 0.95, 1] as Rgb, width: 0.038, len: 0.12, fall: 1.0, includeDebris: true };
      if (distance > start + 1)
        breakEvents.push(
          mountainSonicTrench({
            sec: fireSec + start / speed,
            from: flat(start),
            to: flat(reach),
            r0,
            r1,
            speed,
            push: 26,
            spread: 24,
            lift: 18,
            dust: 0.85,
            dustDelay: 0.28,
            trails,
            seed: seed * 7 + 11,
            dustColor,
          }),
        );
      breakEvents.push(
        mountainSonicTrench({
          sec: hitSec - 1 / speed,
          from: at(distance - 1),
          to: at(reach),
          r0: Math.max(2.6, 2.6 * scale),
          r1: Math.max(4.4, 4.4 * scale),
          speed,
          push: 34,
          spread: 18,
          lift: 14,
          maxDebris: 420,
          chips: 1200,
          dust: 0.85,
          dustDelay: 0.22,
          trails,
          seed: seed * 7 + 13,
          dustColor,
        }),
      );
    } else {
      const r0 = t.r0 ?? 1.0, r1 = t.r1 ?? 2.0;
      // 一部分碎渣头 0.45 秒拖青色亮线、贴着弯路画：黑地上翻起来的弧靠这条线看得见（尘晚 0.25～0.35 秒起）
      const trails = { count: Math.round(50 * scale), dur: 0.45, color: [0.55, 0.95, 1] as Rgb, width: 0.03, len: 0.1 };
      if (distance > start + 1) breakEvents.push({ kind: 'cone', sec: fireSec + start / speed, from: flat(start), to: flat(reach), r0, r1, speed, push: 10, spread: 14, lift: 10, dust: 0.7, dustDelay: 0.35, trails, seed: seed * 7 + 11, dustColor });
      breakEvents.push({ kind: 'cone', sec: hitSec - 1 / speed, from: at(distance - 1), to: at(reach), r0: 1.4 * scale, r1: 2.2 * scale, speed, push: 16, spread: 8, lift: 6, dust: 0.7, dustDelay: 0.25, trails, seed: seed * 7 + 13, dustColor });
    }
  }
  // 蓄力：地上的碎块成串地被吸起来卷进胸口（不碎格，贴图取脚下那格）
  // 五串、每串四十来块走同一条螺旋；四成拖一截贴着弯路的青色亮线，前后的线连成一条亮带，方块是带子上的黑珠子（幽匿块、深板岩是黑的，光有方块在黑地上看不出成串）
  breakEvents.push({ kind: 'suck', sec0: o.chargeStartSec + 0.15, sec1: fireSec - 0.04, to: o.origin, radius: 5.5 * scale * (o.chargeRadius ?? 1), ground, count: Math.round(200 * scale), streams: 5, size: [0.14, 0.36], swirl: 1.1, trails: { count: Math.round(80 * scale), dur: 1.1, color: [0.55, 0.95, 1], width: 0.03, len: 0.14, fall: 0.3 }, seed: seed * 7 + 17 });
  // 出手、打中的放射光芒：出手的贴着出手方向的垂直面散开，打中的四面八方
  const rr = mulberry32(seed * 811 + 3);
  const [pu, pw] = planeAxes(dir);
  const fireRays = Array.from({ length: 12 }, () => {
    const a = rr() * Math.PI * 2, f = (rr() - 0.3) * 0.5;
    const d = norm3([pu[0] * Math.cos(a) + pw[0] * Math.sin(a) + dir[0] * f, pu[1] * Math.cos(a) + pw[1] * Math.sin(a) + dir[1] * f, pu[2] * Math.cos(a) + pw[2] * Math.sin(a) + dir[2] * f]);
    return new Ray(d, (1.2 + 2.2 * rr()) * scale, (0.04 + 0.05 * rr()) * scale, 0.06 + 0.06 * rr());
  });
  const hitRays = Array.from({ length: 16 }, () => {
    const z = -0.2 + 1.1 * rr(), a = rr() * Math.PI * 2, h = Math.sqrt(Math.max(0, 1 - z * z));
    return new Ray([h * Math.cos(a), h * Math.sin(a), z], (1.5 + 3 * rr()) * scale, (0.05 + 0.06 * rr()) * scale, 0.07 + 0.07 * rr());
  });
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
    tube: { from: o.origin, to: at(reach), startSec: fireSec, speed, halfWidth: (isMountain ? 2.8 : 1.5) * scale, strength: isMountain ? 1.35 : 1.1, chroma: isMountain ? 0.18 : 0.14, decaySec: isMountain ? 0.5 : 0.4 },
    rings,
    sparks: [{ ...sparkPresets.blade, at: o.target, sec: hitSec, size: (isMountain ? 2.1 : 1.4) * scale, count: isMountain ? 24 : 14, color: '#bdf4ff', dir: [-dir[0], -dir[1], -dir[2]], focus: 0.2, seed: seed * 31 + 7 }],
    impacts: [
      { sec: fireSec, strength: isMountain ? 0.015 : 0.008, dir: [-dir[0], -dir[1], -dir[2]], durationSec: isMountain ? 0.3 : 0.2 },
      { sec: hitSec, strength: isMountain ? 0.032 : 0.018, dir, durationSec: isMountain ? 0.55 : 0.4 },
    ],
    ground,
    breakEvents,
    puffs,
    inflow,
    hitEmbers,
    fireRays,
    hitRays,
    light: o.light ?? 1,
  };
};

const norm3 = (v: readonly number[]): V3 => {
  const n = Math.hypot(v[0]!, v[1]!, v[2]!) || 1;
  return [v[0]! / n, v[1]! / n, v[2]! / n];
};
/** 放射光芒在出现后 tau 秒：从中心一下子长出去（头 90 格/秒），按各自的 life 褪 */
const rayGlows = (at: V3, rays: readonly Ray[], tau: number, color: Rgb, bias: number): GlowItem[] => {
  const out: GlowItem[] = [];
  for (const r of rays) {
    const u = tau / r.life;
    if (u >= 1) continue;
    const head = Math.min(r.len, 0.25 + 90 * tau), tail = Math.max(0.1, head * (0.1 + 0.6 * u));
    out.push(new Glow([at[0] + r.dir[0] * tail, at[1] + r.dir[1] * tail, at[2] + r.dir[2] * tail], [at[0] + r.dir[0] * head, at[1] + r.dir[1] * head, at[2] + r.dir[2] * head], r.width * (1 - 0.5 * u), color, (1 - u) ** 1.5, 0.9 * (1 - u), bias));
  }
  return out;
};

/** plan.shocks 里往里收的那几圈换到这一刻的胸口（蓄力时身子往后仰、往前送，胸口跟着走）；chest 是这一秒的胸口 */
export const sonicBoomShocksAt = (plan: SonicBoomFxPlan, chest: V3): Shock[] => plan.shocks.map((s) => (s.implode ? { ...s, at: chest } : s));

/** 模型正面（−Y）转向 from → to 的实体转角（度，绕 Z，同画面里套在 Warden 外面那层 group 的 rotation） */
export const wardenYawToward = (from: readonly number[], to: readonly number[]) => (Math.atan2(to[0]! - from[0]!, -(to[1]! - from[1]!)) * 180) / Math.PI;

const CORE = hexRgb('#c6f7ff');
const HALO = hexRgb('#3fd3ee');
const LINE = hexRgb('#6ff4ff');

/** 这一秒的光片：胸口的蓄力光、往里收的光环、出手和打中的闪光、波前的亮点。chest 是这一刻的胸口（不给用 origin） */
export const sonicBoomGlows = (plan: SonicBoomFxPlan, sec: number, chest: V3 = plan.origin): GlowItem[] => {
  const s = plan.scale;
  const out: GlowItem[] = [];
  const bias = 0.6 * s;
  // 蓄力：越来越亮，出手那一下 0.08 秒收掉（不留一个大光球）；一点点闪（固定频率，不随机）
  const charge = smoothstep(plan.chargeStartSec + 0.15, plan.fireSec, sec);
  const after = sec >= plan.fireSec ? clamp01(1 - (sec - plan.fireSec) / 0.08) ** 2 : 1;
  const k = sec < plan.chargeStartSec ? 0 : charge * after;
  if (k > 0.002) {
    const flicker = 0.88 + 0.12 * Math.sin(sec * 53) * Math.sin(sec * 31 + 1.3);
    out.push({ a: chest, w: (0.12 + 0.26 * k) * s, color: CORE, alpha: (0.3 + 0.7 * k * k) * flicker, hot: 0.9, bias });
    out.push({ a: chest, w: (0.4 + 0.55 * k) * s, color: HALO, alpha: (0.1 + 0.22 * k * k) * flicker, hot: 0, bias });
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
    if (fireTau < 0.035) out.push({ a: chest, w: lerp(0.45, 0.25, fireTau / 0.035) * s, color: CORE, alpha: 1 - 0.5 * (fireTau / 0.035), hot: 1, bias });
    out.push(...rayGlows(chest, plan.fireRays, fireTau, CORE, bias));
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
  if (sec - plan.hitSec >= -START_EPS && hitTau < 0.2) {
    if (hitTau < 0.04) out.push({ a: plan.target, w: lerp(0.55, 0.3, hitTau / 0.04) * s, color: CORE, alpha: 1 - 0.5 * (hitTau / 0.04), hot: 1, bias });
    out.push(...rayGlows(plan.target, plan.hitRays, hitTau, CORE, bias));
  }
  out.push(...inflowGlows(plan, sec, chest, charge), ...beamGlows(plan, sec), ...emberGlows(plan.hitEmbers, sec));
  return out;
};

/** 能量线在 k（0 = 刚出生、1 = 收进胸口）时的位置：从胸口往 dir 方向 r0 × (1 − k)，绕竖直轴转 swirl × π × k */
const inflowPoint = (chest: V3, ln: InflowLine, k: number): V3 => {
  const ang = ln.swirl * Math.PI * k;
  const c = Math.cos(ang), sn = Math.sin(ang);
  const r = ln.r0 * (1 - k);
  return [chest[0] + (ln.dir[0] * c - ln.dir[1] * sn) * r, chest[1] + (ln.dir[0] * sn + ln.dir[1] * c) * r, chest[2] + ln.dir[2] * r];
};
// 往胸口收的能量线：越收越快（进度 u²），头亮尾暗，八截折线拼出打着旋的一长条，头上一颗亮点（原片 0:46.7 线头带着闪光）；越到出手越亮
const inflowGlows = (plan: SonicBoomFxPlan, sec: number, chest: V3, charge: number): GlowItem[] => {
  const out: GlowItem[] = [];
  if (sec >= plan.fireSec) return out;
  const bright = 0.35 + 0.65 * charge;
  for (const ln of plan.inflow) {
    const u = (sec - ln.sec) / ln.dur;
    if (u < 0 || u >= 1) continue;
    const kh = u * u, kt = Math.max(0, u - 0.6) ** 2;
    const fade = Math.min(1, u / 0.12) * bright;
    let prev = inflowPoint(chest, ln, kt);
    for (let j = 1; j <= 8; j++) {
      const k = lerp(kt, kh, j / 8);
      const p = inflowPoint(chest, ln, k);
      out.push(new Glow(prev, p, ln.width * (1 - 0.5 * k) * (0.45 + 0.55 * j / 8), LINE, fade * (0.25 + 0.75 * j / 8), 0.7 * j / 8, 0.3));
      prev = p;
    }
    // 线上几颗一闪一闪的亮点（原片的光带上闪着碎光）
    for (let g = 0; g < 4; g++) {
      const kg = lerp(kt, kh, (g + 0.5) / 4.3);
      const tw = 0.5 + 0.5 * Math.sin(sec * (37 + 11 * g) + ln.sec * 13 + g * 2.1);
      out.push(new Glow(inflowPoint(chest, ln, kg), undefined, ln.width * 1.5, CORE, fade * 0.7 * tw, 0.8, 0.3));
    }
    out.push(new Glow(prev, undefined, ln.width * 2.6 * (1 - 0.5 * kh), LINE, fade * 0.75, 0.8, 0.3));
  }
  return out;
};
// 亮芯：出手以后波前跑过的那一段，从胸口连到波前（离波前越远越淡，跑过 0.25 秒褪完），分四截画出浓淡
const BEAM_FADE = 0.25;
const beamGlows = (plan: SonicBoomFxPlan, sec: number): GlowItem[] => {
  const out: GlowItem[] = [];
  const ft = sec - plan.fireSec;
  if (ft < -START_EPS) return out;
  const head = Math.min(plan.reach, Math.max(0, ft) * plan.speed);
  const tail = Math.max(0, (ft - BEAM_FADE) * plan.speed);
  if (head <= tail + 1e-3) return out;
  const at = (d: number): V3 => [plan.origin[0] + plan.dir[0] * d, plan.origin[1] + plan.dir[1] * d, plan.origin[2] + plan.dir[2] * d];
  const alphaAt = (d: number) => clamp01(1 - (ft - d / plan.speed) / BEAM_FADE);
  const s = plan.scale;
  for (let j = 0; j < 4; j++) {
    const d0 = lerp(tail, head, j / 4), d1 = lerp(tail, head, (j + 1) / 4);
    const a = alphaAt((d0 + d1) / 2);
    out.push(new Glow(at(d0), at(d1), 0.11 * s, CORE, 0.95 * a, 0.9, 0.3));
    out.push(new Glow(at(d0), at(d1), 0.5 * s, HALO, 0.28 * a, 0, 0.3));
  }
  return out;
};

/** 泛光那一层（泛光光片.tsx 的 BloomGlowQuads）：蓄力时胸口一圈柔光、出手和打中的闪、亮芯 */
export const sonicBoomBloom = (plan: SonicBoomFxPlan, sec: number, chest: V3 = plan.origin): GlowItem[] => {
  const s = plan.scale;
  const out: GlowItem[] = [];
  const charge = smoothstep(plan.chargeStartSec + 0.15, plan.fireSec, sec);
  const after = sec >= plan.fireSec ? clamp01(1 - (sec - plan.fireSec) / 0.08) ** 2 : 1;
  const k = sec < plan.chargeStartSec ? 0 : charge * after;
  if (k > 0.002) out.push(new Glow(chest, undefined, (0.3 + 0.45 * k) * s, HALO, 0.12 + 0.26 * k * k, 0.3 * k));
  const ft = sec - plan.fireSec;
  if (ft >= -START_EPS && ft < 0.1) out.push(new Glow(chest, undefined, lerp(0.5, 0.8, ft / 0.1) * s, CORE, 0.45 * (1 - ft / 0.1) ** 2, 0.6));
  const ht = sec - plan.hitSec;
  if (ht >= -START_EPS && ht < 0.12) out.push(new Glow(plan.target, undefined, lerp(0.6, 0.9, ht / 0.12) * s, CORE, 0.5 * (1 - ht / 0.12) ** 2, 0.6));
  // 能量线的柔光（线头那一半）
  if (sec < plan.fireSec) {
    for (const ln of plan.inflow) {
      const u = (sec - ln.sec) / ln.dur;
      if (u < 0 || u >= 1) continue;
      const kh = u * u, km = lerp(Math.max(0, u - 0.6) ** 2, kh, 0.5);
      out.push(new Glow(inflowPoint(chest, ln, km), inflowPoint(chest, ln, kh), ln.width * 2.4, LINE, 0.15 * Math.min(1, u / 0.12) * (0.4 + 0.6 * charge), 0.3));
    }
  }
  const head = Math.min(plan.reach, Math.max(0, ft) * plan.speed);
  const tail = Math.max(0, (ft - BEAM_FADE) * plan.speed);
  if (ft >= 0 && head > tail + 1e-3) {
    const at = (d: number): V3 => [plan.origin[0] + plan.dir[0] * d, plan.origin[1] + plan.dir[1] * d, plan.origin[2] + plan.dir[2] * d];
    out.push(new Glow(at(lerp(tail, head, 0.5)), at(head), 0.35 * s, HALO, 0.6, 0.3));
  }
  return out;
};

/** 这一秒的动态光（交给画布的 FxLightPool）：蓄力时胸口一盏冷青色的灯越来越亮、一闪一闪；出手、打中各闪一下；波前带一盏灯跑过去照亮两边的墙 */
export const sonicBoomLights = (plan: SonicBoomFxPlan, sec: number, chest: V3 = plan.origin): FxLight[] => {
  const out: FxLight[] = [];
  const L = plan.light * plan.scale;
  const charge = smoothstep(plan.chargeStartSec + 0.1, plan.fireSec, sec);
  const after = sec >= plan.fireSec ? clamp01(1 - (sec - plan.fireSec) / 0.3) : 1;
  const k = sec < plan.chargeStartSec ? 0 : charge * after;
  if (k > 0.001) {
    const flicker = 0.85 + 0.15 * Math.sin(sec * 47) * Math.sin(sec * 29 + 1);
    out.push({ at: chest, color: '#58e6ff', intensity: (3 + 55 * k * k) * flicker * L, distance: 10 + 14 * k, decay: 1.3 });
  }
  const ft = sec - plan.fireSec;
  if (ft >= -START_EPS && ft < 0.35) out.push({ at: chest, color: '#b8f4ff', intensity: 160 * Math.exp(-Math.max(0, ft) / 0.06) * L, distance: 30, decay: 1.3 });
  const front = ft * plan.speed;
  if (front > 0 && front < plan.reach) out.push({ at: [plan.origin[0] + plan.dir[0] * front, plan.origin[1] + plan.dir[1] * front, plan.origin[2] + plan.dir[2] * front], color: '#8af0ff', intensity: 110 * L, distance: 16, decay: 1.2 });
  const ht = sec - plan.hitSec;
  if (ht >= -START_EPS && ht < 0.9) {
    const t = Math.max(0, ht);
    out.push({ at: [plan.target[0], plan.target[1], plan.target[2] + 0.4], color: '#c4f6ff', intensity: (220 * Math.exp(-t / 0.04) + 50 * Math.exp(-t / 0.35)) * L, distance: 32, decay: 1.25 });
  }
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
