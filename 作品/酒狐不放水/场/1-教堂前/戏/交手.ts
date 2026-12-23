// 1 交手（第 0～8 小节）：从教堂里冲出来，酒狐冲阵、照面拼刀、踩着流星跳上去劈下来，亚波伦瞬移走。纯数据。
// 用户在上一部定过、这里照守：打斗每秒 20～30 格起，不回合制，不站着绕镜头；法术从杖尖出手、连着放。
import type { V3 } from '@engine/core/坐标.ts';
import { easeOutCubic, lerp, smoothstep01 } from '@engine/core/数学.ts';
import type { PerformanceBar, PoseName } from '@库/角色/亚波伦/动作/亚波伦演出.ts';
import { planHitBurst } from '@库/特效/打中计划.ts';
import { bladeHit, bladeHitHeavy, clashHit, dashWhoosh, groundQuake, jumpLanding, parryHit, swingWhoosh } from '@库/音效/打击音效.ts';
import { foxPoses, type FoxPose } from '../../../角色/酒狐姿势.ts';
import { moveTrack, velocity, type MoveKey } from '../轨.ts';
import { b, perch, starts, toDual } from './交接.ts';
import { add, axes, behind, cam, chest, crescent, cut, fast, followed, groundY, key, landing, lift, mix, norm, progress, purple, row, runner, spline, swing, wave } from './小工具.ts';
import type { Act, Blow, Cast } from './类型.ts';

/** 1-04 踩着往上跳的六颗流星：第几拍踩、踩在哪（离地高度） */
export const meteorSteps: readonly { t: number; p: V3 }[] = [
  { t: b(5, 2), p: [36, -123, 4] }, { t: b(5, 3), p: [41, -127, 8.4] }, { t: b(6, 0), p: [48, -122.5, 12.6] },
  { t: b(6, 1), p: [45, -116, 16.8] }, { t: b(6, 2), p: [38.5, -117.5, 21] }, { t: b(6, 3), p: [42, -114.5, 25] },
];
/** 她瞬移走 */
export const vanishSec = b(7, 2.55);

const herAt = moveTrack(lift([
  { t: 0, p: [43.5, -104, 1.8] },
  { t: b(1, 0), p: [44.6, -104.6, 2.2], ease: 'smooth' },
  { t: b(1, 2), p: [50, -104, 2.6], ease: 'smooth' },
  { t: b(2, 1), p: [38.5, -105.5, 1.9], ease: 'smooth', hop: 0.8 },
  { t: b(2, 3.2), p: [43.5, -107.6, 0.4], ease: 'smooth' },
  { t: b(3, 0), p: [43.5, -107.6, 0.3], ease: 'linear' },
  { t: b(3, 1), p: [38.6, -104.4, 0.5] },
  { t: b(3, 3), p: [38.2, -103.9, 0.5], ease: 'linear' },
  { t: b(3, 3.7), p: [33.8, -100.6, 3], ease: 'fling' },
  { t: b(4, 0), p: [37.2, -103.7, 1.2] },
  { t: b(4, 1), p: [36.2, -102.4, 2.2], ease: 'smooth' },
  { t: b(5, 0), p: [38, -102.5, 7], ease: 'smooth' },
  { t: b(5, 2), p: [43.5, -108, 15.5], ease: 'smooth' },
  { t: b(6, 1), p: [40, -111.5, 17], ease: 'smooth' },
  { t: b(7, 0), p: [43.5, -112, 15.8], ease: 'smooth' },
  { t: b(7, 1), p: [43.5, -112, 15.4], ease: 'linear' },
  { t: b(7, 2), p: [43.5, -112.4, 0.1], ease: 'drop' },
  { t: vanishSec, p: [43.5, -112.4, 0.1] },
  { t: vanishSec + 0.02, p: perch, cut: true },
]));
const foxAt = moveTrack(lift([
  { t: 0, p: [35, -171, 0] },
  { t: b(0, 1), p: [35, -171, 0] },
  { t: b(1, 0), p: [40, -138, 0], ease: 'dash' },
  { t: b(1, 1), p: [31, -133, 0], bow: 1.4 },
  { t: b(1, 2), p: [34, -126.5, 0], ease: 'linear', bow: -1 },
  { t: b(1, 3), p: [46.5, -124.5, 0], bow: -1.6 },
  { t: b(2, 0), p: [53, -119.5, 0], ease: 'linear' },
  { t: b(2, 1), p: [60, -111.5, 0], ease: 'linear', bow: -1 },
  { t: b(2, 2), p: [54.5, -103, 2.6], ease: 'linear', bow: -1.4 },
  { t: b(2, 3), p: [50, -101.6, 4.4], ease: 'smooth' },
  { t: b(3, 0), p: [44.9, -107.1, 0], ease: 'drop' },
  { t: b(3, 1), p: [44.5, -107, 0], ease: 'fling' },
  { t: b(3, 2.7), p: [39.5, -104.6, 0] },
  { t: b(3, 3.6), p: [37.4, -103, 0.5], ease: 'fling' },
  { t: b(4, 0), p: [38.5, -104.6, 0.2], ease: 'smooth' },
  { t: b(4, 2), p: [46.5, -118.5, 0], ease: 'fling', hop: 2.4 },
  { t: b(4, 3.4), p: [47.3, -120, 0], ease: 'fling' },
  { t: b(5, 1), p: [43, -130, 0], bow: 1.4 },
  ...meteorSteps.map((m): MoveKey => ({ t: m.t, p: m.p, ease: 'smooth', hop: 1.1 })),
  { t: b(7, 0), p: [43.4, -112.5, 28], ease: 'fling', hop: 0.6 },
  { t: b(7, 1), p: [43.5, -113, 16.4], ease: 'drop' },
  { t: b(7, 2), p: [43.5, -113.4, 0], ease: 'drop' },
  { t: b(7, 3), p: [43.6, -112.6, 0], ease: 'fling' },
  { t: toDual.t, p: toDual.fox, ease: 'smooth' },
]));

