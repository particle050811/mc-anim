// 亮一下、压黑，镜头的慢推、逐拍轻顿和重击。都是「在一份布光或机位上改」的纯函数，镜头文件里按顺序套。切镜怎么过在 转场.ts。
// 镜头每拍只顿一点点：一下顿掉 3% 整个画面看着是卡的，2.4% 用户还嫌大，完全不顿又没了踩拍的劲（12-22）。慢推的镜头（S25）一点都不能顿。
// 不用整屏纯白、不用黑白两色的冲击帧：用户 12-22「黑白冲击用多了对眼睛不太好」。重击靠镜头一震、速度线和那东西自己的光。
import type { Cam } from '@engine/core/机位.ts';
import { clamp01, lerp } from '@engine/core/数学.ts';
import { hash2 } from '@engine/core/噪声.ts';
import { mixLook, type Look } from './布光.ts';
import { beatPulse, beatsAt, hitPulse, realSec } from './节拍.ts';

/**
 * 亮一下再落回：爆炸、裂口喷光、果子发光这类真有光源的切口用。at 是光在画面上哪儿（左上角原点），reach 照多远（画面高的几倍），颜色用那东西自己的；
 * 不给 at 是整屏蒙一层，只有「被雪埋住、满眼是白」用。sec 是镜内秒，hold 秒最亮，之后约 fade 秒落回
 */
export const glowIn = (look: Look, sec: number, { hold = 0, fade = 0.2, color, peak = 0.6, at, reach = 0.8 }: { hold?: number; fade?: number; color: string; peak?: number; at?: readonly [number, number]; reach?: number }): Look => {
  if (sec < 0 || sec > hold + fade * 2.2) return look;
  const amount = peak * (sec < hold ? 1 : (1 - clamp01((sec - hold) / (fade * 2.2))) ** 2.6);
  return mixLook(look, {
    flash: { amount, color, ...(at ? { at, reach } : {}) },
    grade: { exposure: look.grade.exposure * (1 + (at ? 0.35 : 1.6) * amount) },
    bloom: { strength: look.bloom.strength + 0.5 * amount },
  });
};

/** 最后 fade 秒压到黑，再全黑 hold 秒 */
export const blackOut = (look: Look, left: number, { hold = 0.16, fade = 0.5 }: { hold?: number; fade?: number } = {}): Look => {
  const k = clamp01(1 - (left - hold) / fade);
  return k <= 0 ? look : mixLook(look, { grade: { black: Math.max(look.grade.black, k ** 1.6) } });
};

/** 从黑里出来 */
export const fromBlack = (look: Look, sec: number, dur = 0.4): Look => (sec >= dur ? look : mixLook(look, { grade: { black: (1 - sec / dur) ** 1.5 } }));

/** 速度线：打中那一刻最浓、伸得最靠里，随后一边淡一边往外退。花样从头到尾是一套，中途换一套整屏跳一下 */
export const speedLines = (film: number, hits: readonly number[], { amount = 0.6, rest = 0.18, inner, ...line }: { amount?: number; rest?: number; center: readonly [number, number]; color: string; inner: number; seed: number }): NonNullable<Look['rays']> => {
  const burst = Math.max(...hits.map((hit) => hitPulse(film, hit, 0.55, 0.12)));
  return { ...line, amount: lerp(rest, amount, burst), inner: inner + 0.16 * (1 - burst) };
};

/** 灯光、眼里的光跟着拍子一明一暗：重拍 1，轻拍 weak。rise 是拍前几拍开始涨 */
export const accent = (film: number, weak = 0.55, rise?: number) => beatPulse(film, 5, 0, rise) * ((1 + weak) / 2 + ((1 - weak) / 2) * Math.cos(Math.PI * beatsAt(film)));

export type CamMotion = {
  /** 每拍往里顿多少（焦距倍数，0.01 = 1%），拍前三帧推到底，随后松回来。对峙和决战用默认的，漫行、近景给 0.006 */
  punch?: number;
  /** 第 2、4 拍顿几成 */
  weak?: number;
  /** 整个镜头慢慢推多少（焦距倍数，正 = 推近） */
  push?: number;
  /** 真有重东西砸下来的时刻：镜头被推开一下、再弹回来。幅度（米）、约几秒收住 */
  hits?: readonly number[];
  shake?: number;
  shakeSec?: number;
  /** 重顿：顿和震都在拍点那一帧到位，镜头一秒抖十几下再收住。全片只有 S17 泰坦一步一浪用 */
  judder?: boolean;
};

/** 镜头动势：慢推、逐拍轻顿、重击。k 是镜内进度，film 是演戏的钟 */
export const liveCam = (cam: Cam, k: number, film: number, { punch = 0.01, weak = 0.9, push = 0.04, hits = [], shake = 0, shakeSec = 0.3, judder = false }: CamMotion = {}): Cam => {
  let ox = 0, oz = 0, roll = 0;
  if (shake > 0) {
    for (const [i, hit] of hits.entries()) {
      const t = (judder ? realSec(film) : film) - hit;
      if (t < 0) continue;
      if (judder) {
        const a = shake * Math.exp(-t / 0.16), from = (k: number) => hash2(i, k) * 6.28;
        ox += a * Math.sin(t * 71 + from(1));
        oz += a * Math.cos(t * 83 + from(2));
        roll += (a / shake) * 1.1 * Math.sin(t * 57 + from(3));
        continue;
      }
      // 从零起一下推开，来回一次半就收住
      const a = shake * Math.exp((-2.2 * t) / shakeSec), side = hash2(i, 1) > 0.5 ? 1 : -1;
      ox += a * side * 0.7 * Math.sin(t * 19);
      oz -= a * Math.sin(t * 23);
      roll += (a / shake) * side * 0.5 * Math.sin(t * 17);
    }
  }
  const dx = cam.tgt[0] - cam.pos[0], dy = cam.tgt[1] - cam.pos[1];
  const flat = Math.hypot(dx, dy) || 1;
  // 画面右方在水平面上的方向
  const right = [dy / flat, -dx / flat];
  const move = (p: Cam['pos']): Cam['pos'] => [p[0] + right[0]! * ox, p[1] + right[1]! * ox, p[2] + oz];
  return { pos: move(cam.pos), tgt: move(cam.tgt), lens: cam.lens * (1 + push * k) * (1 + punch * accent(film, weak, judder ? 0 : 0.08)), roll: (cam.roll ?? 0) + roll };
};
