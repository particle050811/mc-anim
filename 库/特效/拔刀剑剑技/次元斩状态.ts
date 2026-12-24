// 次元斩 / 收刀斩（纯模块）：和监守者交手的高潮——目标那一团球形空间里几十道斩线交错，收刀「咔」那一刻全部一起斩开。两个方案给主 Agent 挑：
// 甲「拔刀剑·次元斩」：照拔刀剑：重锋 JudgementCutRenderer（字节码）——球（slashdim.obj base，半径 1 格 × 这里的 radius）用补色减在画面上（REVERSE_SUBTRACT，
//   HSB(刀色色相 + 0.5, 饱和度, 亮度 0.2)，5 层各 × 0.95、透明度 102/255），3 圈脉冲波（周期 15 刻、半径 1 → 1.45、透明度 136/255 × (1 − w/15)），
//   5 道风月牙（wind 组：内外半径 0.8～1.3、跨 20°～160°，XP(72°×l)·YP(30°)，缩放 0.4 + 进度，周期 28 刻、各错 7 刻，ZP(18°×刻) 自转），
//   斩线在「咔」之前一道道划出来、悬在球里；「咔」：全部白一下、每道裂成两道往两边分开淡掉，球塌掉，「绝」照模组补 4 道斩击环（JC_SLASH_JUST：yaw seed+120°×刻，roll 30）。
// 乙「夜幕·次元斩·绝」：照夜幕 3.4.0 维吉尔 JCE（DMC_V_JC_Client、JudgementCutParticle、SpaceBroken）——斩线 2 道/刻、每道活 9 刻（一闪一灭，不攒着），
//   「咔」那一下黑白反色两帧（原片 11:26.1 最重那一下），随后球那块画面裂成碎片（屏幕空间，碎片各自偏一点、缝里透亮），停一下碎片散开，后炸（火星、闪光、碎方块）。
//   夜幕原版从 1.8 秒闪屏到 4.5 秒收尾，这里压到「咔」后 0.4 秒（用户 12-02：要快）。
// 输出：球、风月牙、斩线光片、闪光片、火星、灯、冲击扭曲、碎方块事件；乙另有屏幕碎裂、反色的状态（画面后期.tsx 画）。坐标：场景坐标（格）；时间：秒。
import type { V3 } from '../../../engine/core/坐标.ts';
import { clamp01, easeOutCubic, lerp } from '../../../engine/core/数学.ts';
import type { SphereBreak } from '../方块崩碎计划.ts';
import type { FxLight } from '../动态光.tsx';
import type { Shock } from '../冲击扭曲状态.ts';
import type { GlowItem } from '../命中火花状态.ts';
import { SA_COLORS, basisOf, glowLine, rgbHex, rngFor, sparkGlows, unitOnSphere, vAdd, vAddScaled, vCross, vDot, vLen, vNorm, vRotate, vScale, vSub, type SparkBirth } from './共用.ts';
import { slashArcFrame, slashArcLines, type CrescentFrame, type SlashArc } from './斩击弧状态.ts';
import type { Flare } from './闪光状态.ts';

export type JudgementCut = {
  /** 收刀「咔」= 全部斩开的时刻 */
  sec: number;
  /** 球心（目标胸口） */
  center: V3;
  /** 球半径（格），默认 3.2（监守者 2.9 格高，整个罩住） */
  radius?: number;
  /** 「咔」之前斩线攒多久，默认 0.8 秒 */
  buildSec?: number;
  /** 斩线几道，默认 甲 44、乙 54（夜幕 27 刻 × 2 道） */
  lines?: number;
  variant: 'A' | 'B';
  /** 仅限甲版可选高对比度模式（用户 12-04 拍板甲版在古城暗青底子下防融黑）：保留 5 层原样暗蓝减色内球，叠加亮银蓝菲涅尔外轮廓壳、3 圈细边脉冲波与微亮反衬动态光；不传保持旧版/核对段原样 */
  rimContrast?: boolean;
  /** 乙：碎片停几秒才散开（散开那一刻后炸），默认 0.4 */
  releaseSec?: number;
  /** 压住：甲不画球、月牙、斩击环，乙不反色，都不起大闪光，灯和扭曲收小；斩线由作品自己画（lines 给 0）时用。默认照旧 */
  calm?: boolean;
  /** 乙：画面照这几道直线裂，整个画面都碎；不给就照旧，球那一圈裂成泰森多边形 */
  cuts?: ShatterCuts;
  seed?: number;
};
/** lines 每道写线上的两点（场景坐标），最多 16 道，投到画面上当成一整条直线；spare 是不许碎的那个人，脚底到头顶、身子多粗（格） */
export type ShatterCuts = { lines: readonly (readonly [V3, V3])[]; spare?: { feet: V3; head: V3; radius: number } };

