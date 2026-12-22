// 卡点：切镜的白闪、压黑、冲击帧，镜头跟着重音顿一下。都是「在一份布光或机位上改」的纯函数，镜头文件里按顺序套。
// 参考片 BV1TkhX6VEvz 的切法：整屏纯白保持 5 帧（0.17 秒），再过曝着落回低调；漫行段最后一镜压到全黑，下一镜从白里出来。
import type { Cam } from '@engine/core/机位.ts';
import { clamp01, lerp } from '@engine/core/数学.ts';
import { hash2 } from '@engine/core/噪声.ts';
import { mixLook, type Look } from './布光.ts';
import { beatPhase, beatsAt, hitPulse } from './节拍.ts';

/** 白闪切入：sec 是镜内秒，减去冲击帧占掉的那点就在冲击帧之后才闪。hold 秒纯白，之后约 fade 秒落回 */
export const flashIn = (look: Look, sec: number, { hold = 0.16, fade = 0.34, color = '#ffffff', peak = 1 }: { hold?: number; fade?: number; color?: string; peak?: number } = {}): Look => {
  // 还没轮到闪（前面垫着冲击帧）、已经落完，都不动
  if (sec < 0 || sec > hold + fade * 2.2) return look;
  const u = clamp01((sec - hold) / (fade * 2.2));
  const amount = peak * (sec < hold ? 1 : (1 - u) ** 2.6);
  return mixLook(look, {
    flash: { amount, color },
    grade: { exposure: look.grade.exposure * (1 + 1.6 * amount), saturation: lerp(look.grade.saturation, 0.8, amount) },
    bloom: { strength: look.bloom.strength + 0.8 * amount },
  });
};

/** 最后 fade 秒压到黑，再全黑 hold 秒 */
export const blackOut = (look: Look, left: number, { hold = 0.16, fade = 0.5 }: { hold?: number; fade?: number } = {}): Look => {
  const k = clamp01(1 - (left - hold) / fade);
  return k <= 0 ? look : mixLook(look, { grade: { black: Math.max(look.grade.black, k ** 1.6) } });
};

/** 从黑里出来 */
export const fromBlack = (look: Look, sec: number, dur = 0.4): Look => (sec >= dur ? look : mixLook(look, { grade: { black: (1 - sec / dur) ** 1.5 } }));

export type ImpactStep = { frames: number; light: string; dark: string; threshold: number };
/** 冲击帧：切入后头几帧整屏压成两色，一步一步换（黑白反相、黑红）。frames 按 60 帧数；threshold 负数是反相 */
export const impactIn = (look: Look, sec: number, steps: readonly ImpactStep[]): Look => {
  if (sec < 0) return look;
  let at = 0;
  for (const step of steps) {
    const end = at + step.frames / 60;
    if (sec < end - 1e-6)
      return mixLook(look, {
        impact: { on: 1, light: step.light, dark: step.dark, threshold: step.threshold },
        // 雪粒压成两色会碎成一片麻点，这几帧把风雪抽薄，只留剪影和几道大雪片
        ...(look.storm ? { storm: { density: look.storm.density * 0.16, veil: 0.25 } } : {}),
      });
    at = end;
  }
  return look;
};
export const inkImpact: readonly ImpactStep[] = [
  { frames: 3, light: '#ffffff', dark: '#000000', threshold: 0.42 },
  { frames: 3, light: '#ffffff', dark: '#000000', threshold: -0.36 },
];
export const redImpact: readonly ImpactStep[] = [
  { frames: 4, light: '#ff1a2e', dark: '#050001', threshold: 0.32 },
  { frames: 3, light: '#ffffff', dark: '#d4001c', threshold: -0.4 },
];

/** 逐拍的顿：重拍 1，轻拍 weak；拍上最大，约三分之一拍收掉 */
export const accent = (film: number, weak = 0.55) => {
  const i = Math.floor(beatsAt(film));
  const strong = (((i % 2) + 2) % 2) === 0 ? 1 : weak;
  return strong * Math.exp(-6.5 * beatPhase(film));
};

/** 两拍一切的镜头，第 1、3 拍有切镜撑着，第 2、4 拍只能靠镜头自己顿：给得比切点还重 */
export const betweenCuts = 1.5;
export type CamMotion = {
  /** 每拍往里顿多少（焦距倍数，0.03 = 3%） */
  punch?: number;
  /** 第 2、4 拍顿几成，默认 0.55。那两拍有动作要踩就给到 0.9 以上 */
  weak?: number;
  /** 整个镜头慢慢推多少（焦距倍数，正 = 推近） */
  push?: number;
  /** 震：hits 里每个时刻震一下，幅度（米）、衰减（秒） */
  hits?: readonly number[];
  shake?: number;
  shakeSec?: number;
};

/** 镜头动势：慢推、逐拍顿、重击震。k 是镜内进度，film 是全片秒 */
export const liveCam = (cam: Cam, k: number, film: number, { punch = 0.02, weak = 0.55, push = 0.04, hits = [], shake = 0, shakeSec = 0.16 }: CamMotion = {}): Cam => {
  let ox = 0, oz = 0, roll = 0;
  if (shake > 0) {
    for (const [i, hit] of hits.entries()) {
      const a = shake * hitPulse(film, hit, shakeSec);
      if (a < 1e-4) continue;
      const t = film - hit;
      ox += a * Math.sin(t * 71 + hash2(i, 1) * 6.28);
      oz += a * Math.cos(t * 83 + hash2(i, 2) * 6.28);
      roll += (a / Math.max(shake, 1e-3)) * 1.1 * Math.sin(t * 57 + hash2(i, 3) * 6.28);
    }
  }
  const dx = cam.tgt[0] - cam.pos[0], dy = cam.tgt[1] - cam.pos[1];
  const flat = Math.hypot(dx, dy) || 1;
  // 画面右方在水平面上的方向
  const right = [dy / flat, -dx / flat];
  const move = (p: Cam['pos']): Cam['pos'] => [p[0] + right[0]! * ox, p[1] + right[1]! * ox, p[2] + oz];
  return { pos: move(cam.pos), tgt: move(cam.tgt), lens: cam.lens * (1 + push * k) * (1 + punch * accent(film, weak)), roll: (cam.roll ?? 0) + roll };
};
