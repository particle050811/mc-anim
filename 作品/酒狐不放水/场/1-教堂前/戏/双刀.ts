// 2 双刀（第 8～16 小节）：亚波伦瞬移回来张开炼狱结界，酒狐拔出第二把刀，来回穿、贴身砍，刀刀砍中，只冒烟，血条不动。纯数据。
// 照用户指定的那段参考（可灵 26～30 秒，逐拍见 .agents/memory/参考/jiuhu-apollyon-dual-blade.md）。
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, easeOutCubic, lerp, lerpV, mulberry32, smoothstep01 } from '@engine/core/数学.ts';
import type { PerformanceBar, PoseName } from '@库/角色/亚波伦/动作/亚波伦演出.ts';
import type { FxLight } from '@库/特效/动态光.tsx';
import type { GlowItem } from '@库/特效/命中火花状态.ts';
import { planHitBurst } from '@库/特效/打中计划.ts';
import { glowLine } from '@库/特效/拔刀剑剑技/共用.ts';
import { dashWhoosh, parryHit, swingWhoosh } from '@库/音效/打击音效.ts';
import { dualRunHands, foxPoses, type FoxPose, type FoxPoseName } from '../../../角色/酒狐姿势.ts';
import { moveTrack, velocity, type PosAt } from '../轨.ts';
import { b, perch, starts, toDual, toReveal } from './交接.ts';
import { add, around, axes, behind, bladeColor, blue, breathe, cam, chest, crescent, fast, followed, groundY, key, landing, lift, mix, norm, progress, purple, row, runner, swing } from './小工具.ts';
import type { Act, Blow, Cast } from './类型.ts';

const [px, py] = perch;
/** 她瞬移回来 */
export const returnSec = b(8, 0.35);
/** 2-04 来回穿：第几拍穿过她、从哪个方向进（度，0 = 从西往东）、带多少俯仰 */
export const crossings = [
  { t: b(11, 2), deg: 200, tilt: 0.1 }, { t: b(11, 3), deg: 62, tilt: 0.34 }, { t: b(12, 0), deg: 305, tilt: -0.08 },
  { t: b(12, 1), deg: 140, tilt: 0.42 }, { t: b(12, 2), deg: 12, tilt: 0.05 }, { t: b(12, 3), deg: 250, tilt: 0.3 },
] as const;
/** 2-05 贴身连砍：每拍一下，站她哪一边（度） */
export const closeCuts = [
  { t: b(13, 0), deg: 205 }, { t: b(13, 1), deg: 330 }, { t: b(13, 2), deg: 95 }, { t: b(13, 3), deg: 240 },
  { t: b(14, 0), deg: 20 }, { t: b(14, 1), deg: 160 }, { t: b(14, 2), deg: 285 }, { t: b(14, 3), deg: 70 },
] as const;
export const finalCross = b(15, 1);

const herAt = moveTrack(lift([
  { t: b(8), p: perch },
  { t: b(9, 2), p: perch },
  { t: b(10, 2), p: [px + 3.4, py + 2, 2.2], ease: 'smooth' },
  { t: b(11, 1), p: perch, ease: 'smooth' },
  { t: b(13, 0), p: perch },
  // 贴身挨砍的时候照样挪：不躲，慢悠悠换地方
  { t: b(13, 2), p: [px - 1.6, py + 1.6, 1.4], ease: 'smooth' },
  { t: b(14, 0), p: [px + 1.8, py + 0.9, 1], ease: 'smooth' },
  { t: b(14, 2), p: [px + 0.6, py - 1.7, 1.5], ease: 'smooth' },
  { t: b(15, 0), p: toReveal.her, ease: 'smooth' },
]));