const R = (jc: JudgementCut) => jc.radius ?? 3.2;
const build = (jc: JudgementCut) => jc.buildSec ?? 0.8;
const lineCount = (jc: JudgementCut) => jc.lines ?? (jc.variant === 'A' ? 44 : 54);
const D2R = Math.PI / 180;
/** 乙：碎片停多久散开（散开那一刻后炸） */
const JC_B_RELEASE = 0.4;
/** 乙：反色几秒（两帧） */
const JC_B_INVERT = 2 / 60;
const releaseOf = (jc: JudgementCut) => jc.releaseSec ?? JC_B_RELEASE;
/** 炸开（碎方块、大闪光）的时刻：甲 = 咔，乙 = 碎片散开 */
export const jcBlastSec = (jc: JudgementCut) => jc.sec + (jc.variant === 'B' ? releaseOf(jc) : 0);

type CutLine = { a: V3; b: V3; appear: number; seed: number };
const lineCache = new WeakMap<JudgementCut, CutLine[]>();
/** 斩线：球里的弦，方向随机，离球心不超过 0.55 R（交错在中间），乙的线更长（伸出球外） */
const jcLines = (jc: JudgementCut): CutLine[] => {
  const hit = lineCache.get(jc);
  if (hit) return hit;
  const n = lineCount(jc), r = R(jc), b = build(jc);
  const lines = Array.from({ length: n }, (_, i): CutLine => {
    const rr = rngFor(jc.seed ?? 41, i);
    const d = unitOnSphere(rr);
    const [u, v] = basisOf(d);
    const off = r * 0.55 * Math.sqrt(rr());
    const ang = rr() * Math.PI * 2;
    const o = vAdd(jc.center, vAdd(vScale(u, off * Math.cos(ang)), vScale(v, off * Math.sin(ang))));
    const halfLen = Math.sqrt(Math.max(0, r * r - off * off)) * (jc.variant === 'A' ? 0.95 + 0.15 * rr() : 1.25 + 0.35 * rr());
    // 甲：先慢后密（越攒越快）；乙：匀速 2 道/刻
    const k = jc.variant === 'A' ? Math.sqrt((i + rr() * 0.8) / n) : (i + rr() * 0.5) / n;
    return { a: vAddScaled(o, d, -halfLen), b: vAddScaled(o, d, halfLen), appear: jc.sec - b + b * Math.min(0.985, k), seed: (jc.seed ?? 41) * 131 + i };
  });
  lineCache.set(jc, lines);
  return lines;
};