const run = runner(foxAt, 0, b(8));
/** 居合前空中：左手按鞘，右手搭柄 */
const airIai: FoxPose = { ...foxPoses.iai, ground: 0, legR: foxPoses.tuck.legR, legL: foxPoses.tuck.legL, pitch: -22 };
const poses = [
  key(0, 'guard'), key(b(0, 1), run, 'inOut'), key(b(1, 0.45), run),
  ...cut(b(1, 1), 'sweepWind', 'sweepEnd'), key(b(1, 1.5), run),
  key(b(1, 1.75), 'slide', 'out'), key(b(1, 2.35), 'slide'), ...cut(b(1, 3), 'riseWind', 'riseEnd', 0.16), key(b(1, 3.6), run), key(b(2, 0.4), run),
  ...cut(b(2, 1), 'sweepWind', 'sweepEnd', 0.18), key(b(2, 1.6), 'tuck', 'out'), key(b(2, 2.3), 'tuck'), key(b(2, 3), airIai), key(b(3, 0) - 0.07, airIai),
  key(b(3, 0) + 0.02, 'sweepEnd', 'snap'), key(b(3, 0.9), 'sweepEnd'), key(b(3, 1.4), run), key(b(3, 1.9), 'riseWind', 'out'), key(b(3, 3) - 0.09, 'riseWind'), key(b(3, 3) + 0.05, 'riseEnd', 'snap'), key(b(3, 3.7), 'riseEnd'),
  key(b(4, 0) + 0.03, 'hurt', 'snap'), key(b(4, 1.2), 'hurt'), key(b(4, 2), 'skid', 'out'), key(b(4, 2.6), 'skid'), ...cut(b(4, 3.3), 'sweepWind', 'sweepEnd', 0.24), key(b(5, 0), 'sweepEnd'), key(b(5, 0.4), run), key(b(5, 1.5), run),
  ...meteorSteps.flatMap((m, i) => [key(m.t, { ...foxPoses.skid, armR: foxPoses.tuck.armR }, 'in'), key(m.t + 0.13, i % 2 ? 'riseEnd' : 'tuck', 'out')]),
  key(b(6, 3.6), 'chopWind'), key(b(7, 0), 'chopWind'), key(b(7, 1) - 0.08, { ...foxPoses.dive, armR: foxPoses.chopWind.armR, aimR: foxPoses.chopWind.aimR }), key(b(7, 1) + 0.05, 'chopEnd', 'snap'), key(b(7, 2), 'chopEnd'), key(b(7, 2.35), 'skid', 'out'),
  ...cut(b(7, 3), 'sweepWind', 'sweepEnd', 0.18), key(b(7, 3.8), 'sweepEnd'),
];