const foxGround = moveTrack(lift([
  { t: toDual.t, p: toDual.fox },
  { t: b(8, 2), p: [42.8, -114, 0], ease: 'smooth' },
  { t: b(9, 0), p: [40, -116.5, 0] },
  { t: b(10, 0), p: [40, -116.5, 0] },
  { t: b(10, 1), p: [28, -121, 0], bow: 2 },
  { t: b(10, 2), p: [25.5, -133, 0.2], ease: 'linear', bow: 1.5 },
  { t: b(10, 3), p: [34, -141.5, 0.8], ease: 'linear', bow: 1.8 },
  { t: b(11, 1), p: [44, -139, 1.2], ease: 'linear', bow: 1.2 },
]));
const c0 = closeCuts[0]!.t;
/** 贴身连砍：每拍正好在她身边 1.35 格，两拍中间弹出去 4 格多再扑回来 */
const closeAt: PosAt = (t) => {
  const i = Math.min(closeCuts.length - 1, Math.max(0, Math.floor((t - c0) / (closeCuts[1]!.t - c0))));
  const c = closeCuts[i]!, next = closeCuts[i + 1], span = closeCuts[1]!.t - c0;
  const u = Math.min(1, Math.max(0, (t - c.t) / span)), out = Math.sin(Math.PI * u) ** 0.8;
  const turn = next ? ((((next.deg - c.deg + 540) % 360) + 360) % 360) - 180 : 0, deg = c.deg + turn * u * u * (3 - 2 * u), her = herAt(t);
  const o = around(deg, 1.35 + 3.4 * out);
  return [her[0] + o[0], her[1] + o[1], groundY + 0.2 + 1.3 * out];
};
const crossingDir = (c: { deg: number; tilt: number }): V3 => { const d = around(c.deg, Math.cos(c.tilt)); return [d[0], d[1], -Math.sin(c.tilt)]; };
/** 来回穿：每拍穿过她一次，两次之间甩一个大弯，速度六七十米每秒 */
const crossAt: PosAt = (t) => {
  let i = 0;
  while (i + 1 < crossings.length && crossings[i + 1]!.t <= t) i++;
  const c = crossings[i]!, next = crossings[i + 1], end = next?.t ?? c0, u = Math.min(1, Math.max(0, (t - c.t) / (end - c.t)));
  const d0 = crossingDir(c), last = around(closeCuts[0]!.deg, 1.35), d1 = next ? crossingDir(next) : ([-last[0] / 1.35, -last[1] / 1.35, 0] as V3);
  const her0 = herAt(c.t), her1 = herAt(end), reach = 21, k = 1 - u;
  const mid = (j: 0 | 1 | 2) => {
    const p0 = her0[j] + (j === 2 ? 0.9 : 0), p3 = next ? her1[j] + (j === 2 ? 0.9 : 0) : her1[j] + (j === 2 ? groundY + 0.2 - her1[2] : last[j]);
    return k ** 3 * p0 + 3 * k * k * u * (p0 + d0[j] * reach) + 3 * k * u * u * (p3 - d1[j] * reach) + u ** 3 * p3;
  };
  return [mid(0), mid(1), Math.max(groundY + 0.3, mid(2))];
};
const foxLate = moveTrack(lift([
  { t: b(15, 0), p: [px - 5.5, py - 2.6, 0.4], ease: 'smooth' },
  { t: finalCross, p: [px - 1.35, py - 0.5, 0.3], ease: 'dash' },
  { t: b(15, 1.5), p: [px - 1.6, py - 0.6, 0.3], ease: 'linear' },
  { t: toReveal.t, p: toReveal.fox, ease: 'fling', hop: 0.5 },
]));
/** 2-03 末尾从地面路线接进穿梭：最后一拍直扑她 */
const approach: PosAt = (t) => {
  const t0 = b(11, 1), t1 = crossings[0]!.t;
  if (t <= t0) return foxGround(t);
  const k = ((t - t0) / (t1 - t0)) ** 1.3, her = herAt(t1);
  return lerpV(foxGround(t0), [her[0], her[1], her[2] + 0.9], k);
};
const closeEnd = closeAt(b(15, 0) - 1e-4);
const foxAt: PosAt = (t) => (t < crossings[0]!.t ? approach(t) : t < c0 ? crossAt(t) : t < b(15, 0) ? closeAt(t) : t < b(15, 0.6) ? lerpV(closeEnd, foxLate(t), (t - b(15, 0)) / (b(15, 0.6) - b(15, 0))) : foxLate(t));

