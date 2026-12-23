// 教堂前这一场的镜头表：一镜一条，起止写小节拍，对 分镜.md 的镜号。机位跟着人走、一直在动，不绕着人空转（用户在上一部定的）。
// 机位都是 Agent 排的，用户没看过。跟拍用 followed 把人的位置抹平一点，人冲出去镜头慢半拍追上。
import { fovToLens, rigSpline, type Cam, type SplineKey } from '@engine/core/机位.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, easeInOutCubic, easeOutCubic, lerp, smoothstep01 } from '@engine/core/数学.ts';
import { groundY, pillar } from '../../地点/教堂外/战场.ts';
import { apollyonAt, b, finalCross, foxAt, perch, slashSpot } from './走位.ts';
import type { PosAt } from './轨.ts';

export const aspect = 16 / 9;
const cam = (pos: V3, tgt: V3, fov: number, roll = 0): Cam => ({ pos, tgt, lens: fovToLens(fov, aspect), roll });
const add = (p: V3, x: number, y: number, z: number): V3 => [p[0] + x, p[1] + y, p[2] + z];
const mix = (p: V3, q: V3, k: number): V3 => [lerp(p[0], q[0], k), lerp(p[1], q[1], k), lerp(p[2], q[2], k)];
/** 前后 span 秒取平均的位置：跟拍的镜头不跟着人一顿一顿 */
const followed = (at: PosAt, t: number, span: number, from = -Infinity, to = Infinity): V3 => {
  let [x, y, z, n] = [0, 0, 0, 0];
  for (let i = -6; i <= 6; i++) {
    const p = at(Math.min(to, Math.max(from, t + (i / 6) * span))), w = 7 - Math.abs(i);
    x += p[0] * w; y += p[1] * w; z += p[2] * w; n += w;
  }
  return [x / n, y / n, z / n];
};
/** 从 a 指向 b 的水平单位向量，和它右手边的那个 */
const axes = (p: V3, q: V3): [V3, V3] => {
  const d: V3 = [q[0] - p[0], q[1] - p[1], 0], n = Math.hypot(d[0], d[1]) || 1;
  return [[d[0] / n, d[1] / n, 0], [d[1] / n, -d[0] / n, 0]];
};
/** 站在 p 背后：离 q 的反方向 back 格、往右 side 格、高 up 格 */
const behind = (p: V3, q: V3, back: number, side: number, up: number): V3 => {
  const [f, r] = axes(p, q);
  return [p[0] - f[0] * back + r[0] * side, p[1] - f[1] * back + r[1] * side, p[2] + up];
};
const u = (t: number, t0: number, t1: number) => clamp01((t - t0) / (t1 - t0));

export type Shot = { name: string; from: number; cam: (t: number) => Cam };
const spline = (keys: readonly SplineKey[]) => (t: number) => rigSpline(keys, t);