// ======================= 甲：球、脉冲波、风月牙 =======================
export type JcSphereKind = 'subtract' | 'rim' | 'pulse';
/** 球这一刻：几层（默认 subtract 乘补色减在画面上；开启 rimContrast 后新增 rim 亮银蓝外轮廓壳与 pulse 亮银蓝细边脉冲波） */
export type JcSphereLayer = { center: V3; radius: number; alpha: number; kind?: JcSphereKind; phase?: number };
export const jcSphereLayers = (jc: JudgementCut, sec: number): JcSphereLayer[] => {
  if (jc.variant !== 'A' || jc.calm) return [];
  const t0 = jc.sec - build(jc);
  if (sec < t0 || sec >= jc.sec + 0.12) return [];
  const r = R(jc);
  const grow = easeOutCubic(clamp01((sec - t0) / 0.15));
  // 咔以后 0.12 秒塌成一点
  const collapse = sec < jc.sec ? 1 : 1 - easeOutCubic(clamp01((sec - jc.sec) / 0.12));
  const base = (102 / 255) * grow * collapse;
  const out: JcSphereLayer[] = [];
  let scale = 1;
  for (let l = 0; l < 5; l++) {
    scale *= 0.95;
    out.push({ center: jc.center, radius: r * scale * (0.6 + 0.4 * grow) * (0.35 + 0.65 * collapse), alpha: base });
  }
  // 脉冲波：周期 15 刻，三圈各错 5 刻
  const ticks = (sec - t0) * 20;
  if (jc.rimContrast) {
    // 外廓加色亮银蓝菲涅尔高对比壳：边缘锐利发亮、球心仍保持深邃暗蓝减色不糊白；咔瞬间额外闪白再塌缩
    const chargeK = clamp01((sec - t0) / Math.max(1e-3, build(jc)));
    const clickFlash = sec >= jc.sec ? Math.exp(-(sec - jc.sec) / 0.045) : 0;
    const outerR = r * 1.006 * (0.6 + 0.4 * grow) * (0.35 + 0.65 * collapse);
    out.push({
      center: jc.center,
      radius: outerR,
      alpha: (0.58 + 0.24 * chargeK + 0.34 * clickFlash) * grow * collapse,
      kind: 'rim',
      phase: sec - t0,
    });
    for (let l = 0; l < 3; l++) {
      const w = (ticks + 5 * l) % 15;
      // 脉冲波紧贴主球外扩（1 → 1.15R），丝毫不沾远处挥刀手，衬托亮银蓝菲涅尔主轮廓壳
      out.push({
        center: jc.center,
        radius: r * (1 + 0.011 * w) * collapse,
        alpha: 0.36 * (1 - w / 15) * grow * collapse,
        kind: 'pulse',
        phase: sec - t0 + l * 1.7,
      });
    }
    return out;
  }
  for (let l = 0; l < 3; l++) {
    const w = (ticks + 5 * l) % 15;
    out.push({ center: jc.center, radius: r * (1 + 0.03 * w) * collapse, alpha: (136 / 255) * (1 - w / 15) * grow * collapse });
  }
  return out;
};

/** 风月牙：5 道，各在自己的平面里自转、变大，周期后半段才看得见（照模组 alpha 的写法：刚过半和快到头最亮） */
const jcWindCrescents = (jc: JudgementCut, sec: number): CrescentFrame[] => {
  if (jc.variant !== 'A') return [];
  const t0 = jc.sec - build(jc);
  if (sec < t0 || sec >= jc.sec + 0.1) return [];
  const r = R(jc);
  const seed = (jc.seed ?? 41) % 360;
  const ticks = (sec - t0) * 20 + seed;
  const grow = easeOutCubic(clamp01((sec - t0) / 0.15));
  const collapse = sec < jc.sec ? 1 : 1 - clamp01((sec - jc.sec) / 0.1);
  const out: CrescentFrame[] = [];
  for (let l = 0; l < 5; l++) {
    const offsetTicks = ticks + 7 * l;
    const p = (offsetTicks % 28) / 28;
    if (p < 0.5) continue;
    const s = Math.abs(Math.sin(2 * Math.PI * p));
    const alpha = (1 - s) * 0.9 * grow * collapse;
    if (alpha < 0.02) continue;
    // 平面：绕 X 转 72°×l，再绕 Y 转 30°（模组的姿态，这里在场景里取 Z 朝上那套）
    let e1: V3 = [1, 0, 0], e2: V3 = [0, 0, 1];
    const ax: V3 = [1, 0, 0], ay: V3 = [0, 1, 0];
    e1 = vRotate(vRotate(e1, ax, 72 * l * D2R), ay, 30 * D2R);
    e2 = vRotate(vRotate(e2, ax, 72 * l * D2R), ay, 30 * D2R);
    const spin = 18 * offsetTicks * D2R;
    const n = vNorm(vCross(e1, e2));
    const s1 = vRotate(e1, n, spin), s2 = vRotate(e2, n, spin);
    const scale = (0.4 + p) * r;
    out.push({ center: jc.center, e1: s1, e2: s2, rOut: 1.3 * scale, band: 0.385, a0: 20 * D2R, a1: 160 * D2R, alpha, scroll: -0.35 - 0.15 * p, color: SA_COLORS.body, rim: 1.2, taper: 1 });
  }
  return out;
};