const dualRun = runner(foxAt, b(8), b(16), dualRunHands);
/** 来回穿那一段两次命中之间：身子拉平，两把刀往后拖 */
const dart: FoxPose = { ...foxPoses.tuck, pitch: -66, bend: 6, twist: 0, head: [54, 0, 0], legR: [6, 26, 5], legL: [-14, 44, 5], ...dualRunHands };
/** 双刀落地一定、往上托起 */
const float: FoxPose = { ...foxPoses.dualOpen, ground: 0, pitch: 4, bend: -10, head: [8, 0, 0], legR: [22, 44, 6], legL: [-10, 34, 6], armR: [-24, 0, 56, 10], armL: [-24, 0, -56, 10] };
const pairs: readonly (readonly [FoxPoseName, FoxPoseName])[] = [['sweepWind', 'sweepEnd'], ['crossWind', 'crossEnd'], ['riseWind', 'riseEnd'], ['chopWind', 'chopEnd']];
const dualOf = (name: FoxPoseName): FoxPose => {
  const p = foxPoses[name] as FoxPose;
  // 单手的几招补上左手那把刀：预备时跟右手摆在一边，收势时甩到另一边
  return name.startsWith('cross') ? p : name.endsWith('Wind') ? { ...p, armL: [-46, 0, -30, 40], aimL: [-0.7, 0.55, 0.45, -0.4, -0.7, -0.4] } : { ...p, armL: [-24, 0, -72, 8], aimL: [-0.92, 0.3, -0.2, -0.2, -0.9, 0] };
};
/** 绞碎迎面法术时原地转的圈：每下多转一整圈 */
const spins = [b(10, 1), b(10, 2), b(10, 3), b(11, 0)];
const drawing: FoxPose = { ...foxPoses.iai, armL: [-42, -34, 14, 62] };
const poses = [
  key(b(8, 1), 'guard'), key(b(9, 0), breathe('guard', 1.5)),
  key(b(9, 0.5), drawing, 'out'), key(b(9, 1), drawing), key(b(9, 1.35), float, 'snap'), key(b(9, 3.3), float), key(b(9, 3.8), 'skid', 'in'), key(b(10, 0), dualRun),
  ...spins.flatMap((t) => [key(t - 0.13, dualRun), key(t - 0.06, 'spin', 'out'), key(t + 0.16, 'spin'), key(t + 0.24, dualRun)]),
  key(b(11, 1.3), dualRun),
  ...crossings.flatMap((c, i) => { const [wind, end] = [dualOf(pairs[i % 4]![0]), dualOf(pairs[i % 4]![1])]; return [key(c.t - 0.13, dart), key(c.t - 0.05, { ...wind, pitch: -30, ground: 0 }, 'out'), key(c.t + 0.045, { ...end, ground: 0 }, 'snap'), key(c.t + 0.17, { ...end, ground: 0 }), key(c.t + 0.25, dart)]; }),
  ...closeCuts.flatMap((c, i) => { const [wind, end] = [dualOf(pairs[(i + 1) % 4]![0]), dualOf(pairs[(i + 1) % 4]![1])]; return [key(c.t - 0.12, { ...wind, ground: 0 }, 'out'), key(c.t - 0.07, { ...wind, ground: 0 }), key(c.t + 0.045, { ...end, ground: 0 }, 'snap'), key(c.t + 0.16, { ...end, ground: 0 }), key(c.t + 0.24, 'tuck')]; }),
  key(b(15, 0), 'tuck'), key(b(15, 0.55), 'crossWind', 'out'), key(finalCross - 0.07, 'crossWind'), key(finalCross + 0.05, 'crossEnd', 'snap'), key(finalCross + 0.22, 'crossEnd'), key(b(15, 2.2), { ...foxPoses.skid, ...dualRunHands }, 'out'),
];