const [px, py] = perch;
export const shots: readonly Shot[] = [
  // ── 1 交手 ──
  { name: '1-01', from: 0, cam: spline([
    [0, cam([45.3, -33.2, 9.9], [43.6, -37, 9.3], 62)], [0.75, cam([44.6, -38, 10.6], [43.5, -60, 11.4], 60)], [1.35, cam([43.7, -62, 11.6], [43.5, -96, 10.4], 60)], [1.85, cam([43.9, -84, 11.4], [43.4, -108, 9.6], 58)],
    [2.3, cam([45, -98.6, 11], [42.4, -122, 8.6], 56)], [b(1) + 0.05, cam([46.4, -101.4, 10.9], [41, -132, 7.8], 54)],
  ]) },
  { name: '1-02甲', from: b(1), cam: (t) => { const f = followed(foxAt, t, 0.18), her = apollyonAt(t); return cam(behind(f, her, 3.5, 1.5, 0.95), add(mix(f, her, 0.26), 0, 0, 1.15), 62, 3 * Math.sin(t * 5)); } },
  { name: '1-02乙', from: b(2), cam: (t) => { const f = followed(foxAt, t, 0.2), her = apollyonAt(t), [d, r] = axes(f, her), k = u(t, b(2), b(2, 2.2)); return cam([f[0] + d[0] * (3.9 - 0.7 * k) + r[0] * 1.5, f[1] + d[1] * (3.9 - 0.7 * k) + r[1] * 1.5, f[2] + 0.55], add(f, 0, 0, 1.15), 60, -5); } },
  { name: '1-02丙', from: b(2, 2.2), cam: (t) => { const her = followed(apollyonAt, t, 0.3), f = followed(foxAt, t, 0.16); return cam(behind(her, f, 3.4, -1.5, 1.5), add(mix(f, her, 0.06), 0, 0, 1.2), lerp(38, 46, u(t, b(2), b(3)))); } },
  { name: '1-03甲', from: b(3) - 0.16, cam: (t) => { const f = foxAt(b(3)), her = apollyonAt(b(3)), k = u(t, b(3), b(3, 2.4)), c = mix(mix(f, her, 0.5), mix(foxAt(t), apollyonAt(t), 0.5), smoothstep01(k)), [, r] = axes(f, her); return cam([c[0] - r[0] * 4.2 + 1.2, c[1] - r[1] * 4.2, c[2] + 0.9], add(c, 0, 0, 1.2), 46, -4); } },
  { name: '1-03乙', from: b(3, 2.4), cam: (t) => { const f = followed(foxAt, t, 0.12), her = followed(apollyonAt, t, 0.12), c = mix(f, her, 0.5); return cam([c[0] + 1.4, c[1] - 4.6, groundY + 0.5], add(c, 0, 0, 1.5), 52, 5); } },
  { name: '1-03丙', from: b(4) - 0.05, cam: (t) => { const f = followed(foxAt, t, 0.16), her = apollyonAt(t), k = u(t, b(4), b(5)); return cam(behind(f, her, 3.3 - 0.5 * k, 1.9 - 3 * smoothstep01(k), 0.75), add(mix(f, her, 0.24), 0, 0, 1.15 + 0.5 * k), 58, -5 + 8 * k); } },
  { name: '1-04甲', from: b(5), cam: (t) => { const f = followed(foxAt, t, 0.3), her = apollyonAt(t); return cam(behind(f, her, 5.4, -1.6, 0.35 - Math.max(0, f[2] - groundY) * 0.35), add(mix(f, her, 0.5), 0, 0, 1.6), 72, -5); } },
  { name: '1-04乙', from: b(6), cam: (t) => { const f = followed(foxAt, t, 0.2), her = apollyonAt(t), k = u(t, b(6), b(7)); return cam(add(mix(f, her, 0.4 - 0.3 * k), 4.2, 3.4, 4.6 - 3.4 * k), add(f, 0, 0, 0.9), 62, 6); } },
  { name: '1-05甲', from: b(7) - 0.1, cam: (t) => { const f = followed(foxAt, t, 0.1); return cam([f[0] + 3.3, f[1] - 2.6, Math.max(groundY + 1, f[2] - 1.7)], add(f, 0, 0.4, 0.5), 66, 10); } },
  { name: '1-05乙', from: b(7, 1.55), cam: (t) => { const k = easeOutCubic(u(t, b(7, 1.55), b(8))); return cam([46.5 + 0.7 * k, -115.9 - 0.4 * k, groundY + 0.6], [43.5, -112.8, groundY + 1.1], 56, -3); } },
  // ── 2 双刀 ──
  { name: '2-01', from: b(8), cam: (t) => { const f = foxAt(t), k = u(t, b(8), b(9)); return cam(behind(f, perch, 4.6 - 0.8 * k, 2, 1.9), add(mix(f, [px, py, perch[2] + groundY], 0.75), 0, 0, 1.3), 34 - 7 * easeOutCubic(k)); } },
  { name: '2-02', from: b(9), cam: (t) => { const f = foxAt(b(9)), k = easeOutCubic(u(t, b(9), b(10))), [d] = axes(f, perch), r = 2.1 + 3.3 * k, up = 1.5 * smoothstep01(u(t, b(9, 1.1), b(9, 2))); return cam([f[0] + d[0] * r, f[1] + d[1] * r, f[2] + 0.75 + 0.3 * k], [f[0], f[1], f[2] + 1.05 + up * 0.8], 50); } },
  { name: '2-03', from: b(10) - 0.06, cam: (t) => { const f = followed(foxAt, t, 0.28), her = apollyonAt(t); return cam(behind(f, her, 4.6, 2.4, 1.5), add(mix(f, her, 0.25), 0, 0, 1.1), 66, -6 + 4 * Math.sin(t * 3)); } },
  { name: '2-04', from: b(11, 1.7), cam: (t) => { const k = u(t, b(11, 1.7), b(13)); return cam([px - 6.4 + 1.2 * k, py - 7.2 + 0.8 * k, groundY + 1.3 + 0.3 * k], [px, py + 0.3, groundY + 2.4], 60 - 5 * k); } },
  ...([[b(13) - 0.1, 3, 1.5, 258], [b(13, 1.7), 3.3, 0.5, 172], [b(13, 3.7), 3, 1.9, 262], [b(14, 1.7), 3.4, 0.6, 196]] as const).map(([from, r, up, deg], i): Shot => ({
    name: `2-05${'甲乙丙丁'[i]}`, from,
    cam: (t) => { const her = followed(apollyonAt, t, 0.3), a = ((deg + 14 * (t - from)) * Math.PI) / 180; return cam([her[0] + Math.cos(a) * r, her[1] + Math.sin(a) * r, her[2] + up], add(her, 0, 0, 1.25), 56, i % 2 ? 6 : -5); },
  })),
  { name: '2-06', from: b(15) - 0.05, cam: (t) => { const k = easeOutCubic(u(t, finalCross, b(16))), f = followed(foxAt, t, 0.24), c = mix(mix(f, apollyonAt(t), 0.5), f, k); return cam([lerp(px - 2.5, 38.6, k), lerp(py - 5.4, py - 9.2, k), groundY + lerp(1, 1.1, k)], add(c, 0, 0, lerp(1.3, 1, k)), 50, -4 * (1 - k)); } },
  // ── 3 看穿 ──
  { name: '3-01甲', from: b(16), cam: (t) => { const her = apollyonAt(t), f = foxAt(b(17)), [d, r] = axes(her, f), k = u(t, b(16), b(16, 2.3)); return cam([her[0] + d[0] * (3.4 - 0.4 * k) + r[0] * 0.9, her[1] + d[1] * (3.4 - 0.4 * k) + r[1] * 0.9, her[2] + 1.15], add(her, 0, 0, 1.45), 46); } },
  { name: '3-01乙', from: b(16, 2.3), cam: (t) => { const f = foxAt(b(17)), [d, r] = axes(f, perch), k = u(t, b(16, 2.3), b(17)); return cam([f[0] + d[0] * (2.9 - 0.35 * k) - r[0] * 1, f[1] + d[1] * (2.9 - 0.35 * k) - r[1] * 1, f[2] + 0.62], add(f, 0, 0, 1.12), 48); } },
  { name: '3-02', from: b(17), cam: (t) => dive(t) },
  // ── 4 下单（4-02 在基地，不在这张表里拍） ──
  { name: '4-01', from: b(20), cam: (t) => { const f = followed(foxAt, t, 0.4), her = apollyonAt(t), [d, r] = axes(f, her), k = u(t, b(20), b(21, 2)); return cam([f[0] - d[0] * 1.9 + r[0] * (1.7 - 0.3 * k), f[1] - d[1] * 1.9 + r[1] * (1.7 - 0.3 * k), f[2] + 1.35], add(mix(f, her, 0.3), r[0] * 1.8, r[1] * 1.8, 0.9), 68); } },
  { name: '4-03', from: b(24), cam: (t) => { const f = followed(foxAt, t, 0.34, b(24)), ahead = followed(foxAt, t + 0.35, 0.34, b(24)), [d, r] = axes(f, ahead), k = u(t, b(24), b(26)); return cam([f[0] + d[0] * (3.4 - 0.7 * k) + r[0] * 1.9, f[1] + d[1] * (3.4 - 0.7 * k) + r[1] * 1.9, f[2] + 0.8 + 0.3 * k], add(f, 0, 0, 1.15), 56, 3); } },
  // ── 5 拼刀 ──
  { name: '5-01甲', from: b(26, 1.7), cam: (t) => { const k = u(t, b(26, 1.7), b(27, 2)), f = foxAt(b(27)); return cam([slashSpot[0] + 3.3 - 0.5 * k, py - 2.9 + 0.6 * k, groundY + 1.35], [lerp(f[0], forge.at[0], 0.55), py, groundY + 1.45], 52); } },
  { name: '5-01乙', from: b(27, 2), cam: (t) => { const k = smoothstep01(u(t, b(27, 2), b(29))), x = lerp(forge.at[0] + forge.half + 0.35, forge.at[0] - forge.half + 0.3, k); return cam([x + 0.5, py - 0.86, forge.at[2] + 0.3], [x - 0.25, py, forge.at[2] - 0.02], 48, -8 + 5 * k); } },
  { name: '5-02', from: b(29), cam: (t) => { const k = easeInOutCubic(u(t, b(29), b(30))), z = easeOutCubic(u(t, b(30), b(30, 2))); return cam([slashSpot[0] + 2.9 + 0.9 * z, py - 2.5 - 0.7 * z, groundY + 0.6 + 0.2 * k], [lerp(forge.at[0], slashSpot[0] + 0.3, k), py, groundY + lerp(1.6, 1.7, k)], 58 + 4 * z, -3); } },
  { name: '5-03甲', from: b(30, 2), cam: (t) => { const her = apollyonAt(t), c = mix(apollyonAt(b(30, 2)), her, 0.62), k = u(t, b(30, 2), b(31, 1)); return cam([c[0] - 3.1, c[1] - 1.5, c[2] + 0.7], add(her, 0.1, 0, 1.35), 50 + 4 * k, 3); } },
  { name: '5-03乙', from: b(31, 1), cam: (t) => { const k = easeOutCubic(u(t, b(31, 1), b(32))); return cam([slashSpot[0] - 2.7 - 0.9 * k, py - 1.5, groundY + 0.6 + 0.15 * k], [slashSpot[0] + 12, py + 0.4, groundY + 4.2 + k], 72); } },
  { name: '5-04甲', from: b(32), cam: (t) => { const k = u(t, b(32), b(32, 2)); return cam([slashSpot[0] + 2.1 - 0.3 * k, py + 1.75 - 0.15 * k, groundY + 0.75], [slashSpot[0] + 0.15, py + 0.1, groundY + 0.85], 46, 3); } },
  { name: '5-04乙', from: b(32, 2), cam: (t) => { const k = u(t, b(32, 2), b(33)); return cam([slashSpot[0] + 1.75 - 0.2 * k, py + 0.3, groundY + 0.95], [slashSpot[0] + 0.4, py + 0.02, groundY + 1.12], 36); } },
  // ── 6 世界斩 ──
  { name: '6-01', from: b(33) - 0.02, cam: (t) => { const k = easeOutCubic(u(t, b(33), b(34))); return cam([slashSpot[0] - 5.2 - 2.8 * k, py - 2.6, groundY + 1.4 + 1.6 * k], [slashSpot[0] + 30, py, groundY + 9 - 2 * k], 70); } },
  { name: '6-02甲', from: b(34), cam: (t) => { const k = smoothstep01(u(t, b(34), b(35))); return cam([22 - 3 * k, py - 38 + 4 * k, 46 - 5 * k], [82, py + 7, 0], 58); } },
  { name: '6-02乙', from: b(35), cam: spline([
    [b(35), cam([36, py - 0.8, 15], [54, py + 0.3, -3], 64)], [b(35, 2), cam([42.5, py - 0.4, 1.5], [53, py + 0.4, -6.4], 58)], [b(36), cam([46.8, py - 0.2, -3.6], [52.6, py + 0.6, -6.6], 50)],
  ]) },
  { name: '6-03甲', from: b(35, 3), cam: (t) => { const her = apollyonAt(t), k = u(t, b(35, 3), b(36, 1.7)); return cam([her[0] - 3.1, her[1] - 2.4 - 0.2 * k, groundY + 0.9], [her[0] - 0.3, her[1] + 0.4, her[2] + lerp(1.2, 0.5, smoothstep01(k))], 58, 4); } },
  { name: '6-03乙', from: b(36, 1.7), cam: (t) => { const k = u(t, b(36, 1.7), b(37)); return cam([slashSpot[0] + 2.7 - 0.3 * k, py - 1.9, groundY + 1.05], [slashSpot[0], py + 0.1, groundY + 1.12], 50); } },
  { name: '6-04甲', from: b(37), cam: (t) => { const k = u(t, b(37), b(39)); return cam([17.5 + 0.8 * k, py - 14.5 + 0.6 * k, groundY + 8.6], [42, py + 2.4, -2.4], 54); } },
  { name: '6-04乙', from: b(39), cam: (t) => { const k = u(t, b(39), b(41)); return cam([42.6 + 0.9 * k, py - 3.3, 4.8 - 0.4 * k], [53.6, py + 2.2, -4.4], 64); } },
];
/** 拼刀的位置：刀平躺在半空，刀尖朝东；half 是半长 */
export const forge = { at: [slashSpot[0] + 1.7, py, groundY + 1.75] as V3, half: 0.85 } as const;