/** 甲「咔」：照模组的「绝」再补 4 道斩击环（每 1/20 秒一道，平面绕竖轴转 120°） */
const justArcCache = new WeakMap<JudgementCut, SlashArc[]>();
const jcJustArcs = (jc: JudgementCut): SlashArc[] => {
  const hit = justArcCache.get(jc);
  if (hit) return hit;
  const seed = (jc.seed ?? 41) % 360;
  const arcs = Array.from({ length: 4 }, (_, i): SlashArc => {
    const yaw = (seed + 120 * i) * D2R;
    const f: V3 = [Math.cos(yaw), Math.sin(yaw), 0];
    // roll 30：平面绕前进方向倾 30°（每道再多转一点，四道不叠在一个面上）
    const normal = vRotate([0, 0, 1], f, 30 * D2R + i * 0.7);
    const from = vNorm(vCross(normal, f));
    return { sec: jc.sec + i / 20, center: jc.center, normal, from, sweepDeg: 200, radius: R(jc) * 0.95, sweepSec: 3 / 60, lifeSec: 0.32, intensity: 1 - 0.12 * i, sparks: 18, seed: (jc.seed ?? 41) + 200 + i };
  });
  justArcCache.set(jc, arcs);
  return arcs;
};

export const jcCrescents = (jc: JudgementCut, sec: number): CrescentFrame[] => jc.calm ? [] : [
  ...jcWindCrescents(jc, sec),
  ...(jc.variant === 'A' ? jcJustArcs(jc).flatMap((a) => slashArcFrame(a, sec) ?? []) : []),
];

// ======================= 斩线 =======================
/** 斩线这一刻的光片。甲：划出来那一下白热，之后细线悬着；咔：全部白一下、裂成两道往两边分开淡掉。乙：一闪一灭（活 9 刻）；碎片散开那一刻全部再亮一下 */
export const jcLineGlows = (jc: JudgementCut, sec: number): GlowItem[] => {
  const out: GlowItem[] = [];
  const r = R(jc);
  for (const l of jcLines(jc)) {
    const t = sec - l.appear;
    if (t < 0) continue;
    const dir = vNorm(vSub(l.b, l.a));
    // 划出来：0.04 秒从一头拉到另一头
    const drawn = clamp01(t / 0.04);
    const head = vAdd(l.a, vScale(vSub(l.b, l.a), drawn));
    const hot = Math.exp(-t / 0.05);
    if (jc.variant === 'A') {
      if (sec < jc.sec) {
        out.push(...glowLine(l.a, head, 0.012 + 0.03 * hot, SA_COLORS.rim, 0.6 + 0.4 * hot, 4, 0.25 + 0.2 * hot));
      } else {
        const tc = sec - jc.sec;
        if (tc >= 0.32) continue;
        // 裂开：两道沿和线垂直（朝球心外）的方向分开
        const mid = vScale(vAdd(l.a, l.b), 0.5);
        let away = vSub(mid, jc.center);
        away = vSub(away, vScale(dir, vDot(away, dir)));
        const awayDir = vLen(away) > 1e-4 ? vNorm(away) : basisOf(dir)[0];
        const gap = 0.3 * easeOutCubic(clamp01(tc / 0.25)) * (r / 3.2);
        const flash = Math.exp(-tc / 0.05);
        const a = (1 - (tc / 0.32) ** 2) * (0.7 + 0.3 * flash);
        // 亮一下也只加粗一点：44 道一起加粗会糊成一整团白，看不出是一道道斩开的
        const w = 0.014 + 0.022 * flash;
        for (const sgn of [1, -1]) {
          const o = vScale(awayDir, gap * sgn);
          out.push(...glowLine(vAdd(l.a, o), vAdd(l.b, o), w, sgn > 0 ? SA_COLORS.core : SA_COLORS.rim, a, 4, 0.1 + 0.06 * flash));
        }
      }
    } else {
      const life = 9 / 20;
      if (t < life) {
        const a = (1 - t / life) ** 1.5;
        out.push(...glowLine(l.a, head, 0.014 + 0.035 * hot, SA_COLORS.rim, a, 4, 0.3));
      }
      // 闪过的线留一道淡痕到「咔」（反色那两帧一起翻黑），咔后 0.08 秒交给碎片：咔之前看得出那团空间已经斩满了
      const tc = sec - jc.sec;
      if (t >= life * 0.6 && tc < 0.08) {
        const fade = tc < 0 ? clamp01((t - life * 0.6) / (life * 0.4)) : 1 - tc / 0.08;
        out.push(...glowLine(l.a, l.b, 0.007, SA_COLORS.rim, 0.22 * fade, 3, 0.1));
      }
      // 碎片散开（后炸）那一刻全部再亮一下
      const tb = sec - jcBlastSec(jc);
      if (tb >= 0 && tb < 0.25) {
        const flash = Math.exp(-tb / 0.06);
        out.push(...glowLine(l.a, l.b, 0.01 + 0.02 * flash, SA_COLORS.core, (1 - tb / 0.25) * 0.9, 4, 0.12));
      }
    }
  }
  if (jc.variant === 'A' && !jc.calm) for (const a of jcJustArcs(jc)) out.push(...slashArcLines(a, sec));
  return out;
};

