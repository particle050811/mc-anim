// 抽刀（10:1～11:2.8）：酒狐带着火滑停，扯下白狐面具甩掉，从撑开的裂缝里抽出第二把刀；她在那头朝天召了三颗陨石，头一颗到跟前正好被往上一挑从当中劈开，人从两半中间冲出去。
// 前一镜在酒狐脸前（现成的小样，动作、光、声音在 双刀-抽刀.ts），她那边只看得见照到脸上的橙光，一刻比一刻亮。刀要往上挑的时候反打：从酒狐左后方往东看，陨石、她、她头顶悬着的那颗都在一条线上。
// 后两颗和悬着的那颗推上天、出了画面就交给「六柱」：它的三颗从那一刻、那个位置接着往下砸（relay，两边对不对得上有测试）。第四根柱子前头埋的龙卷，点着也归它。
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, lerp, lerpV } from '@engine/core/数学.ts';
import type { FxLight } from '@库/特效/动态光.tsx';
import { stance, type HerKey } from '../../../角色/亚波伦招式.ts';
import type { FireRock } from '../../../特效/火陨石项.ts';
import { arcDrive, flyingArc, type FlyingArc } from '../../../特效/刀气项.ts';
import { Lamp } from '../../../特效/逐帧件.ts';
import { headingOf } from '../轨.ts';
import { add, cam, key, progress, spline } from './小工具.ts';
import { b, drawSpot, onGround, perch, starts } from './交接.ts';
import { drawBlade, slowBeats, type DrawBeats } from './双刀-抽刀.ts';
import { dualPoses } from './双刀-招式.ts';
import type { Act, SceneSound } from './类型.ts';

const spot = onGround(drawSpot), late = Object.fromEntries(Object.entries(slowBeats).map(([k, v]) => [k, v + 1])) as Record<keyof typeof slowBeats, number>;
/** 比小样晚一拍；抽到头先提住，裂缝合上、第二把鞘落到腰上，再往上一挑，顺势就冲出去 */
const beats: DrawBeats = { ...late, shut: 5.06, flick: 5.77, spread: 5.9, sink: 5.99 };
const reverse = b(11, 1.22);
/** 面朝 perch：她在那边攒陨石、埋龙卷 */
export const scene = drawBlade({ at: spot, heading: headingOf(perch[0] - spot[0], perch[1] - spot[1]), bar: 10, beats, aside: reverse });
const { act, when, way } = scene, { fox } = act, flying = fox.at(starts.ring), put = (p: V3): V3 => add(spot, ...way(p));
/** 抽刀 → 六柱（11:2.8）：酒狐已经平飞出去，照起冲那一下的劲算的 */
export const toRing = { t: starts.ring, fox: add(flying, 0, 0, -onGround([0, 0, 0])[2]), her: perch } as const;

/** 几下的时刻：朝天连召三颗、头一颗压过来、按地埋龙卷、头顶悬起一颗、往上一挑劈开、推第二颗、推第三颗；reverse 反打切在第二把鞘刚落定、还亮着，陨石压到跟前十几帧再劈 */
export const cue = {
  call: [b(10, 1.7), b(10, 2.1), b(10, 2.5)], send: b(10, 2.9), bury: b(10, 3.7), hang: b(11, 0.3), split: b(10, beats.flick), pushA: b(11, 1.85), pushB: b(11, 2.35),
  reverse,
} as const;

