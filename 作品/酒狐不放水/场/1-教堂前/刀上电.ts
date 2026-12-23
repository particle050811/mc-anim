// 双刀上缠的电（纯函数）：刀身烧成一道光，外面裹着黑紫的电。照参考片 26.3 秒那几帧：电是黑的，粗得盖住背景，边上一圈饱和的紫光；几根顺着刀身绞着走，伸出刀尖一截，再往外岔枝。
// 形状每秒换十来回，前后两回叠着淡进淡出，看着是在窜，不是一帧一闪。
import type { V3 } from '@engine/core/坐标.ts';
import { lerp, lerpV, mulberry32 } from '@engine/core/数学.ts';
import type { Rgb } from '@库/特效/命中火花状态.ts';
import { vBasis, vLen, vMad, vNorm, vSub } from '@库/特效/向量.ts';
import type { Ribbon } from '../../特效/流光项.ts';

const rate = 10;
const night: Rgb = [0.02, 0, 0.04], violet: Rgb = [0.52, 0.12, 1], dusk: Rgb = [0.2, 0.01, 0.62];

/** root、tip 刀根刀尖；color 是刀自己的颜色；strength 0～1 */
export const bladeSpark = (root: V3, tip: V3, t: number, color: Rgb, strength: number): Ribbon[] => {
  if (strength <= 0) return [];
  const long = vLen(vSub(tip, root)), d = vNorm(vSub(tip, root)), [e1, e2] = vBasis(d), out: Ribbon[] = [], own = Math.round(color[0] * 100 + color[1] * 37);
  const off = (p: V3, angle: number, r: number) => vMad(vMad(p, e1, r * Math.cos(angle)), e2, r * Math.sin(angle)), along = (s: number) => vMad(root, d, long * s);
  // 一团紫火裹着刀，从刀根往刀尖窜；里头刀身是一道白热的光，外面带刀自己的颜色
  for (let i = 0; i < 3; i++) out.push({ path: Array.from({ length: 7 }, (_, k): V3 => off(along(1.45 - (1.5 * k) / 6), i * 2.1 + t * 3, 0.07 * long * Math.sin(k + t * 9 + i * 2))), width: Array.from({ length: 7 }, (_, k) => long * (0.03 + 0.13 * Math.sin((Math.PI * (k + 0.6)) / 7))), look: 'fire', core: lerpV(violet, [1, 1, 1], 0.35), body: violet, edge: dusk, alpha: 0.5 * strength, seed: own + i, flow: 8, lift: -0.3 });
  out.push({ path: [along(-0.03), along(1.04)], width: [0.05, 0.06, 0.05].map((w) => w * long), look: 'beam', core: [1, 1, 1], body: color, edge: lerpV(color, dusk, 0.4), alpha: strength, seed: own, flow: 14, lift: 0.3 });
  const bolt = (path: V3[], width: number, alpha: number, seed: number) => out.push({ path, width: path.map((_, i) => width * (1 - 0.8 * (i / (path.length - 1)) ** 1.6)), look: 'bolt', core: night, body: violet, edge: dusk, alpha, seed, glow: 0.7 });
  for (const lap of [0, 1]) {
    // 这一回走到几成；两回错开半拍，各自淡进淡出
    const clock = t * rate + lap * 0.5, turn = Math.floor(clock), u = clock - turn, alpha = strength * Math.sin(Math.PI * u) ** 0.4, rand = mulberry32(turn * 613 + lap * 97 + own * 7);
    for (let i = 0; i < 2; i++) {
      const a0 = rand() * 6.3, twist = lerp(1.5, 4, rand()) * (rand() < 0.5 ? -1 : 1), over = lerp(1.05, 1.45, rand()), steps = 7, path: V3[] = [];
      for (let k = 0; k <= steps; k++) { const s = k / steps; path.push(off(along(over * s), a0 + twist * s + (rand() - 0.5) * 1.2, long * ((0.05 + 0.12 * rand()) * (0.6 + 0.9 * s) + 0.03 * u * s))); }
      bolt(path, 0.075 * long, alpha, i + turn);
      // 岔枝：从这根上随便哪儿往外劈，偏着往刀尖走
      for (let b = 0; b < 2; b++) {
        const from = 1 + Math.floor(rand() * (steps - 1)), angle = rand() * 6.3, open = lerp(0.45, 1.05, rand()), size = long * lerp(0.35, 0.8, rand()) * (0.8 + 0.2 * u), knots = 5, twig: V3[] = [path[from]!];
        for (let k = 1; k <= knots; k++) { const s = k / knots, p = off(vMad(path[from]!, d, size * s * Math.cos(open)), angle + (rand() - 0.5) * 0.5, size * s * Math.sin(open)), jag = 0.26 * size; twig.push([p[0] + (rand() - 0.5) * jag, p[1] + (rand() - 0.5) * jag, p[2] + (rand() - 0.5) * jag]); }
        bolt(twig, 0.06 * long, alpha, 10 + i * 5 + b + turn);
      }
    }
  }
  return out;
};