// ======================= 炸开：火星、闪光、灯、扭曲、碎方块 =======================
const sparkCache = new WeakMap<JudgementCut, SparkBirth[]>();
export const jcSparks = (jc: JudgementCut, sec: number): GlowItem[] => {
  let births = sparkCache.get(jc);
  if (!births) {
    births = [];
    const t = jcBlastSec(jc);
    jcLines(jc).forEach((l, i) => {
      const rr = rngFor(l.seed, 3);
      for (let j = 0; j < 4; j++) {
        const p = vAdd(l.a, vScale(vSub(l.b, l.a), rr()));
        const out = vNorm(vSub(p, jc.center));
        births!.push({ sec: t + 0.02 * rr(), p, v: vAdd(vScale(out, 8 + 16 * rr()), vScale(unitOnSphere(rr), 5)) });
      }
      // 划出来那一下：线头甩出一两颗
      if (i % 2 === 0) births!.push({ sec: l.appear + 0.02, p: l.b, v: vScale(vNorm(vSub(l.b, l.a)), 6 + 6 * rr()) });
    });
    sparkCache.set(jc, births);
  }
  return sparkGlows(births, sec, { life: 0.55, drag: 4.5, gravity: 10, width: 0.024, seed: (jc.seed ?? 41) + 5 });
};

export const jcFlares = (jc: JudgementCut, sec: number): Flare[] => {
  const out: Flare[] = [];
  const r = R(jc);
  const tb = sec - jcBlastSec(jc);
  if (tb >= 0 && tb < 0.4 && !jc.calm) {
    const u = tb / 0.4;
    // 球心的闪光压小压淡：主角是几十道线一起亮、一起斩开，闪光大了糊成一整团白，线反而看不见
    if (tb < 0.2) out.push({ tex: 'Star', at: jc.center, size: r * (1 - 0.3 * (tb / 0.2)), rot: 0.2, color: SA_COLORS.core, alpha: 0.7 * (1 - tb / 0.2) ** 1.2, bias: r });
    if (tb < 0.16) out.push({ tex: 'Burst01', at: jc.center, size: r * (0.5 + 0.4 * (tb / 0.16)), rot: 1.1, color: SA_COLORS.rim, alpha: 0.35 * (1 - tb / 0.16) ** 1.5, bias: r });
    out.push({ tex: 'Halo', at: jc.center, size: r * (0.6 + 1.8 * easeOutCubic(u)), color: SA_COLORS.body, alpha: (1 - u) ** 2, bias: r });
  }
  // 压住的甲：中间只闪一颗小星
  if (jc.calm && jc.variant === 'A' && tb >= 0 && tb < 0.12) out.push({ tex: 'Star', at: jc.center, size: 0.5 * r, rot: 0.2, color: SA_COLORS.core, alpha: 0.8 * (1 - tb / 0.12), bias: r });
  // 斩线划出来：线头一个小四芒星
  for (const l of jcLines(jc)) {
    const t = sec - l.appear;
    if (t >= 0 && t < 0.06) out.push({ tex: 'Star', at: l.b, size: 0.35, rot: l.seed, color: SA_COLORS.rim, alpha: 1 - t / 0.06, bias: 0.4 });
  }
  return out;
};