const bar = (bars: number, beat: number, pose: PoseName, sec = 0.28, ease?: '线性'): PerformanceBar => ({ start: b(bars, beat), dest: b(bars, beat) + sec, pose, ease });
const bars: PerformanceBar[] = [
  { start: b(8) + 0.01, dest: b(8) + 0.03, pose: '收盘' }, bar(8, 1, '开盘', 0.2, '线性'), bar(8, 3.4, '悬停', 0.6),
  bar(10, 0, '指向', 0.3), bar(11, 0, '连射', 0.2), bar(11, 1.6, '悬停', 0.4), bar(13, 1.2, '指向', 0.3), bar(13, 2.4, '悬停', 0.3), bar(13, 3, '连射', 0.2), bar(14, 0, '低头', 0.4), bar(14, 1.2, '指向', 0.25), bar(14, 2.8, '悬停', 0.4),
];

const land = landing(herAt, foxAt, 240);
const casts: Cast[] = [
  ...[0.8, 1.05, 1.9, 2.15, 2.9, 3.15].map((beat, i) => land(i % 2 ? 'ice_spike' : 'fireball', b(10, beat), { off: [i % 2 ? 1.2 : -1, 0.9, 0.8], options: fast, loud: i % 2 === 0, end: b(10, beat) + 0.34 })),
  ...row(4, (i) => land('ice_spike', b(11, 0) + i * 0.07, { off: [-1.6 + i * 1.1, 0.8, 0.6], options: fast, loud: i === 0 })),
  // 挨着砍照样放：不管打不打得着，慢悠悠一发接一发
  land('ice_spike', b(13, 1.6), { off: [1.4, -0.9, 0.6], options: fast }), land('razor_wind', b(13, 3.4), { off: [1.6, 1.2, 0.8], options: fast }), land('ice_spike', b(14, 1.4), { off: [-1.2, 1.5, 0.5], options: fast }), land('fireball', b(14, 2.6), { off: [1.8, -0.8, 0.6], options: fast }),
];
const blows: Blow[] = [
  ...crossings.map((c): Blow => ({ t: c.t, who: 'her', kind: 'smoke', strength: 1.2 })),
  ...closeCuts.map((c): Blow => ({ t: c.t, who: 'her', kind: 'smoke', strength: 1 })),
  { t: finalCross, who: 'her', kind: 'smoke', strength: 2.6 },
];
const parried = spins;
const cutArc = crescent(foxAt, herAt);

/** 2-04 每穿过一次留一道长直的斩线：紫、蓝轮着来，亮一下、变细、灭 */
const slashLines = (t: number): GlowItem[] => crossings.flatMap((c, i) => {
  const u = (t - c.t + 0.03) / 0.5;
  if (u < 0 || u >= 1) return [];
  const v = norm(velocity(foxAt, c.t)), her = chest(herAt(c.t), 1), grow = clamp01(u / 0.12), len = 13 * grow, w = 0.075 * (1 - u) ** 1.4 + 0.004;
  return glowLine([her[0] - v[0] * len, her[1] - v[1] * len, her[2] - v[2] * len], [her[0] + v[0] * len, her[1] + v[1] * len, her[2] + v[2] * len], w, i % 2 ? blue : purple, Math.min(1, (1 - u) * 1.5), 5, 0.3);
});
/** 双刀出鞘那一小节绕着她转的青绿旋风：几条螺旋的亮线 */
const whirl = (t: number): GlowItem[] => {
  const t0 = b(9, 1), t1 = b(10, 0.2), u = (t - t0) / (t1 - t0);
  if (u <= 0 || u >= 1) return [];
  const p = foxAt(t), rand = mulberry32(9), out: GlowItem[] = [], env = Math.min(1, u * 6) * Math.min(1, (1 - u) * 4);
  for (let i = 0; i < 64; i++) {
    const h = ((rand() + u * (0.9 + rand() * 0.8)) % 1) * 4.6, r = 0.9 + h * 0.34 + rand() * 0.5, a0 = rand() * Math.PI * 2 + t * (13 - h * 1.4), span = 0.3 + rand() * 0.5, tint = rand();
    const at = (a: number, dh: number): V3 => [p[0] + Math.cos(a) * r, p[1] + Math.sin(a) * r, p[2] + h + dh];
    for (let k = 0; k < 3; k++) out.push({ a: at(a0 + (span * k) / 3, k * 0.03), b: at(a0 + (span * (k + 1)) / 3, (k + 1) * 0.03), w: 0.02 + 0.03 * rand(), color: tint < 0.75 ? [0.3, 1, 0.82] : tint < 0.88 ? purple : blue, alpha: env * (0.25 + 0.5 * rand()) });
  }
  return out;
};
const lights = (t: number): FxLight[] => { const p = foxAt(t); return t >= b(9, 1) && t < b(10) ? [{ at: [p[0], p[1], groundY + 0.3], color: '#5cffd8', intensity: 7 * Math.min(1, (t - b(9, 1)) * 6), distance: 12 }] : []; };