const bar = (bars: number, beat: number, pose: PoseName, sec = 0.28, ease?: '线性'): PerformanceBar => ({ start: b(bars, beat), dest: b(bars, beat) + sec, pose, ease });
const bars: PerformanceBar[] = [
  { start: -1, pose: '悬停' }, bar(0, 0.6, '蓄势', 0.4), bar(0, 2, '开盘', 0.12, '线性'), bar(0, 3, '指向'),
  bar(1, 0.5, '侧飞'), bar(1, 1.6, '连射', 0.16), bar(1, 3, '侧飞'), bar(2, 0, '指向', 0.2), bar(2, 1.4, '回拉', 0.2), bar(2, 2, '开盘', 0.12, '线性'),
  bar(2, 3.2, '侧身定杖', 0.2), bar(3, 1.1, '甩杖', 0.16), bar(3, 2, '贴地滑', 0.2), bar(3, 3.02, '后仰闪', 0.08, '线性'), bar(3, 3.6, '回拉', 0.14), bar(4, 0, '甩杖', 0.06, '线性'), bar(4, 0.9, '连射', 0.2),
  bar(4, 2.6, '升空', 0.3), bar(5, 0, '后仰闪', 0.08, '线性'), bar(5, 0.6, '升指', 0.3), bar(5, 2, '蓄势', 0.3), bar(5, 3, '开盘', 0.12, '线性'), bar(6, 0, '蓄势', 0.3), bar(6, 1, '开盘', 0.12, '线性'), bar(6, 2, '指向', 0.3), bar(6, 3.3, '回拉', 0.25),
  bar(7, 1, '后仰闪', 0.07, '线性'), bar(7, 2.05, '瞬移收', 0.14),
];

const land = landing(herAt, foxAt, 40);
const casts: Cast[] = [
  land('fireball', b(1, 0.4), { off: [2.6, 0.5], options: fast }), land('fireball', b(1, 1), { options: fast }), land('fireball', b(1, 1.5), { off: [-2.5, 1.5], options: fast, loud: false }),
  ...row(3, (i) => land('ice_spike', b(1, 2) + i * 0.09, { off: [-1.5 + i * 1.8, 1.4 - i * 0.9], options: fast, loud: i === 0 })),
  ...row(3, (i) => land('sword', b(1, 2.8) + i * 0.1, { off: [1.6 - i * 2, 1.2], options: fast, loud: i === 0 })),
  land('fireball', b(2, 0.2), { off: [-2.4, -1.4], options: fast }), land('ice_spike', b(2, 1), { options: fast }), land('lavaball', b(2, 1.5), { off: [2.2, -2.2], options: fast }), land('fireball', b(2, 2.1), { off: [2.4, 1.5, -1], options: fast }),
  land('razor_wind', b(3, 2.1), { off: [0.4, -0.4, 0.9], options: fast }), land('razor_wind', b(3, 2.3), { off: [-1.2, -1.6, 0.9], options: fast, loud: false }),
  ...row(4, (i) => land('ice_spike', b(4, 1.2) + i * 0.16, { off: [i % 2 ? 1.8 : -1.8, -1.2 - i * 0.4], options: fast, loud: i % 2 === 0 })),
  land('fireball', b(4, 2.6), { off: [2.4, 0.8], options: fast }),
  // 「真希望雨能下不停」：箭雨和流星。她一瞬移走就全停
  ...([
    { id: 'arrow_rain', sec: b(5, 0), target: [40, -124, groundY], seed: 11, loud: true }, { id: 'arrow_rain', sec: b(5, 2), target: [47, -118, groundY], seed: 12, loud: true }, { id: 'arrow_rain', sec: b(6, 0.5), target: [38, -119, groundY], seed: 13 },
    { id: 'meteor_shower', sec: b(4, 3.6), target: [42, -122, groundY], seed: 21, loud: true }, { id: 'meteor_shower', sec: b(5, 1.6), target: [36, -128, groundY], seed: 22, loud: true }, { id: 'meteor_shower', sec: b(5, 3.2), target: [49, -114, groundY], seed: 23 },
    ...row(5, (i) => land('lavaball', b(5, 0.9) + i * 0.38, { off: [i % 2 ? 2.8 : -2.4, 1.6, -1], options: fast, loud: i % 2 === 0 })),
  ] as Cast[]).map((c) => ({ ...c, end: b(8, 1.4) })),
];

const blows: Blow[] = [
  { t: b(3, 0), who: 'both', kind: 'clash', strength: 1.6 },
  { t: b(3, 3), who: 'her', kind: 'hurt', strength: 1.5 },
  { t: b(4, 0), who: 'fox', kind: 'hurt', strength: 1.7 },
  { t: b(5, 0), who: 'her', kind: 'hurt', strength: 0.9 },
  { t: b(7, 1), who: 'her', kind: 'hurt', strength: 2.2 },
];
/** 路上劈开的法术：火星从刀口炸开 */
const parried = [b(1, 1), b(1, 3), b(2, 1)];
const cutArc = crescent(foxAt, herAt), throwWave = wave(foxAt, herAt);

