// 旋风 `Whirls`：画 旋风项.ts 的每一团，放在场景坐标那层。一团风是几十到上百缕笔触，每一缕是一小股气流最近零点几秒走过的路，用流光带的 wind 质感画；淡白的那种稀、细、透，另夹一把灰跟着转。
// 人站着：气流贴着脚底卷起来，越往上圈越大。人跑起来：绕的轴从竖直倒向跑的方向，气流越老落得越后，就在身后拖成一大片，身前另有几道弧裹着。
// 每股气流按种子和出生的时刻算（出生时人跑多快定它怎么走），任意一帧单独算结果一样。挡在人前面的一截淡掉，别把她糊住。
import React from 'react';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp, clamp01, lerp, lerpV, mulberry32, smoothstep } from '@engine/core/数学.ts';
import { hexRgb, type Rgb } from '@库/特效/命中火花状态.ts';
import { vCross, vLen, vMad, vNorm, vScale, vSub } from '@库/特效/向量.ts';
import { groundY } from '../地点/教堂外/战场.ts';
import { Streaks, type Streak } from './火星条.tsx';
import { whirlPower, type Whirl } from './旋风项.ts';
import type { Ribbon } from './流光项.ts';
import { StreamRibbons } from './流光.tsx';
import { sceneLight } from './明暗.ts';
import { ash, hues } from './颜色.ts';

const strands = 92, hoops = 12;
/** 人浮得再高，风最多往脚底下垂这么长 */
const hang = 2.6;
const white: Rgb = [1, 1, 1];
const dimmed = ([r, g, b]: Rgb, k: number): Rgb => [r * k, g * k, b * k];
/** 一格一格往回看，位置突然跳开的（瞬移、换场）不连过去 */
const jump = 9;
const velocityOf = (at: Whirl['at'], t: number): V3 => { const h = 1 / 60, v = vScale(vSub(at(t), at(t - h)), 1 / h); return vLen(v) > 150 ? [0, 0, 0] : v; };

/** 一小股气流：born 出生、活 life 秒，a0 从哪个方向起、绕得多宽、从多高起、升多少、转多快、出生时人跑得多快。问 s 这一刻它在哪 */
type Draft = { born: number; life: number; a0: number; wide: number; low: number; climb: number; turn: number; run: number; ahead: V3 };
const draftAt = (w: Whirl, { born, life, a0, wide, low, climb, turn, run, ahead }: Draft, s: number): V3 => {
  const e1 = vNorm(vCross(ahead, [0, 0, 1]), [1, 0, 0]), e2 = vCross(e1, ahead), x = s - born, k = x / life, c = w.at(s - 0.34 * x), a = a0 + turn * x;
  const h = clamp01(low + climb * k), r = w.radius * wide * (0.6 + 0.8 * h ** 1.15) * (0.8 + 0.3 * k);
  const still: V3 = [r * Math.cos(a), r * Math.sin(a), 0.08 + h * w.height - clamp(c[2] - (w.ground ?? groundY), 0, hang) * (1 - h) ** 1.6], q = w.radius * wide * (0.62 + 0.75 * k);
  // 从她前头一格起，绕着跑的方向往后转
  const moving = vMad(vMad(vMad([0, 0, 1.12], ahead, 1), e1, q * Math.cos(a)), e2, q * 0.8 * Math.sin(a)), o = lerpV(still, moving, run);
  return [c[0] + o[0], c[1] + o[1], c[2] + o[2]];
};

/** 淡白的风里夹着的灰：细小的一粒粒，跟着气流转 */
export const whirlFlecks = (w: Whirl, sec: number, light = 1): Streak[] => {
  if (w.color || sec < w.from || sec > w.to + 1) return [];
  const power = whirlPower(w, sec);
  return Array.from({ length: 70 }, (_, i): Streak[] => {
    const fixed = mulberry32(w.seed * 4271 + i * 83), life = lerp(0.5, 1.1, fixed()), offset = fixed(), round = Math.floor((sec - w.from) / life + offset), born = w.from + (round - offset) * life, u = (sec - born) / life;
    if (born < w.from - 1e-6 || born > w.to) return [];
    const rand = mulberry32(w.seed * 4271 + i * 83 + round * 7877), v = velocityOf(w.at, born), draft: Draft = { born, life, a0: rand() * Math.PI * 2, wide: lerp(0.7, 1.7, rand()), low: 0.5 * rand() ** 2, climb: lerp(0.2, 0.7, rand()), turn: lerp(5, 10, rand()), run: smoothstep(7, 24, vLen(v)), ahead: vNorm(v, [0, 1, 0]) };
    return [{ a: draftAt(w, draft, Math.max(born, sec - 0.022)), b: draftAt(w, draft, sec), w: lerp(0.01, 0.022, rand()), heat: lerp(0.25, 0.6, rand()), alpha: 0.9 * power ** 0.4 * smoothstep(0, 0.15, u) * (1 - smoothstep(0.7, 1, u)), color: dimmed(ash, light) }];
  }).flat();
};