export const dual: Act = {
  name: '双刀', from: starts.dual, to: starts.reveal,
  fox: {
    at: foxAt, poses,
    faces: [{ t: b(8, 1), face: 'fierce' }, { t: b(9, 1), face: 'shout' }, { t: b(10), face: 'fierce' }],
    gear: (t) => (t < b(9, 1.1) ? { hold: 'R', weapon: 'dual', sheaths: true } : { hold: 'both', weapon: 'dual', sheaths: true }),
    eyesOn: [[b(8), b(10, 0)], [c0, b(16)]],
    spin: (a) => spins.reduce((sum, s) => sum + 360 * smoothstep01(clamp01((a - s + 0.1) / 0.26)), 0),
    lift: (a) => smoothstep01(clamp01((a - b(9, 1.1)) / 0.35)) * (1 - clamp01((a - b(9, 3.2)) / 0.24) ** 2) * 1.5,
    trails: [
      { hand: 'R', from: b(10, 0), to: b(11, 1.3), color: bladeColor.R }, { hand: 'L', from: b(10, 0), to: b(11, 1.3), color: bladeColor.L },
      { hand: 'R', from: b(11, 1.3), to: b(15, 0.4), color: bladeColor.R }, { hand: 'L', from: b(11, 1.3), to: b(15, 0.4), color: bladeColor.L },
      swing(finalCross), swing(finalCross, 'L'),
    ],
    ghosts: [{ span: [b(8), b(9)], tint: '#d9b8ff' }, { span: [b(9), b(16)], tint: '#7fe8ff' }],
  },
  // 双刀那一段她懒得跟，慢慢转到朝西南站着，由着酒狐在身边穿来穿去
  her: { at: herAt, bars, lazy: (t) => smoothstep01(clamp01((t - b(11, 0)) / 0.8)) * smoothstep01(clamp01((b(15, 3) - t) / 0.7)) },
  shots: [
    { name: '2-01', from: b(8), cam: (t) => { const f = foxAt(t), k = progress(t, b(8), b(9)); return cam(behind(f, perch, 4.6 - 0.8 * k, 2, 1.9), add(mix(f, [px, py, perch[2] + groundY], 0.75), 0, 0, 1.3), 34 - 7 * easeOutCubic(k)); } },
    { name: '2-02', from: b(9), cam: (t) => { const f = foxAt(b(9)), k = easeOutCubic(progress(t, b(9), b(10))), [d] = axes(f, perch), r = 2.1 + 3.3 * k, up = 1.5 * smoothstep01(progress(t, b(9, 1.1), b(9, 2))); return cam([f[0] + d[0] * r, f[1] + d[1] * r, f[2] + 0.75 + 0.3 * k], [f[0], f[1], f[2] + 1.05 + up * 0.8], 50); } },
    { name: '2-03', from: b(10) - 0.06, cam: (t) => { const f = followed(foxAt, t, 0.28), her = herAt(t); return cam(behind(f, her, 4.6, 2.4, 1.5), add(mix(f, her, 0.25), 0, 0, 1.1), 66, -6 + 4 * Math.sin(t * 3)); } },
    { name: '2-04', from: b(11, 1.7), cam: (t) => { const k = progress(t, b(11, 1.7), b(13)); return cam([px - 6.4 + 1.2 * k, py - 7.2 + 0.8 * k, groundY + 1.3 + 0.3 * k], [px, py + 0.3, groundY + 2.4], 60 - 5 * k); } },
    ...([[b(13) - 0.1, 3, 1.5, 258], [b(13, 1.7), 3.3, 0.5, 172], [b(13, 3.7), 3, 1.9, 262], [b(14, 1.7), 3.4, 0.6, 196]] as const).map(([from, r, up, deg], i) => ({
      name: `2-05${'甲乙丙丁'[i]}`, from,
      cam: (t: number) => { const her = followed(herAt, t, 0.3), o = around(deg + 14 * (t - from), r); return cam([her[0] + o[0], her[1] + o[1], her[2] + up], add(her, 0, 0, 1.25), 56, i % 2 ? 6 : -5); },
    })),
    { name: '2-06', from: b(15) - 0.05, cam: (t) => { const k = easeOutCubic(progress(t, finalCross, b(16))), f = followed(foxAt, t, 0.24, b(15), b(16)), c = mix(mix(f, herAt(t), 0.5), f, k); return cam([lerp(px - 2.5, 38.6, k), lerp(py - 5.4, py - 9.2, k), groundY + lerp(1, 1.1, k)], add(c, 0, 0, lerp(1.3, 1, k)), 50, -4 * (1 - k)); } },
  ],
  casts, blows,
  stops: [...crossings.map((c) => [c.t, 0.07] as const), ...closeCuts.map((c) => [c.t, 0.05] as const), [finalCross, 0.13]],
  bursts: parried.map((t, i) => planHitBurst({ kind: 'clash', at: chest(mix(foxAt(t), herAt(t), 0.08), 1.2), sec: t, strength: 1.3, dir: norm(velocity(foxAt, t)), ground: groundY, seed: 320 + i, flash: 0.8 })),
  shocks: [
    { at: chest(foxAt(b(9, 1.2)), 2), sec: b(9, 1.2), radius: 7, strength: 1.2, rim: 0.25, rimColor: [0.4, 1, 0.85] },
    { at: chest(herAt(returnSec + 0.1), 1.2), sec: b(8, 1), radius: 9, strength: 1.1 },
  ],
  impacts: [{ sec: b(9, 1.2), strength: 0.012, durationSec: 0.4 }],
  arts: [
    ...closeCuts.flatMap((c, i) => [cutArc(c.t, [0.2, 0.9, -0.8, 1.2][i % 4]!, 2.5, purple, 0.8), cutArc(c.t + 0.03, [-0.4, -0.9, 0.7, -1][i % 4]!, 2.3, blue, 0.8)]),
    cutArc(finalCross, 0.75, 3.8, purple, 1.3), cutArc(finalCross + 0.02, -0.75, 3.8, blue, 1.3),
  ],
  glows: (t) => [...slashLines(t), ...whirl(t)],
  lights,
  pillars: [0, 1, 2, 3, 4, 5].map((i) => ({ at: add(perch, 9.5 * Math.cos((i * Math.PI) / 3 + 0.4), 9.5 * Math.sin((i * Math.PI) / 3 + 0.4), groundY - perch[2]), riseAt: b(8, 1.5) + i * 0.1, breakAt: b(11, 2) + i * 0.426, breakDir: [Math.cos(i * 2.1), Math.sin(i * 2.1), 0] as const, style: (['burst', 'slice', 'pierce', 'topple'] as const)[i % 4]!, seed: 20 + i })),
  sounds: [
    ...parried.flatMap((t) => parryHit(t, { strength: 0.6, gainDb: -7 })), ...dashWhoosh(b(10, 0), { gainDb: -6 }),
    ...crossings.flatMap((c, i) => swingWhoosh(c.t, { gainDb: -7, prefix: `穿${i}` })), ...swingWhoosh(finalCross, { heavy: true, gainDb: -4 }),
    { asset: '音效/诡厄巫法/goety.apostle_teleport.2', 在: { sec: returnSec }, peakDb: -13, name: '瞬移回' }, { asset: '音效/诡厄巫法/goety.apostle_cast_spell.1', 在: { sec: b(8, 1) }, peakDb: -11, name: '结界' },
  ],
};