export const clash: Act = {
  name: '交手', from: starts.clash, to: starts.dual,
  fox: {
    at: foxAt, poses,
    faces: [{ t: 0, face: 'focus' }, { t: b(3, 0), face: 'fierce' }, { t: b(4, 0), face: 'hurt' }, { t: b(4, 2), face: 'fierce' }, { t: b(7, 3), face: 'puzzled' }],
    gear: (t) => ({ hold: t < b(0, 3) || (t >= b(2, 2.2) && t < b(3, 0) - 0.03) ? 'none' : 'R', weapon: 'dual', sheaths: true }),
    eyesOn: [[b(3, 2.6), b(5, 0)], [b(7, 2), b(8)]],
    trails: [b(1, 1), b(1, 3), b(2, 1), b(3, 0), b(3, 3), b(4, 3.3), b(7, 1), b(7, 3)].map((t) => swing(t)),
    ghosts: [{ span: [0, b(8)], tint: '#d9b8ff' }],
  },
  her: { at: herAt, bars, cuts: [vanishSec + 0.02], gone: [[vanishSec, b(8) + 0.01]] },
  shots: [
    { name: '1-01', from: 0, cam: spline([
      [0, cam([45.3, -33.2, 9.9], [43.6, -37, 9.3], 62)], [0.75, cam([44.6, -38, 10.6], [43.5, -60, 11.4], 60)], [1.35, cam([43.7, -62, 11.6], [43.5, -96, 10.4], 60)], [1.85, cam([43.9, -84, 11.4], [43.4, -108, 9.6], 58)],
      [2.3, cam([45, -98.6, 11], [42.4, -122, 8.6], 56)], [b(1) + 0.05, cam([46.4, -101.4, 10.9], [41, -132, 7.8], 54)],
    ]) },
    { name: '1-02甲', from: b(1), cam: (t) => { const f = followed(foxAt, t, 0.18), her = herAt(t); return cam(behind(f, her, 3.5, 1.5, 0.95), add(mix(f, her, 0.26), 0, 0, 1.15), 62, 3 * Math.sin(t * 5)); } },
    { name: '1-02乙', from: b(2), cam: (t) => { const f = followed(foxAt, t, 0.2), her = herAt(t), [d, r] = axes(f, her), k = progress(t, b(2), b(2, 2.2)); return cam([f[0] + d[0] * (3.9 - 0.7 * k) + r[0] * 1.5, f[1] + d[1] * (3.9 - 0.7 * k) + r[1] * 1.5, f[2] + 0.55], add(f, 0, 0, 1.15), 60, -5); } },
    { name: '1-02丙', from: b(2, 2.2), cam: (t) => { const her = followed(herAt, t, 0.3), f = followed(foxAt, t, 0.16); return cam(behind(her, f, 3.4, -1.5, 1.5), add(mix(f, her, 0.06), 0, 0, 1.2), lerp(38, 46, progress(t, b(2), b(3)))); } },
    { name: '1-03甲', from: b(3) - 0.16, cam: (t) => { const f = foxAt(b(3)), her = herAt(b(3)), k = progress(t, b(3), b(3, 2.4)), c = mix(mix(f, her, 0.5), mix(foxAt(t), herAt(t), 0.5), smoothstep01(k)), [, r] = axes(f, her); return cam([c[0] - r[0] * 4.2 + 1.2, c[1] - r[1] * 4.2, c[2] + 0.9], add(c, 0, 0, 1.2), 46, -4); } },
    { name: '1-03乙', from: b(3, 2.4), cam: (t) => { const f = followed(foxAt, t, 0.12), her = followed(herAt, t, 0.12), c = mix(f, her, 0.5); return cam([c[0] + 1.4, c[1] - 4.6, groundY + 0.5], add(c, 0, 0, 1.5), 52, 5); } },
    { name: '1-03丙', from: b(4) - 0.05, cam: (t) => { const f = followed(foxAt, t, 0.16), her = herAt(t), k = progress(t, b(4), b(5)); return cam(behind(f, her, 3.3 - 0.5 * k, 1.9 - 3 * smoothstep01(k), 0.75), add(mix(f, her, 0.24), 0, 0, 1.15 + 0.5 * k), 58, -5 + 8 * k); } },
    { name: '1-04甲', from: b(5), cam: (t) => { const f = followed(foxAt, t, 0.3), her = herAt(t); return cam(behind(f, her, 5.4, -1.6, 0.35 - Math.max(0, f[2] - groundY) * 0.35), add(mix(f, her, 0.5), 0, 0, 1.6), 72, -5); } },
    { name: '1-04乙', from: b(6), cam: (t) => { const f = followed(foxAt, t, 0.2), her = herAt(t), k = progress(t, b(6), b(7)); return cam(add(mix(f, her, 0.4 - 0.3 * k), 4.2, 3.4, 4.6 - 3.4 * k), add(f, 0, 0, 0.9), 62, 6); } },
    { name: '1-05甲', from: b(7) - 0.1, cam: (t) => { const f = followed(foxAt, t, 0.1); return cam([f[0] + 3.3, f[1] - 2.6, Math.max(groundY + 1, f[2] - 1.7)], add(f, 0, 0.4, 0.5), 66, 10); } },
    { name: '1-05乙', from: b(7, 1.55), cam: (t) => { const k = easeOutCubic(progress(t, b(7, 1.55), b(8))); return cam([46.5 + 0.7 * k, -115.9 - 0.4 * k, groundY + 0.6], [43.5, -112.8, groundY + 1.1], 56, -3); } },
  ],
  casts, blows,
  stops: [[b(3, 0), 0.08], [b(3, 3), 0.07], [b(4, 0), 0.08], [b(7, 1), 0.09]],
  pillars: [
    { at: [36.5, -112, groundY], riseAt: b(3, 3.6), breakAt: b(4, 3), breakDir: [-0.8, -0.6, 0], style: 'slice', seed: 1 },
    { at: [50, -110, groundY], riseAt: b(4, 0), breakAt: b(5, 0), breakDir: [0.7, 0.7, 0], style: 'burst', seed: 2 },
    { at: [44, -120, groundY], riseAt: b(4, 0.4), breakAt: b(7, 2), breakDir: [0, -1, 0], style: 'topple', seed: 3 },
  ],
  health: [[b(3, 3), 0.93], [b(5, 0), 0.89], [b(7, 1), toDual.health]],
  bursts: [
    ...parried.map((t, i) => planHitBurst({ kind: 'clash', at: chest(mix(foxAt(t), herAt(t), 0.08), 1.2), sec: t, strength: 1.3, dir: norm(velocity(foxAt, t)), ground: groundY, seed: 300 + i, flash: 0.8 })),
    // 踩碎的流星：脚下崩开一把石屑（火星代替）
    ...meteorSteps.map((m, i) => planHitBurst({ kind: 'clash', at: [m.p[0], m.p[1], m.p[2] + groundY - 0.4], sec: m.t + 0.03, strength: 1.2, dir: [0, 0, -1], seed: 700 + i, flash: 0.5 })),
    planHitBurst({ kind: 'impact', at: [43.5, -112.8, groundY + 0.1], sec: b(7, 2), strength: 2.4, ground: groundY, seed: 77, invert: false, cracks: false, flash: 0.5 }),
  ],
  arts: [cutArc(b(3, 0), 0.1, 2.6, purple), cutArc(b(3, 3), 1.15, 2.9, purple), throwWave(b(4, 3.3), b(5, 0)), cutArc(b(7, 1), -1.3, 3.2, purple), cutArc(b(7, 3), 0.15, 2.8, purple)],
  gusts: [{ sec: b(7, 2), at: [43.5, -112.8, groundY], radius: 16, power: 1, kind: 'ring' }],
  sounds: [
    ...parried.flatMap((t) => parryHit(t, { strength: 0.6, gainDb: -7 })), ...dashWhoosh(b(0, 2), { gainDb: -8 }),
    ...clashHit(b(3, 0), { gainDb: -4 }), ...bladeHitHeavy(b(3, 3), { gainDb: -4 }), ...bladeHit(b(4, 0), { gainDb: -4 }), ...swingWhoosh(b(4, 3.3), { heavy: true, gainDb: -6 }), ...bladeHit(b(5, 0), { gainDb: -5 }),
    ...meteorSteps.flatMap((m, i) => jumpLanding(m.t, { strength: 0.55, gainDb: -7, prefix: `踩流星${i}` })),
    ...bladeHitHeavy(b(7, 1), { gainDb: -3 }), ...groundQuake(b(7, 2), { gainDb: -4 }), ...swingWhoosh(b(7, 3), { heavy: true, gainDb: -6 }),
    { asset: '音效/诡厄巫法/goety.apostle_teleport.1', 在: { sec: vanishSec }, peakDb: -13, name: '瞬移走' },
  ],
};