/** light 场景这一刻多亮（明暗.ts），只管淡白的风：它自己不发光。给了颜色的是法术，亮的 */
export const whirlRibbons = (w: Whirl, sec: number, light = 1): Ribbon[] => {
  if (sec < w.from || sec > w.to + 1) return [];
  const now = w.at(sec), power = whirlPower(w, sec), out: Ribbon[] = [], calm = !w.color, pale = { core: dimmed(white, light), body: dimmed(hues.breeze.body, light), edge: dimmed(hues.breeze.edge, light) }, base: Rgb = w.color ? hexRgb(w.color) : pale.body, veil = { at: [now[0], now[1], now[2] + 1.15] as V3, radius: 1.2, keep: 0.1, back: 0.5 };
  /** 同一个颜色自己乘自己：越往深走越饱和，不是只变暗 */
  const deep = (k: number, gain: number): Rgb => [gain * base[0] ** k, gain * base[1] ** k, gain * base[2] ** k];
  if (power <= 0.01) return [];
  const paint = (path: V3[], width: number, alpha: number, tone: number, seed: number): Ribbon => ({
    path, width, look: 'wind', alpha: alpha * power ** 0.7, seed, veil, glow: calm ? 0.3 : 0.7, flow: 2.4,
    core: lerpV(base, calm ? pale.core : white, 0.3 + 0.35 * tone), body: calm ? pale.body : deep(1.9 - 0.9 * tone, 0.72 + 0.28 * tone), edge: calm ? pale.edge : deep(2.6, 0.22 + 0.12 * tone),
  });
  for (let i = 0; i < strands + hoops; i++) {
    const hoop = i >= strands, fixed = mulberry32(w.seed * 6151 + i * 97), life = hoop ? lerp(0.2, 0.34, fixed()) : lerp(0.42, 0.85, fixed()), offset = fixed();
    // 这一股已经转世了几回：每回从头随机一遍
    const round = Math.floor((sec - w.from) / life + offset), born = w.from + (round - offset) * life, age = sec - born;
    if (born < w.from - 1e-6 || born > w.to) continue;
    const rand = mulberry32(w.seed * 6151 + i * 97 + round * 7877 + 5), v = velocityOf(w.at, born), speed = vLen(v), run = smoothstep(7, 24, speed), u = age / life;
    if (hoop && run < 0.3) continue;
    // 淡白的风弱的时候缕数也少，少掉的是渐渐没的，不是一下跳没
    const there = calm ? smoothstep(-0.12, 0.12, lerp(0.05, 1.1, power) - (i % strands) / strands) : 1;
    if (there <= 0) continue;
    const ahead = vNorm(v, [0, 1, 0]), e1 = vNorm(vCross(ahead, [0, 0, 1]), [1, 0, 0]), e2 = vCross(e1, ahead);
    const a0 = rand() * Math.PI * 2, wide = 0.72 + 0.62 * rand(), low = rand() ** 1.7 * smoothstep(0, 0.42, born - w.from), climb = lerp(0.25, 0.6, rand()), tone = rand(), fade = smoothstep(0, 0.18, u) * (1 - smoothstep(0.55, 1, u));
    if (hoop) {
      // 身前裹着的弧：一圈里的一段，从她前头往后退，越退越大，两头往后兜
      const span = lerp(1.2, 2.6, rand()), r = w.radius * lerp(0.75, 1.3, rand()) * (0.7 + 0.6 * u), front = 1.25 - 2.6 * u;
      const path = Array.from({ length: 13 }, (_, k): V3 => { const x = k / 6 - 1, a = a0 + age * 5 + (span * x) / 2; return vMad(vMad(vMad([now[0], now[1], now[2] + 1.1], e1, r * Math.cos(a)), e2, r * 0.85 * Math.sin(a)), ahead, front - 0.75 * x * x * span); });
      out.push(paint(path, w.radius * lerp(0.03, 0.09, rand()) * (calm ? 0.45 : 1), 0.85 * fade * run * there, tone, i + round * 31));
      continue;
    }
    const turn = lerp(11.5, 7, run) * lerp(0.8, 1.25, rand()) * (1.25 - 0.3 * wide), length = Math.min(age, lerp(0.13, 0.3, rand()) * (1 + 0.25 * run)), steps = 12;
    const draft: Draft = { born, life, a0, wide, low, climb, turn, run, ahead };
    let path = Array.from({ length: steps + 1 }, (_, k) => draftAt(w, draft, sec - length * (1 - k / steps)));
    const broken = path.findLastIndex((p, k) => k > 0 && vLen(vSub(p, path[k - 1]!)) > jump);
    if (broken > 0) path = path.slice(broken);
    if (path.length < 2) continue;
    // 粗的少、细的多；脚底下和跑起来的更粗
    const thick = w.radius * (0.035 + 0.2 * rand() ** 2.4) * (1 + 0.5 * run) * (1.5 - 0.7 * low * (1 - run)) * (calm ? 0.45 : 1);
    // 刚起来的一缕还短，跟着细，不然是一个个圆点
    const long = path.reduce((sum, p, k) => sum + (k ? vLen(vSub(p, path[k - 1]!)) : 0), 0), alpha = lerp(0.6, 1, rand()) * fade * smoothstep(0.3, 1.1, long) * there, width = Math.min(thick, 0.11 * long);
    out.push(paint(path, width, alpha, tone, i + round * 31));
    // 粗的笔触里头再划两三道细而亮的
    if (thick > 0.085 * w.radius * (1 + run)) for (let k = 0; k < 3; k++) { const off = (rand() - 0.5) * 1.1 * width, skip = Math.floor(rand() * 4); out.push({ ...paint(path.slice(skip, 13 - Math.floor(rand() * 3)).map((p): V3 => [p[0], p[1], p[2] + off]), width * lerp(0.1, 0.2, rand()), alpha, 1, i + round * 31 + k), core: lerpV(base, calm ? pale.core : white, 0.75), body: lerpV(base, calm ? pale.core : white, 0.35), glow: calm ? 0.3 : 1, lift: 0.1 }); }
  }
  return out;
};
export const Whirls: React.FC<{ items: readonly Whirl[]; sec: number }> = ({ items, sec }) => {
  const light = sceneLight();
  return (
    <>
      <StreamRibbons items={items.flatMap((w) => whirlRibbons(w, sec, light))} sec={sec} renderOrder={25} />
      <Streaks items={items.flatMap((w) => whirlFlecks(w, sec, light))} renderOrder={26} />
    </>
  );
};