/** 3-02 观察者视角：从她脸前下到脚边，扎进基岩，顺着紫线落进空腔，绕到柱子低处往上看 */
const shaft: V3 = [px - 1.15, py - 1.5, 0];
const dive = spline([
  [b(17), cam([px - 2.6, py - 1.7, groundY + 2.75], [px, py, groundY + 2.65], 46)],
  [b(17, 1.4), cam([px - 2.3, py - 1.9, groundY + 1.75], [px, py, groundY + 1.3], 52)],
  [b(17, 2.8), cam([shaft[0] - 0.3, shaft[1] - 0.2, groundY + 0.45], [px, py, groundY - 0.6], 60)],
  [b(18, 0.4), cam([shaft[0], shaft[1], 3.6], [px, py, 1.6], 66)],
  [b(18, 1.8), cam([shaft[0] - 0.4, shaft[1] - 0.3, 0.6], [px, py, -2.8], 68)],
  [b(18, 3), cam([px - 3.4, py - 2.7, -2.4], [px, py, pillar.y + 2], 64)],
  [b(19, 0.4), cam([px - 3.1, py - 4.1, pillar.y + 1.9], [px, py, pillar.y + 2.1], 56)],
  [b(20) + 0.05, cam([px - 1.1, py - 4.7, pillar.y + 1.25], [px, py, pillar.y + 2.7], 54)],
]);

export const shotAt = (t: number): Shot => {
  let i = 0;
  while (i + 1 < shots.length && shots[i + 1]!.from <= t + 1e-6) i++;
  return shots[i]!;
};