// ── 陨石 ──
/** 天上悬着等的三处、压在她头顶那颗、按地埋龙卷的地方（同 六柱-走位.ts 的 twisterSpot，它引着这个文件，不能反过来引） */
const sky = { a: add(perch, -2, 9, 11), b: add(perch, -1, -8.5, 10), c: add(perch, 2, 7, 12.2), hang: add(perch, -1, 0, 7.6) } as const;
export const buried: V3 = [60.1, -137.1, 0];
/** 悬着轻轻晃，go 起越飞越快，land 那一刻到 to；中间往上拱 arc 格 */
const flight = (from: V3, to: V3, go: number, land: number, arc: number, seed: number) => (t: number): V3 => {
  const x = t <= go ? 0 : clamp01((t - go) / (land - go)), u = (x * x * 1.12) / (x + 0.12), sway = 1 - Math.min(1, x * 6), p = lerpV(onGround(from), to, u);
  return [p[0] + 0.25 * sway * Math.sin(1.7 * t + seed), p[1] + 0.25 * sway * Math.cos(1.3 * t + seed), p[2] + 0.3 * sway * Math.sin(2.1 * t + 2 * seed) + 4 * arc * u * (1 - u)];
};
/** 反打以前镜头里看不见，早一点在场只是让火先长出来 */
const lit = cue.reverse - 0.3;
const splitAt = put([0.1, 2.9, 1.8]);
/** 不带那团金星芒：正好盖在人身上 */
const first: FireRock = { from: lit, to: cue.split + 1.2, at: flight(sky.a, splitAt, cue.send, cue.split, 1.5, 1), size: 1.8, seed: 5, cutAt: cue.split, cutDir: [0, 0, 1], quiet: true };
/** 交给「六柱」的三颗：几时出手、几时到哪（离地几格）、多大，后三样照它那三颗开头的样子。到的时候都已经飞出画面 */
export const relay = [
  { go: cue.pushA, land: starts.ring - 10.92 / 60, from: sky.b, to: [33.43, -119.4, 13.4] as V3, size: 1.9, seed: 41 },
  { go: cue.pushB, land: starts.ring - 0.12 / 60, from: sky.c, to: [44.4, -123.99, 13.4] as V3, size: 2.1, seed: 42 },
  { go: b(11, 2.05), land: starts.ring - 8 / 60, from: sky.hang, to: [51, -126, 14] as V3, size: 2.3, seed: 43 },
] as const;
const rising: readonly FireRock[] = relay.map(({ go, land, from, to, size, seed }) => ({ from: lit, to: land, at: flight(from, onGround(to), go, land, 0, seed), size, seed }));

/** 往上一挑带出去的那道立着的刀气：陨石就是顺着它裂开的 */
const upcut: FlyingArc = { sec: cue.split - 3 / 60, hit: cue.split + 4 / 60, from: put([0.05, 0.7, 1.5]), to: put([0.1, 5, 1.9]), roll: 84, radius: 2, past: 2.4, seed: 63 };

// ── 她 ──
/** 左手一直往上托着头顶那颗，右手拿杖推别的 */
const holding = { left: [-0.42, 0.2, 1.78] as V3, elbowL: [-1, 0.1, -0.3] as V3 };
const patting = stance({ torso: { bend: 46, turn: 20 }, hip: 8, look: [0, 16], hand: [0.52, 0.16, 1.1], axis: [0.4, 0.1, 0.9], left: [-0.2, 0.62, 0.5], elbowL: [-0.9, 0, 0.2], legs: [52, 96, 6, 82], shift: [0, 0.04, -0.34], wings: 'raised' });
const lifting = stance({ torso: { bend: -10 }, look: [0, 16], hand: [0.5, 0.12, 1.2], axis: [0.36, 0.1, 0.92], ...holding, legs: [10, 26, -8, 22], wings: 'full' });
const pushWind = stance({ torso: { bend: -6, turn: 22 }, hip: 8, look: [0, 2], hand: [0.5, -0.1, 1.5], axis: [0.3, -0.5, 0.8], slide: 0.4, elbow: [0.9, -0.5, -0.5], ...holding, legs: [-8, 22, 16, 22], wings: 'raised' });
const pushEnd = stance({ torso: { bend: 8, turn: -24 }, hip: -8, look: [0, 0], hand: [0.2, 0.58, 1.28], axis: [-0.06, 0.98, 0.14], slide: 0.5, elbow: [0.9, 0, -0.5], ...holding, legs: [24, 26, -16, 18], wings: 'pushed' });
const herKeys: HerKey[] = [
  { t: b(10, 1.3), pose: 'castWind' },
  ...cue.call.flatMap((t): HerKey[] => [{ t: t - 0.06, pose: 'castWind' }, { t, pose: 'callHigh', ease: 'snap' }]),
  { t: cue.send - 0.1, pose: 'castWind' }, { t: cue.send, pose: 'castEnd', ease: 'snap' }, { t: cue.send + 0.12, pose: 'castEnd' },
  { t: cue.bury - 0.1, pose: 'dropWind' }, { t: cue.bury, pose: patting, ease: 'snap' }, { t: cue.bury + 0.2, pose: patting },
  { t: cue.hang, pose: lifting, ease: 'out' }, { t: cue.pushA - 0.2, pose: lifting }, { t: cue.pushA - 0.05, pose: pushWind }, { t: cue.pushA + 0.03, pose: pushEnd, ease: 'snap' }, { t: cue.pushA + 0.1, pose: pushEnd },
  { t: cue.pushB - 0.06, pose: pushWind }, { t: cue.pushB + 0.03, pose: pushEnd, ease: 'snap' }, { t: starts.ring - 0.02, pose: pushEnd },
];

