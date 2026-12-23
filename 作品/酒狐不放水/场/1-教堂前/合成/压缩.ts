// 2D 那一镜的压缩（纯函数）：一圈圈材料绕着太阳越转越快，每一样各被吸成一颗奇点，八颗再并进太阳里，太阳塌成一个黑点。
// 游戏里一颗奇点要一千个同种材料，永恒奇点要把所有奇点并在一起，这里照这个层数压：上千个 → 八颗 → 一点。u 是拍，压扁世界那一下是 0，黑点是 6。
import { clamp01, lerp, mulberry32, smoothstep01 } from '@engine/core/数学.ts';
import { hex, mixRgb, white, type Brush } from './笔.ts';
import { flash, pop, rush, settle, span, thud } from './缓动.ts';
import { center, ores } from './版式.ts';
import { perRing, ringFlow, ringRadius, ringSize, ringTurn } from './种田.ts';

const [cx, cy] = center;
/** 最多同时有几圈：里面八圈是彩虹翻出来的，外面的一直从画外补进来，颜色顺着再来 */
const orbitCount = 22;
const rand = mulberry32(441100);
const lag = Array.from({ length: 2200 }, () => rand());
/** 八颗奇点各在哪个方向（和催化剂图标的八道光芒同向） */
const sideAngle = (ore: number) => (Math.PI / 180) * [225, 180, 135, 90, 45, 0, 315, 270][ore]!;
const orbitSpeed = (u: number) => 2.4 * rush(span(u, 5.45, 6), 2.2) * Math.PI;
/** 第几样的奇点在哪：先悬在自己那个方向，再转着圈往中间落 */
export const singularityAt = (ore: number, u: number) => {
  const a = sideAngle(ore) + orbitSpeed(u) + 0.12 * (u - 5), r = 238 * (1 - rush(span(u, 5.5, 5.98), 2.1)) * (1 + 0.06 * thud(u - 5.5, 3, 6));
  return { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r, r, a };
};

export const paintCrush = (g: Brush, u: number) => {
  // 金色的天一层层往中间收，跟着最后那一下一起塌进去
  const close = 1 - rush(span(u, 5.5, 5.985), 2.4), beat = 0.03 * thud(u - 4, 3, 5) + 0.03 * thud(u - 4.5, 3, 6) + 0.045 * thud(u - 5, 3, 5) + 0.04 * thud(u - 5.5, 3, 6);
  g.box(0, 0, 1280, 720, hex('#070818'));
  for (const [r, c] of [[890, '#ffb63f'], [640, '#ffc552'], [410, '#ffd86f'], [240, '#ffe792']] as const) g.disc(cx, cy, r * close * (1 + beat), hex(c), 20);
  const sun = 146 * (1 - 0.35 * smoothstep01(span(u, 5, 5.5))) * (1 - rush(span(u, 5.5, 5.99), 1.8)) * (1 + 2 * beat);
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2 + u * 0.16 + orbitSpeed(u) * 0.3, long = 900 * close; g.beam(cx, cy, cx + Math.cos(a) * long, cy + Math.sin(a) * long, i % 2 ? 60 : 120, hex('#fff6c8'), 0.34 * close, 1, 0); }
  g.disc(cx, cy, sun + 26 * close, hex('#ffe27a'), 13);
  g.disc(cx, cy, sun, hex('#fffbe6'), 13, { gain: 1.25 });
  let id = 0;
  for (let k = orbitCount - 1; k >= 0; k--) {
    const ore = 7 - (k % 8), o = ores[ore]!, base = ringRadius(k, u);
    // 流到太阳边上的一圈就被吃进去了
    const eaten = smoothstep01(span(base, 150, 120));
    if (eaten >= 1 || base > 1000) { id += perRing; continue; }
    const enter = k < 8 ? 1 : settle(span(u, 3.98 + (k - 8) * 0.02, 4.4 + (k - 8) * 0.02), 3), r = lerp(1100, base, enter) * (1 + 0.035 * thud(u - 4 - k * 0.02) + 0.03 * thud(u - 4.5 - k * 0.02) + 0.05 * thud(u - 5 - k * 0.012)), turn = ringTurn(k, u), big = Math.max(38 * (1 - span(ringFlow(u), 0, 1)), ringSize(base)) * (1 - eaten);
    for (let i = 0; i < perRing; i++, id++) {
      const late = lag[id % lag.length]!, k0 = 4.98 + 0.26 * late, pull = rush(span(u, k0, k0 + 0.3), 1.8);
      if (pull >= 1) continue;
      const a = ((i + 0.5) / perRing) * Math.PI * 2 + turn, x0 = cx + Math.cos(a) * r, y0 = cy - Math.sin(a) * r, to = singularityAt(ore, u), dx = x0 - to.x, dy = y0 - to.y, spin = 2.6 * pull, m = (1 - pull) ** 1.2;
      const x = to.x + (dx * Math.cos(spin) - dy * Math.sin(spin)) * m, y = to.y + (dx * Math.sin(spin) + dy * Math.cos(spin)) * m;
      if (x < -80 || x > 1360 || y < -80 || y > 800) continue;
      g.icon(o.item, x, y, lerp(big, 16, pull), { rot: pull * 5 * (late - 0.5) });
    }
  }
  // 八颗奇点：吸满一颗弹一下，然后转着往中间落
  const grown = span(u, 5.02, 5.5);
  if (grown > 0) ores.forEach((o, i) => {
    const fall = rush(span(u, 5.5, 5.98), 2.1), size = 118 * pop(grown, 1.2) * (1 + 0.28 * thud(u - 5.5, 3.5, 7)) * lerp(1, 0.45, fall);
    for (let n = 7; n >= 0; n--) {
      const p = singularityAt(i, u - n * 0.014);
      if (n) { if (fall > 0.01) g.icon(`singularity_${o.id}`, p.x, p.y, size * (1 - n * 0.06), { frame: u * 9, a: 0.4 * (1 - n / 8), add: 0.7 }); continue; }
      g.glow(p.x, p.y, size * 1.25, hex(o.glow), 0.6);
      g.disc(p.x, p.y, size * 0.36, [0.02, 0.02, 0.05], size / 14, { a: 0.55 });
      g.icon(`singularity_${o.id}`, p.x, p.y, size, { frame: u * 9, rot: -u * 1.5, gain: 1.15 });
      if (u > 5.5 && u < 5.8) g.ring(p.x, p.y, 40 + 110 * settle(span(u, 5.5, 5.8)), 0.86, mixRgb(hex(o.glow), white, 0.4), 6, { a: 1 - span(u, 5.5, 5.8), add: 0.6 });
    }
  });
  g.glow(cx, cy, 260 * clamp01((u - 5.7) / 0.25), white, 0.9 * rush(span(u, 5.7, 5.98), 2));
  if (u > 5.985) g.px(cx, cy, 26 * flash(u - 5.985, 1), white, { gain: 2 });
};
