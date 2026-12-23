// 2D 那一镜里八样料共用的底子（纯函数）：身后一面方块墙，正中一个圆，外面一圈八个格子。做好一样，冲击波扫过去，墙上的方块一块块翻成下一种，格子亮一格，正中到格子拉起一道光。
// 八道光拉满就是催化剂图标的样子。u 是拍，第 k 样在 u = 6 + k 做好。
// 一拍一下，整屏跟着亮就会闪得难受（一秒不能超过三次，anim verify flash 会报）：每一下只让正中的东西、圆环和格子亮，墙、底光几乎不跳，最亮的留给催化剂诞生。
import { clamp01, lerp, lerpV, mulberry32, smoothstep01 } from '@engine/core/数学.ts';
import { hex, white, type Brush, type Rgb } from './笔.ts';
import { flash, pop, rush, settle, span, thud } from './缓动.ts';
import { pixelsOf } from './图集.ts';
import { center, coreSize, dishes, slotSize } from './版式.ts';

export const firstDish = 6;
const [cx, cy] = center;
/** 最后一拍，墙、圆、格子全被吸进正中：0 还没开始，1 吸完 */
const drain = (u: number) => rush(span(u, 13.62, 13.98), 2);
/** 每样料砸下来震多狠：基岩那下最狠 */
const weight = [1.5, 1, 1, 0.9, 3.4, 1.1, 1.1, 1.2];
/** 镜头推拉摇：拍、放大几倍、转多少、往右往下挪多少。推进去看一样小东西，再退出来看见它是一大片里的一粒 */
const moves: readonly (readonly [number, number, number, number, number])[] = [
  [6, 1.5, 0.1, 0, 0], [6.3, 1, 0, 0, 0], [6.55, 1.1, -0.045, 0, 0], [6.86, 1, 0.02, 0, 0], [7.04, 1.12, 0, 0, 0], [7.38, 1.24, 0.02, 0, 0], [7.56, 2.2, 0.07, 0, 0], [7.95, 0.92, 0, 0, 0], [8.05, 1.1, 0, 0, 0], [8.36, 1.02, 0.03, 0, 96], [8.8, 1.08, -0.02, 0, 30],
  [9.05, 1.14, 0, 0, 0], [9.5, 1.42, -0.04, 0, -34], [9.8, 1.2, 0, 0, 0], [10, 1.3, 0, 0, 0], [10.16, 0.9, 0.03, 0, 0], [10.55, 1, -0.03, 0, 44], [10.95, 1.16, 0, 0, 0], [11.12, 1.02, 0, 0, 0], [11.5, 1.06, -0.08, 0, 0], [11.8, 1.12, 0.07, 0, 0], [12.04, 1.12, 0, 0, 0],
  [12.34, 0.86, 0.03, 0, 0], [12.78, 1.14, -0.02, 0, 0], [13.02, 1.16, 0, 0, 0], [13.38, 0.96, 0, 0, 0], [14, 1.7, 0.2, 0, 0],
];
const moveAt = (u: number) => {
  let i = 0;
  while (i < moves.length - 2 && moves[i + 1]![0] <= u) i++;
  const a = moves[i]!, b = moves[i + 1]!, e = smoothstep01(span(u, a[0], b[0]));
  return [0, 1, 2, 3].map((n) => lerp(a[n + 1]!, b[n + 1]!, e)) as [number, number, number, number];
};
/** 套上镜头：一拍一顶，砸得越重晃得越厉害。depth 远近：墙动得少，正中的东西照原样，贴着镜头的动得更多 */
export const paintCamera = (g: Brush, u: number, depth = 1) => {
  const k = Math.floor(u - firstDish), x = u - firstDish - k, w = weight[Math.min(7, Math.max(0, k))]!, [zoom, roll, dx, dy] = moveAt(u);
  g.push(zoom ** depth * (1 + 0.05 * flash(x, 7) * w * depth), (roll + 0.006 * w * thud(x, 3, 7)) * depth, cx, cy, (dx + 5 * w * thud(x + 0.06, 5, 7)) * depth, (dy + 11 * w * thud(x, 4.4, 6)) * depth);
};