// ── 光 ──
/** 那头的火光照到酒狐脸上：每召一颗往上跳一档，头一颗压过来以后越来越亮。从镜头背后、她那边高处照过来。distance 写大只为排得进灯池，照的还是近处 */
const heat = (t: number) => cue.call.reduce((sum, c) => sum + (t < c ? 0 : 2.6 + 4 * Math.exp(-(t - c) / 0.09)), 0) + 56 * progress(t, cue.send, cue.split) ** 1.6;
const glowLamp = put([0.75, 3, 2.1]);
const lights = (t: number): FxLight[] => [
  ...(act.lights?.(t) ?? []).map((x) => new Lamp(x.at, x.color, x.intensity, 60)),
  ...(t < cue.call[0]! || t >= cue.split ? [] : [new Lamp(glowLamp, '#ff8434', heat(t) * (1 + 0.1 * Math.sin(t * 43) + 0.07 * Math.sin(t * 71)), 60)]),
];

// ── 机位 ──
/** 反打：酒狐在当中偏右，她在正中的远处。镜头差不多站在他正后方、高过他的头：劈开的两半从两边过去，谁都不从他和镜头之间穿。人冲出去以后镜头跟着往前追 */
const behind = spline([
  [cue.reverse, cam(put([-0.6, -8.6, 2.2]), put([-0.42, 14, 1.8]), 23)],
  [when.dash, cam(put([-0.62, -9.2, 2.25]), put([-0.42, 14, 1.9]), 23)],
  [starts.ring, cam(put([-0.7, -1.6, 2.2]), put([-0.1, 24, 2.4]), 23)],
]);
const say = (asset: string, sec: number, peakDb: number, name: string, rate = 1): SceneSound => ({ asset: `音效/${asset}`, 在: { sec }, peakDb, name: `抽刀-${name}`, ...(rate === 1 ? {} : { 速率: rate }) });

export const draw: Act = {
  ...act, to: starts.ring,
  fox: {
    ...fox, poses: [...fox.poses, key(when.dash + 0.08, dualPoses.glide, 'out')],
    trails: [{ hand: 'L', from: cue.split - 0.05, to: cue.split + 0.1, color: '#46b4ff' }],
  },
  her: { at: () => onGround(perch), bars: [{ start: starts.draw, dest: starts.draw + 0.02, pose: '站立' }], moves: herKeys, faces: [{ t: b(10, 1.2), face: 'glare', sec: 0.1 }, { t: cue.bury, face: 'smirk', sec: 0.12 }] },
  shots: [act.shots[0]!, { name: '抽刀-反打', from: cue.reverse, cam: behind }],
  rocks: [first, ...rising],
  lights,
  arts: [arcDrive(upcut)], ribbons: (t) => [...(act.ribbons?.(t) ?? []), ...flyingArc(upcut, t)],
  marks: [...(act.marks ?? []), { sec: cue.bury, at: onGround(buried), kind: 'scorch', size: 1.7, hold: b(12, 2.4) - cue.bury, seed: 62 }],
  impacts: [...(act.impacts ?? []), { sec: cue.split, strength: 0.016, durationSec: 0.35 }],
  shocks: [...(act.shocks ?? []), { at: splitAt, sec: cue.split, radius: 3.4, strength: 0.9, rim: 0.2, rimColor: [1, 0.6, 0.3], maxScreen: 0.7 }],
  sounds: [...(act.sounds ?? []), ...cue.call.map((t, i) => say('诡厄巫法/goety.hell_blast_impact.1', t, -24 + 1.5 * i, `远处召陨石${i + 1}`, 0.7)), say('block.amethyst_block.hit.1', scene.sheathed, -13, '第二把鞘落到腰上', 0.8), say('block.fire.extinguish', b(10, 1.35), -21, '身上的火灭了', 0.9), say('诡厄巫法/goety.fire_projectile_fly.1', cue.pushA, -20, '推出去第二颗', 0.8), say('诡厄巫法/goety.fire_projectile_fly.1', cue.pushB, -18, '推出去第三颗', 0.75)],
  // 冲出去以后镜头离得远，满功率的电会把人糊成一团
  dim: scene.hush, spark: (t) => scene.spark(t) * lerp(1, 0.3, progress(t, when.dash, when.dash + 0.12)),
};