export const jcLights = (jc: JudgementCut, sec: number): FxLight[] => {
  const t0 = jc.sec - build(jc);
  if (sec < t0) return [];
  const out: FxLight[] = [];
  const r = R(jc);
  const tb = sec - jcBlastSec(jc);
  if (tb >= 0 && tb < 1) out.push({ at: jc.center, color: rgbHex(SA_COLORS.rim), intensity: (jc.calm ? 12 : 40) * Math.exp(-tb / 0.12) + 3 * (1 - tb), distance: r * 6 });
  else if (sec < jcBlastSec(jc)) {
    // 攒线的时候：球里一闪一闪（最近一道线的亮）
    let flick = 0;
    for (const l of jcLines(jc)) {
      const t = sec - l.appear;
      if (t >= 0 && t < 0.15) flick = Math.max(flick, Math.exp(-t / 0.05));
    }
    if (jc.variant === 'A' && jc.rimContrast) {
      // 古城暗青背景反衬光：蓄势期照亮球周与后方深板岩墙面，让 5 层减色暗蓝球形成高反差立体轮廓
      out.push({ at: jc.center, color: '#9bd8ff', intensity: 8 + 12 * flick, distance: r * 5.2 });
    } else {
      out.push({ at: jc.center, color: rgbHex(SA_COLORS.body), intensity: 3 + 7 * flick, distance: r * 4 });
    }
  }
  return out;
};

export const jcShocks = (jc: JudgementCut): Shock[] => [
  { at: jc.center, sec: jcBlastSec(jc), radius: R(jc) * 2.4, strength: jc.calm ? 0.7 : 1.6, ringSec: 0.35 },
  { at: jc.center, sec: jc.sec, radius: R(jc) * 0.9, strength: jc.calm ? 0.4 : 0.8 },
];

/** 碎方块：球底下一个坑（给方块崩碎计划，脚底下的地面和身边的墙）；高潮那一下碎块要满（原片 11:26 炸完满屏碎块），坑比球略大、整块多放一些 */
export const jcBreaks = (jc: JudgementCut, groundZ: number): SphereBreak => ({
  kind: 'sphere',
  sec: jcBlastSec(jc) + 0.02,
  center: [jc.center[0], jc.center[1], Math.min(jc.center[2], groundZ + R(jc) * 0.35)],
  radius: R(jc) * 1.05,
  seed: (jc.seed ?? 41) + 900,
  maxDebris: 140,
  chips: 260,
  push: 14,
  lift: 12,
  // 不冒原版爆炸烟：一团灰白烟会把斩开的线、月牙全盖住（同 古城借刀 黄叛落地那一镜的修法）
  smoke: 0,
});

// ======================= 乙：屏幕碎裂、反色 =======================
/** 屏幕碎裂这一刻：球心、半径（场景）、裂开程度（0 刚裂、1 散完）、反色（0～1） */
export type JcShatter = { center: V3; radius: number; crack: number; open: number; invert: number; seed: number; cuts?: ShatterCuts };
export const jcShatterAt = (jc: JudgementCut, sec: number): JcShatter | null => {
  if (jc.variant !== 'B') return null;
  const t = sec - jc.sec, release = releaseOf(jc);
  if (t < 0 || t >= release + 0.3) return null;
  const invert = t < JC_B_INVERT && !jc.calm ? 1 : 0;
  // 裂：咔以后裂纹 0.08 秒爬满；散：碎片停到 RELEASE，之后 0.3 秒往外散开、淡掉
  const crack = clamp01((t - JC_B_INVERT * 0.5) / 0.08);
  const open = t < release ? 0.08 * clamp01(t / release) : lerp(0.08, 1, easeOutCubic((t - release) / 0.3));
  return { center: jc.center, radius: R(jc) * 1.15, crack, open, invert, seed: (jc.seed ?? 41) % 997, ...(jc.cuts ? { cuts: jc.cuts } : {}) };
};