const tile = 128;
/** 墙上第 (i, j) 块的中心，没转之前的位置 */
export const wallSpot = (i: number, j: number) => [cx + (i + 0.5) * tile, cy + (j + 0.5) * tile] as const;
export const wallTurn = (u: number) => ({ zoom: 1.04 + 0.022 * (u - firstDish), roll: 0.05 * Math.sin((u - firstDish) * 0.55) });
export const paintWall = (g: Brush, u: number) => {
  const { zoom, roll } = wallTurn(u), gone = drain(u);
  g.push(zoom * (1 - 0.9 * gone), roll + 1.4 * gone);
  for (let j = -4; j < 4; j++) for (let i = -6; i < 6; i++) {
    const [x, y] = wallSpot(i, j), d = Math.hypot(x - cx, y - cy), t = u - firstDish - d * 0.00026, k = Math.floor(t), age = t - k;
    if (k < 0) continue;
    const flip = clamp01(age / 0.13), old = k > 0 ? dishes[k - 1]! : undefined, now = dishes[Math.min(7, k)]!, back = flip < 0.5;
    if (back && !old) continue;
    const s = back ? old! : now, wide = Math.abs(1 - 2 * flip), wave = 0.4 * flash(age - 0.04, 9) * (back ? 0 : 1), light = (0.86 - 0.56 * clamp01(d / 760) + wave) * (1 - gone);
    if (flip < 1) g.box(x - tile / 2, y - tile / 2, x + tile / 2 + 0.5, y + tile / 2 + 0.5, lerpV(now.deep, now.color, 0.25 * flash(age, 9)), { a: old ? 1 : flip });
    const c: Rgb = [s.wallTint[0] * light, s.wallTint[1] * light, s.wallTint[2] * light], frame = s.wall === 'magma' ? u * 3 : s.wall === 'collector_front' ? u * 10 + i + j : 0;
    g.icon(s.wall, x, y, tile * 1.006, { sx: wide, tint: c, frame, flat: 0.12 });
  }
  g.pop();
};

/** 正中那个圆：上一样的底色还在，下一样的颜色从中心一圈推出去 */
const badge = (u: number) => 206 * pop(span(u, 6, 6.35), 1.6) * (1 + 0.07 * thud((u - firstDish) % 1, 3, 6)) * (1 - drain(u));
export const paintBadge = (g: Brush, u: number) => {
  const k = Math.min(7, Math.floor(u - firstDish)), x = u - firstDish - k, d = dishes[k]!, old = dishes[k - 1], r = badge(u), push = settle(span(x, 0, 0.16), 2), fill = settle(span(x, 0.05, 0.26), 2);
  if (r <= 0) return;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + u * 0.35, long = lerp(620, 900, (i % 3) / 2);
    g.beam(cx, cy, cx + Math.cos(a) * long, cy + Math.sin(a) * long, i % 2 ? 90 : 170, d.color, (0.2 + 0.1 * flash(x, 5)) * (1 - drain(u)), 1, 0);
  }
  g.glow(cx, cy, r * 2.2, d.color, 0.5 + 0.1 * flash(x, 5));
  g.disc(cx, cy, r + 26, lerpV(d.deep, [0, 0, 0], 0.55), 10);
  g.disc(cx, cy, r + 13, old && x < 0.1 ? old.color : d.color, 10, { gain: 1.15 + 0.8 * flash(x, 6) });
  g.disc(cx, cy, r, old?.deep ?? hex('#02030c'), 10);
  // 推出去的这一圈不能亮过 1，不然泛光糊住正中那样东西的轮廓
  g.disc(cx, cy, r * push, lerpV(d.color, d.deep, 0.18), 10);
  g.disc(cx, cy, r * fill, d.deep, 10);
  g.glow(cx, cy, r * 1.05, d.color, 0.42);
};

/** 煲里那锅汤的颜色在贴图里转一圈彩虹：做好那一下正好是金黄的，前后慢慢变 */
export const soupFrame = (u: number) => 8.5 + 3 * (u - 9);
const iconFrame = (k: number, u: number) => (dishes[k]!.icon === 'stew' ? soupFrame(u) : (u * dishes[k]!.fps) / 2.35);

const slotDark: Rgb = [0.02, 0.02, 0.04];
/** 第 i 个格子此刻在哪：先从正中弹出去站成一圈，最后一拍转起来，一样接一样撞回正中 */
export const hitAt = (i: number) => 13.46 + 0.0625 * i;
const slotAt = (i: number, u: number) => {
  const [x, y] = dishes[i]!.slot, out = pop(span(u, 6.04 + i * 0.035, 6.36 + i * 0.035), 1.3), dx = x - cx, dy = y - cy, t0 = hitAt(i);
  const spin = 0.9 * rush(span(u, 13.12, 13.6), 2) + 4.2 * rush(span(u, 13.3, 14), 2), pull = rush(span(u, t0 - 0.34, t0), 2.4), near = out * (1 - pull) * (1 + 0.05 * Math.sin(Math.PI * span(u, 13, 13.35)));
  // 站着的时候是横长的一圈，转起来以后收成正圆
  const round = rush(span(u, 13.1, 13.5), 1), r = Math.hypot(dx, dy), k = lerp(1, 330 / r, round), c = Math.cos(spin), s = Math.sin(spin);
  return { x: cx + (dx * c - dy * s) * near * k, y: cy + (dx * s + dy * c) * near * k, pull, out };
};
export const paintSlots = (g: Brush, u: number) => {
  // 做好的那几样，正中到格子各有一道光
  dishes.forEach((d, i) => {
    const age = u - firstDish - i, s = slotAt(i, u);
    if (age < 0 || s.pull >= 1) return;
    const shoot = settle(age / 0.12, 2);
    g.beam(cx, cy, lerp(cx, s.x, shoot), lerp(cy, s.y, shoot), 34 + 90 * flash(age, 6), d.color, 0.5 + 0.5 * flash(age, 4), 0.9, 0.7, 1 + flash(age, 5));
  });
  dishes.forEach((d, i) => {
    const age = u - firstDish - i - 0.1, s = slotAt(i, u), full = age > 0, size = slotSize * s.out * (1 - 0.35 * s.pull), h = size / 2, bevel = size / 18, fresh = full ? 1 - smoothstep01(span(age, 0.42, 0.62)) : 0;
    if (s.out <= 0 || s.pull >= 1) return;
    const frame = 1 - span(u, 13.1, 13.35), hit = full ? flash(age, 6) : 0;
    if (frame > 0) {
      const a = 0.9 * frame, x0 = s.x - h, y0 = s.y - h, x1 = s.x + h, y1 = s.y + h, rim = full ? lerpV(d.color, white, 0.25 + 0.6 * hit) : lerpV(d.color, slotDark, 0.45);
      g.box(x0 - bevel, y0 - bevel, x1 + bevel, y1 + bevel, slotDark, { a: 0.7 * frame });
      g.box(x0, y0, x1, y1, rim, { a, gain: 1 + hit });
      g.box(x0, y0, x1 - bevel, y1 - bevel, full ? lerpV(d.color, slotDark, 0.6) : slotDark, { a });
      g.box(x0 + bevel, y0 + bevel, x1 - bevel, y1 - bevel, full ? lerpV(d.deep, d.color, 0.25 + 0.5 * hit) : lerpV(slotDark, d.deep, 0.35), { a });
    }
    if (full) {
      if (hit > 0.02) g.glow(s.x, s.y, 130, d.color, 0.9 * hit);
      if (s.pull > 0) for (let n = 1; n < 7; n++) { const p = slotAt(i, u - n * 0.013); g.icon(d.icon, p.x, p.y, size * 0.86, { a: 0.3 * (1 - n / 7), flat: 0.6, tint: d.color, add: 0.7 }); }
      g.icon(d.icon, s.x, s.y, size * 0.89 * (1 + 0.55 * fresh + 0.7 * flash(age, 9)) * lerp(1, 1.35, span(u, 13.1, 13.4)), { frame: iconFrame(i, u), flat: 0.95 * flash(age, 12), gain: 1 + hit });
    } else g.icon(d.icon, s.x, s.y, size * 0.89, { flat: 1, tint: lerpV(slotDark, d.color, 0.16), a: 0.85 });
  });
};

const rand = mulberry32(9072);
const bits = Array.from({ length: 34 }, (_, i) => ({ a: (i / 34) * Math.PI * 2 + rand() * 0.2, far: 0.55 + rand() * 0.8, size: 10 + rand() * 16, pick: rand(), spin: (rand() - 0.5) * 16 }));
/** 一样料做好的那一下：图标从大砸到位、白一闪，一圈像素环推出去，碎粒四散。standing：这一样还站在正中，没开始变 */
export const paintSlam = (g: Brush, u: number, k: number, x: number, standing: boolean) => {
  const d = dishes[k]!, w = weight[k]!, list = pixelsOf(g.atlas, d.icon);
  const out = settle(span(x, 0, 0.5), 2.4);
  if (x < 0.5) {
    g.ring(cx, cy, 170 + 760 * out, 0.93, lerpV(d.color, white, 0.5), 14, { a: 0.95 * (1 - span(x, 0.06, 0.5)), add: 0.7, gain: 1.2 });
    if (w > 1.3) g.ring(cx, cy, 120 + 560 * out, 0.86, white, 18, { a: 0.45 * (1 - span(x, 0.02, 0.36)), add: 1 });
  }
  if (x < 0.62) for (const b of bits) {
    const t = x / 0.62, far = 150 + 430 * b.far * Math.sqrt(w) * settle(t, 2.6), p = list[Math.floor(b.pick * list.length)]!;
    g.px(cx + Math.cos(b.a) * far, cy + Math.sin(b.a) * far + 260 * t * t, b.size * (1 - t), lerpV([p.r, p.g, p.b], d.color, 0.45), { rot: b.spin * t, gain: 1.2 });
  }
  // 头一样是从那个点里张开的，后面几样都是砸到位
  const size = k === 0 ? lerp(0.08, 1.12, pop(span(x, 0, 0.24), 2.6)) : 1.12 + 0.42 * flash(x, 12) + 0.05 * thud(x - 0.1, 3.4, 9);
  if (standing) g.icon(d.icon, cx, cy, coreSize * size, { frame: iconFrame(k, u), rot: k === 0 ? -2.4 * (1 - settle(span(x, 0, 0.4), 2)) : 0, flat: k === 0 ? 0 : (0.5 / Math.sqrt(w)) * (1 - span(x, 0.02, 0.09)), gain: 1 + 0.3 * flash(x, 14) });
};
