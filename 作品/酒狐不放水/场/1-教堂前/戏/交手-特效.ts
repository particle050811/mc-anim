// 交手这一段的法术和特效：每一下打在哪、法术、陨石、刀迹、斩线、烟尘、地痕、灯。时刻和位置取自 交手-走位.ts。纯数据、纯函数；飞剑、骷髅头这些要用贴图的画在 交手-画面.tsx。
// 轻重：斩线、满屏星芒只给打烂柱子和天上那一刀，别的用刀迹和火星（主 Agent 定：全片最炸的留给双刀那段）。
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, lerpV, mulberry32 } from '@engine/core/数学.ts';
import type { FxLight } from '@库/特效/动态光.tsx';
import type { Shock } from '@库/特效/冲击扭曲状态.ts';
import { Glow } from '@库/特效/光片项.ts';
import type { GlowItem } from '@库/特效/命中火花状态.ts';
import { planHitBurst, type HitBurstOptions } from '@库/特效/打中计划.ts';
import type { SwordArt } from '@库/特效/拔刀剑剑技/剑技.ts';
import { dustColumn, dustJet, dustRing, Puff } from '@库/特效/烟尘计划.ts';
import type { GroundMark } from '../../../特效/地痕项.ts';
import type { FireRock } from '../../../特效/火陨石项.ts';
import type { Gust } from '../../../特效/花瓣项.ts';
import type { Ribbon, RibbonLook } from '../../../特效/流光项.ts';
import { unhurtImpacts, type Unhurt } from '../../../特效/没伤项.ts';
import { cutArc, cutLine, dashStrands, hues, type Hue } from '../../../特效/斩光.ts';
import type { Pillar } from '../../../特效/柱群项.ts';
import type { Starburst } from '../../../特效/星芒项.ts';
import { lamps, white } from '../../../特效/颜色.ts';
import { b, onGround } from './交接.ts';
import { stabPoint } from './交手-动作.ts';
import { cue, fireAt, foxAt, herAt, pillarSpots, skullAt, skullFrom, stepSpots } from './交手-走位.ts';
import { add, chest, fast, groundY, landing, norm, progress, row, swing } from './小工具.ts';
import type { Blow, Cast, Trail } from './类型.ts';

const g = groundY;
/** 每帧现造的流光带、灯用这两个类，不写对象字面量：渲染页的 V8 开着自检，同一处字面量的数字一会儿整数一会儿小数，页面会当场崩（来由见 库/特效/光片项.ts，光片用那里的 Glow） */
export class Band implements Ribbon {
  path: readonly V3[];
  width: number | readonly number[];
  look: RibbonLook;
  core: Hue['core'];
  body: Hue['body'];
  edge: Hue['edge'];
  alpha: number;
  seed: number;
  flow: number | undefined;
  spread: Ribbon['spread'];
  burn: number;
  constructor(path: readonly V3[], width: number | readonly number[], look: RibbonLook, hue: Hue, alpha: number, seed: number, flow?: number, spread?: Ribbon['spread'], burn = 0) {
    this.path = path;
    this.width = width;
    this.look = look;
    this.core = hue.core;
    this.body = hue.body;
    this.edge = hue.edge;
    this.alpha = alpha;
    this.seed = seed;
    this.flow = flow;
    this.spread = spread;
    this.burn = burn;
  }
}
class Lamp implements FxLight {
  at: V3;
  color: string;
  intensity: number;
  distance: number;
  constructor(at: V3, color: string, intensity: number, distance: number) {
    this.at = at;
    this.color = color;
    this.intensity = intensity;
    this.distance = distance;
  }
}
/** 每一下打在场景里哪一点：照骨骼正解量过的刀口位置 */
export const contact = {
  split: fireAt(cue.split),
  flickA: add(foxAt(cue.flickA), -1.41, 0.56, 1.43), flickB: add(foxAt(cue.flickB), -0.07, 1.67, 1.05),
  bat: skullAt(cue.bat), skullBack: skullAt(cue.skullBack),
  iai: add(herAt(cue.iai), 0.34, 0.1, 1.32), poke: add(herAt(cue.poke), 0.4, -0.44, 1),
  stabs: cue.stabs.map((t, i) => stabPoint(i)(t)),
  backCut: add(herAt(cue.backCut), -0.18, -0.3, 0.98), blast: add(foxAt(cue.blast), 0.3, -0.1, 1),
  clang: add(herAt(cue.clang), -0.05, -0.08, 1.95), skyCut: add(herAt(cue.skyCut), 0, 0.2, 1.3),
} as const;

/** 抡刀挡下来的几支箭。六支：自动打中的火星按次序发种子，「当」那一下自己画、不占次序，这里补一支，后面几段的火星才不换样子 */
const arrowsBlocked = row(6, (i) => cue.ascend + 0.06 + i * 0.053);
export const blows: readonly Blow[] = [
  { t: cue.flickA, who: 'fox', kind: 'clash', strength: 0.7, at: contact.flickA }, { t: cue.flickB, who: 'fox', kind: 'clash', strength: 0.7, at: contact.flickB },
  { t: cue.bat, who: 'fox', kind: 'clash', strength: 1.2, at: contact.bat },
  { t: cue.iai, who: 'both', kind: 'clash', strength: 1.9, at: contact.iai }, { t: cue.poke, who: 'both', kind: 'clash', strength: 1, at: contact.poke },
  ...cue.stabs.map((t, i): Blow => ({ t, who: 'fox', kind: 'clash', strength: 0.85 + 0.12 * i, at: contact.stabs[i] })),
  { t: cue.backCut, who: 'her', kind: 'hurt', strength: 1.6, at: contact.backCut }, { t: cue.blast, who: 'fox', kind: 'hurt', strength: 1.7, at: contact.blast },
  { t: cue.clang, who: 'her', kind: 'clash', strength: 1.45, at: contact.clang, plain: true },
  ...arrowsBlocked.map((t, i): Blow => ({ t, who: 'fox', kind: 'clash', strength: 0.32, at: add(foxAt(t), 0.75 + 0.2 * (i % 2), (i % 3) * 0.5 - 0.5, 1.75) })),
  { t: cue.skyCut, who: 'her', kind: 'hurt', strength: 2.6, at: contact.skyCut, plain: true },
];

/** 砍在护甲上那一下没伤着：一股灰白的烟往她背后喷，没有金火星。画在 交手-画面.tsx */
export const unhurt: readonly Unhurt[] = [{ sec: cue.clang, at: contact.clang, dir: [0.5, 1, 0.15], power: 1.8, seed: 31 }];
export const impacts = unhurtImpacts(unhurt);

// ── 陨石 ──
/** 斜着砸下来、t 那一刻正好经过 p */
const falling = (t: number, p: V3, v: V3) => (s: number): V3 => [p[0] + v[0] * (s - t), p[1] + v[1] * (s - t), p[2] + v[2] * (s - t)];
/** 跟着大火球一起来的两颗小的，砸在酒狐两边 */
const escorts = [{ t: cue.split - 0.24, spot: [54.2, -149.6, g] as V3, size: 0.95, seed: 11 }, { t: cue.split - 0.1, spot: [61.6, -146.4, g] as V3, size: 0.8, seed: 12 }];
/** 雨里砸到地上的：几时、落在哪、多大 */
const hail = [
  { t: 10.86, spot: [9.6, -121.8, g] as V3, size: 1.5 }, { t: 10.95, spot: [14.6, -113.6, g] as V3, size: 1.8 }, { t: 11.03, spot: [7.4, -112.4, g] as V3, size: 1.2 }, { t: 11.12, spot: [19.4, -127.6, g] as V3, size: 1.6 },
  { t: 11.24, spot: [13.4, -110.6, g] as V3, size: 1.4 }, { t: 11.36, spot: [27, -108.6, g] as V3, size: 1.9 }, { t: 11.52, spot: [21.6, -128, g] as V3, size: 1.5 }, { t: 11.7, spot: [38, -105.4, g] as V3, size: 1.7 }, { t: 11.9, spot: [32, -108.4, g] as V3, size: 1.8 }, { t: 12.2, spot: [49, -106, g] as V3, size: 1.6 },
].map((x, i) => ({ ...x, seed: 40 + i * 3 }));
const rain: V3 = [-11, 2.5, -31];
/** 半路切开的那颗小的：迎面飞来，挥刀那一刻正在她刀口上 */
const sliced = add(foxAt(cue.airCut), 1.15, 0.35, 1.05);
export const rocks: readonly FireRock[] = [
  { from: cue.fire, to: cue.split + 0.9, at: fireAt, size: 2.3, seed: 3, cutAt: cue.split, cutDir: [-0.25, 0.1, 1] },
  ...escorts.map((e): FireRock => ({ from: cue.fire + 0.05, to: e.t, at: falling(e.t, e.spot, [e.spot[0] > 58 ? 15 : 9, -44, -5.4]), size: e.size, seed: e.seed })),
  ...hail.map((h): FireRock => ({ from: h.t - 0.95, to: h.t, at: falling(h.t, h.spot, rain), size: h.size, seed: h.seed })),
  // 踩着往上的四颗：从北边高处来，火尾拖在她背后，不挡着人；脚一蹬就裂成两半往下掉
  ...stepSpots.map((p, i): FireRock => ({ from: cue.steps[i]! - 0.75, to: cue.steps[i]! + 1, at: falling(cue.steps[i]!, add(onGround(p), 0, 0, -0.82), [4, -13, -16]), size: 1.7, seed: 71 + i * 5, cutAt: cue.steps[i]! + 0.05, cutDir: [0.2, 0.1, -1] })),
  { from: cue.airCut - 0.5, to: cue.airCut + 0.8, at: falling(cue.airCut, sliced, [-17, -17, -7]), size: 1.15, seed: 95, cutAt: cue.airCut, cutDir: [0.2, -1, 0.15] },
];
/** 陨石砸地那一下 */
const landed = [...escorts, ...hail];
export const landedRocks: readonly { t: number; spot: V3; size: number; seed: number }[] = landed;

// ── 法术 ──
const land = landing(herAt, foxAt, 100);
/** 黑光束打在哪：打到四十格外，平着从北往南横扫，正从滑铲的酒狐头顶上过去。光束照原版不做深度测试，画面里压到人就是盖在人身上，所以一路都得比她高 */
export const beamEnd = cue.beam + 0.44;
export const beamTarget = (t: number): V3 => { const k = progress(t, cue.beam, beamEnd), her = herAt(t); return [her[0] + 40, her[1] + 13 - 42 * k, g - 0.4]; };
/** 追着打：落雷劈在酒狐刚让开的地方，尖牙从她右手边一路咬过去。land 按调用次序发种子，这两发、蓝火、下面 casts 里的先后别动 */
const chasers = [land('thunderbolt', cue.bolt, { at: [47.2, -124.4, g], end: cue.bolt + 0.14 }), land('biting', b(1, 2.1), { at: [49.4, -122.6, g], end: b(1, 2.9) })];
/** 酒狐脚后跟窜起来的一溜蓝火。预兆要在地上先烧 0.6 秒，那时候正看着柱子和链子，不能抢：火只在断柱那一镜里画（交手-画面.tsx），施法和声音还照这里 */
export const heelFires: readonly Cast[] = row(3, (i) => land('ghost_fire', cue.pillarA - 0.1 + i * 0.07, { at: [11.4 - i * 1.8, -124.3 - i * 0.8, g], loud: i === 0 }));
export const casts: readonly Cast[] = [
  ...chasers,
  // 从烟里横扫出来的黑光束：起点要跟着杖尖走、一路扫过去，画在 交手-画面.tsx，这里只留施法和声音
  { id: 'corruption', sec: cue.beam, target: beamTarget(cue.beam), seed: 171, end: cue.beam + 0.012, loud: true },
  // 抡杖带出来的风刃：原版那样子是一溜白像素团，画成月牙在下面 razorWind，这里只留声音
  { id: 'razor_wind', sec: cue.sweep, target: [24, -118.8, g], seed: 178, end: cue.sweep + 0.012, loud: true },
  // 杖一拄，地皮掀着往外翻；柱子从里头顶出来。翻起来的石块画到切镜为止，下一镜的镜头就在这条路上，会挡住她半身
  { id: 'quaking', sec: cue.stomp, target: [1.6, -118, g], seed: 185, end: cue.linked, loud: true },
  // 酒狐去砍柱子，她追着打：脚后跟窜起一溜蓝火，红电抽在刚蹬开的地方，都慢一步
  ...heelFires.map((c): Cast => ({ ...c, end: c.sec + 0.012 })), land('killing', cue.pillarB - 0.1, { at: [4.9, -124.6, g], end: cue.pillarB }),
  // 雨
  ...row(3, (i) => land('arrow_rain', cue.ascend + 0.08 + i * 0.16, { off: [2.5, (i - 1) * 2.2], loud: i === 0 })),
  land('thunderbolt', cue.steps[0] + 0.09, { off: [-1.6, 1.4, -0.8], end: cue.steps[1] }), { id: 'shocking', sec: cue.steps[2] - 0.12, target: add(foxAt(cue.steps[2]), 0, 0, -0.4), seed: 196, end: cue.steps[3] - 0.03, track: true, loud: true },
];

// ── 刀 ──
const blade = swing(0).color;
export const trails: readonly Trail[] = [
  swing(cue.split), swing(cue.flickA), swing(cue.flickB), { ...swing(cue.bat), from: cue.bat - 0.15 }, { ...swing(cue.iai), from: cue.iai - 0.045 }, swing(cue.swallow), { ...swing(cue.poke), from: cue.poke - 0.06, to: cue.poke + 0.03 },
  ...cue.stabs.map((t): Trail => ({ hand: 'R', from: t - 0.07, to: t, color: blade })), swing(cue.backCut), { ...swing(cue.clang), to: cue.clang + 0.02 },
  swing(cue.pillarA), swing(cue.waves[0]), swing(cue.waves[1]), { hand: 'R', from: cue.pillarC + 0.26, to: cue.leap - 0.16, color: blade }, swing(cue.airCut), { ...swing(cue.skyCut), from: cue.skyCut - 0.14 }, swing(cue.hollow),
];
/** 十字刀气：一横一竖两道月牙追着飞，擦过她身边，打在她身后那根柱子上 */
const waveFrom = (t: number) => chest(foxAt(t), 1.25), target = chest(onGround(pillarSpots.c), 1.5);
const wave = (t: number, roll: number): SwordArt => {
  const from = waveFrom(t), d: V3 = [target[0] - from[0], target[1] - from[1], target[2] - from[2]], start = cue.waves[1] + 0.02;
  // 先挑出去的那道慢一点，让后一道追上，叠成十字一起到
  return { kind: 'drive', drive: { sec: t + 0.02, from, dir: norm(d), roll, speed: Math.hypot(...d) / (cue.pillarC - Math.min(start, t + 0.02)), radius: 2.5, lifeSec: cue.pillarC - t + 0.05, color: white, intensity: 1.3 } };
};
export const arts: readonly SwordArt[] = [wave(cue.waves[0], -62), wave(cue.waves[1], 28)];

/** 刀气迎面看过来是一道横在路上的弯月：剑技自带的月牙是平躺着飞的，正对着看只剩一条线，另画一道立着的 */
const flyingArc = (t0: number, rollDeg: number, t: number): Ribbon[] => {
  if (t <= t0 || t >= cue.pillarC + 0.02) return [];
  const from = waveFrom(cue.waves[0]), k = progress(t, t0, cue.pillarC), at = lerpV(from, target, k), d = norm([target[0] - from[0], target[1] - from[1], target[2] - from[2]]), a = (rollDeg * Math.PI) / 180;
  const flat = norm([d[1], -d[0], 0]), side: V3 = [flat[0] * Math.cos(a), flat[1] * Math.cos(a), Math.sin(a)], grow = Math.min(1, (t - t0) / 0.05), points = row(17, (i) => (i / 8 - 1) * 1.15);
  return [new Band(points.map((x) => add(at, side[0] * 2.3 * grow * Math.sin(x) - d[0] * 1.5 * (1 - Math.cos(x)), side[1] * 2.3 * grow * Math.sin(x) - d[1] * 1.5 * (1 - Math.cos(x)), side[2] * 2.3 * grow * Math.sin(x))), points.map((x) => 0.26 * Math.cos(x * 1.25) ** 0.7 + 0.01), 'blade', hues.white, 1, Math.round(t0 * 60), 14)];
};

/** 光顺着三条链子灌到她身上：刀砍上去那一刻一道，酒狐顺着链子看过去的时候再来一道。两头照链子的两头（特效/柱群.tsx、场景.tsx） */
const feed = (pillars: readonly Pillar[], t: number): Ribbon[] => [cue.clang, cue.realize + 0.02].flatMap((from, n) => {
  const u = progress(t, from, from + 0.3);
  if (u <= 0 || u >= 1) return [];
  const her = chest(herAt(from), 1);
  return pillars.map((p, i): Ribbon => { const out = chest(p.at, 1.56), head = Math.min(1, u * 2.4), tail = Math.max(0, head - 0.55); return new Band([lerpV(out, her, tail), lerpV(out, her, (tail + head) / 2), lerpV(out, her, head)], 0.1, 'comet', hues.purple, 0.8 * (1 - u ** 3), 300 + 10 * n + i); });
});
const windHue: Hue = { core: [1, 0.95, 0.95], body: [1, 0.42, 0.42], edge: [0.55, 0.05, 0.16] };
/** 抡杖带出来的三道风刃：贴着地往东飞，酒狐正从上面翻过去 */
const razorWind = (t: number): Ribbon[] => row(3, (i): Ribbon | null => {
  const born = cue.sweep - 0.01 + i * 0.035, age = t - born, life = 0.42;
  if (age <= 0.012 || age > life) return null;
  const her = herAt(cue.sweep), ahead = 0.7 + 27 * age, radius = 1.5 + 2.6 * age, z = g + 0.35 + 0.42 * i, tilt = [0.16, -0.12, 0.08][i]!;
  return new Band(row(15, (k) => { const a = (k / 14 - 0.5) * 2.3; return [her[0] + ahead - radius * (1 - Math.cos(a)), her[1] + radius * Math.sin(a), z + tilt * radius * Math.sin(a)] as V3; }), row(15, (k) => 0.2 * Math.cos((k / 14 - 0.5) * 2.9) ** 0.7 + 0.01), 'blade', windHue, 0.95 * (1 - age / life) ** 0.8, 360 + i, 9, [1, 0, 0.25]);
}).filter((r): r is Ribbon => r !== null);
/** 地上卷起来的土色 */
const dusty: Hue = { core: [1, 0.93, 0.88], body: [0.8, 0.62, 0.6], edge: [0.42, 0.26, 0.32] };
/** 砸到地上推开的一圈：贴着地，越跑越远越淡 */
const groundRing = (t: number): Ribbon[] => {
  const age = t - cue.crash;
  if (age <= 0 || age > 0.42) return [];
  return [0, 1].map((k): Ribbon => { const u = Math.max(0, age - k * 0.05) / 0.42, r = 0.6 + (k ? 6.4 : 9) * (1 - (1 - u) ** 2.6); return new Band(row(49, (i) => { const a = (i / 48) * Math.PI * 2; return [43.5 + Math.cos(a) * r, -113.5 + Math.sin(a) * r, g + 0.12] as V3; }), row(49, () => (0.5 - 0.3 * u) * (k ? 0.6 : 1)), 'wind', k ? hues.blue : dusty, (k ? 0.9 : 0.62) * (1 - u) ** 1.2, 340 + k); });
};
const pillarA = chest(onGround(pillarSpots.a), 1.25), pillarC = chest(onGround(pillarSpots.c), 1.5);
export const ribbonsOf = (pillars: readonly Pillar[]) => (t: number): readonly Ribbon[] => [
  ...razorWind(t), ...feed(pillars, t),
  // 一闪断柱、突刺：身后拖两缕细光，冷白和蓝。斩线、流光都不用紫：紫的是柱子和连着她的锁链，混在一起就看不出断的是哪条
  ...(t > cue.pillarA - 0.17 && t < cue.pillarA + 0.1 ? dashStrands({ at: foxAt, lag: 0.18, width: 0.15, alpha: 1 - clamp01((t - cue.pillarA) / 0.1) }, t) : []),
  ...(t > cue.pillarA + 0.25 && t < cue.pillarB + 0.1 ? dashStrands({ at: foxAt, lag: 0.16, width: 0.18, height: 1.2, alpha: 1 - clamp01((t - cue.pillarB - 0.02) / 0.09) }, t) : []),
  ...cutLine({ sec: cue.pillarA, at: pillarA, dir: [-0.86, -0.42, 0.28], reach: 7, width: 0.12, life: 0.42 }, t),
  ...cue.waves.flatMap((t0, i) => flyingArc(t0 + 0.02, [-62, 28][i]!, t)),
  ...cutLine({ sec: cue.pillarC, at: pillarC, dir: [0.1, 0.72, 0.7], reach: 3.4, width: 0.1, life: 0.2 }, t), ...cutLine({ sec: cue.pillarC + 0.015, at: pillarC, dir: [0.1, -0.8, 0.6], reach: 3.4, width: 0.1, life: 0.2, seed: 77 }, t),
  // 从天上往下砸：头顶拖一道光。等人掉开一截再画，不然缠在最高点那儿盖住脸
  ...(t > cue.skyCut - 0.1 && t < cue.crash ? dashStrands({ at: foxAt, lag: 0.2, cuts: [cue.skyCut - 0.14], width: 0.16, height: 1.3, alpha: 0.85 * (1 - 0.7 * progress(t, cue.skyCut, cue.crash)) }, t) : []),
  ...cutLine({ sec: cue.skyCut, at: contact.skyCut, dir: [0.06, -0.42, -0.9], reach: 18, width: 0.3, life: 0.55 }, t),
  ...cutArc({ sec: cue.skyCut + 0.02, center: add(contact.skyCut, 0, 0.9, 0.2), from: [0, 0.35, 1], axis: [1, 0, 0], sweepDeg: 200, radius: 3.1, linger: 0.34 }, t),
  ...cutArc({ sec: cue.hollow, center: chest(foxAt(cue.hollow), 0.95), from: [-1, 0.3, 0], axis: [0, 0, 1], sweepDeg: 210, radius: 2.5, width: 0.3 }, t).map((r) => ({ ...r, veil: { at: chest(foxAt(t), 1.25), radius: 0.8, keep: 0.12 } })),
  ...groundRing(t),
];
const burstSec = cue.skyCut + 0.052;
export const starbursts: readonly Starburst[] = [
  // 三根柱子三种样子：第一根只有一道干净的斩线，第二根炸一小团，第三根亮得盖住镜头冲过去那几帧
  { sec: cue.pillarB, at: chest(onGround(pillarSpots.b), 1.9), dir: [-0.38, 0.92, 0.1], strength: 0.38, seed: 22 }, { sec: cue.pillarC, at: pillarC, dir: [1, 0, 0.2], strength: 0.6, seed: 23 },
  // 最重那下：先定三帧剪影（交手-画面.tsx 的 impactFrame），火星、星芒再一起炸开
  { sec: burstSec, at: contact.skyCut, strength: 2, seed: 24 },
];
/** 砸地那种带一撮原版的白像素烟，离镜头近了像花屏；地上另有自己的尘土，这里去掉 */
const smokeless = (o: HitBurstOptions) => ({ ...planHitBurst(o), smoke: [] });
/** 不算打中的几下：骷髅头炸在她盾上、陨石砸地、半空切石头、砸地；加上晚三帧才炸的最重那下 */
export const bursts = [
  planHitBurst({ kind: 'blade', at: contact.skyCut, sec: burstSec, strength: 2.6, dir: norm([0, -1, 0.25]), ground: g, seed: 645, invert: false, cracks: false, debris: true, flash: 0.85 }),
  smokeless({ kind: 'shield', at: contact.skullBack, sec: cue.skullBack, strength: 1.7, dir: [-1, 0, 0.2], ground: g, seed: 601, invert: false, cracks: false }),
  ...landed.map((r) => smokeless({ kind: 'impact', at: add(r.spot, 0, 0, 0.35), sec: r.t, strength: 0.7 + 0.5 * r.size, dir: [0, 0, -1], ground: g, seed: 610 + r.seed, invert: false, cracks: false, flash: 0.7, light: { scale: 1.2, distance: 12 } })),
  smokeless({ kind: 'impact', at: [43.5, -113.9, g + 0.2], sec: cue.crash, strength: 2.4, dir: [0, 0, -1], ground: g, seed: 640, invert: false, cracks: false, flash: 0.5 }),
];
/** 刀砍在她头上那一下：一圈紫的荡开，看得出有东西挡着。maxScreen 都要给（这么大等于不封顶）：自动打中的冲击圈都带着它，有的给有的不给，冲击扭曲状态.ts 造透镜的字面量就会把渲染页撞崩 */
export const shocks: readonly Shock[] = [{ at: contact.clang, sec: cue.clang, radius: 2.6, strength: 1.1, rim: 0.9, rimColor: [0.62, 0.26, 1], maxScreen: 99.5 }, { at: contact.blast, sec: cue.blast, radius: 3.4, strength: 1.2, rim: 0.35, maxScreen: 99.5 }, { at: [43.5, -113.9, g + 0.3], sec: cue.crash, radius: 4.6, strength: 1.3, rim: 0.16, maxScreen: 99.5 }];

// ── 烟尘、花瓣、地痕 ──
const grit = [0.42, 0.33, 0.36] as const, soot = [0.2, 0.1, 0.27] as const;
/** 脚在地上蹭：from 到 to 一路往后扬 */
const scuff = (at: (t: number) => V3, from: number, to: number, dir: V3, seed: number, size = 0.32) => row(Math.max(1, Math.round((to - from) / 0.035)), (i) => { const t = from + i * 0.035; return dustJet({ sec: t, at: add(at(t), 0, 0, 0.08), dir, speed: 4.5, count: 3, cone: 0.5, size, life: 0.55, color: grit, floor: g, seed: seed + i, alpha: 0.42 }); }).flat();
const back = (dx: number, dy: number, up = 0.45): V3 => norm([dx, dy, up]);
/** 化成一团黑紫的烟没了：她头朝南躺着，从脚往头一截一截散开，最后剩一张笑着的脸；接着一刀横扫，把这团烟从东往西扫开。
 *  镜头贴得近，场景里那份烟在 2.4 格以内是淡掉的，这份由 交手-画面.tsx 另画 */
export const vanishSmoke: readonly Puff[] = (() => {
  const rand = mulberry32(88), at = herAt(cue.vanish - 0.01), violet = [0.46, 0.22, 0.6] as const, look = (i: number) => ({ color: i % 3 ? soot : violet, colorEnd: [0.34, 0.16, 0.44] as const, angle: rand() * 6, spin: (rand() - 0.5) * 2, tex: i % 4, floor: g });
  const body = row(84, (i) => { const along = (i + rand()) / 84, side = rand() - 0.5, sec = cue.vanish - 0.12 + 0.105 * along; return new Puff({ sec, p: [at[0] + side * 0.95, at[1] + 0.5 - 1.3 * along, at[2] + 0.08 + rand() * 0.5], v: [side * 1.8, 0.4 - rand(), 0.5 + rand() * 1.1], drag: 3, rise: 1.4, r0: 0.17 + rand() * 0.1, r1: 0.45 + rand() * 0.35, grow: 0.16, life: cue.hollow + 0.03 + 0.12 * rand() - sec, alpha: 0.92, fadeIn: 0.045, fadeOut: 0.4, ...look(i) }); });
  // 一刀扫过去：低低地往西卷走，不停在酒狐脸前；剩下的贴着地散开，交给下一段之前散干净
  const swept = row(26, (i) => new Puff({ sec: cue.hollow - 0.02 + 0.05 * rand(), p: [at[0] + (rand() - 0.5) * 1.2, at[1] - 0.2 + (rand() - 0.5) * 0.8, at[2] + 0.1 + rand() * 0.6], v: [-7 - 9 * rand(), -1.2 * rand(), 0.2 + 1.2 * rand()], drag: 3, rise: 0.8, r0: 0.24 + rand() * 0.16, r1: 0.5 + rand() * 0.4, grow: 0.22, life: 0.22 + rand() * 0.24, alpha: 0.6, fadeIn: 0.03, ...look(i) }));
  const burst = row(30, (i) => { const a = rand() * Math.PI * 2, out = 3 + rand() * 5, sec = cue.vanish - 0.03 + rand() * 0.04; return new Puff({ sec, p: [at[0] + Math.cos(a) * 0.3, at[1] - 0.25 + Math.sin(a) * 0.5, at[2] + rand() * 0.2], v: [Math.cos(a) * out, Math.sin(a) * out, 0.1 + 0.4 * rand()], drag: 3.2, rise: 0.2, r0: 0.2 + rand() * 0.14, r1: 0.42 + rand() * 0.34, grow: 0.3, life: Math.min(b(8) - 0.05 - sec, 0.35 + rand() * 0.4), alpha: 0.5, fadeIn: 0.04, ...look(i) }); });
  return [...body, ...swept, ...burst];
})();
export const puffs: readonly Puff[] = [
  ...dustRing({ sec: cue.split, at: add(foxAt(cue.split), 0, 0, 0.05), radius: 2.6, height: 0.6, count: 18, color: grit, floor: g, seed: 201 }),
  ...scuff(foxAt, cue.slide + 0.04, cue.iai - 0.14, back(1, 0.1), 210), ...scuff(herAt, cue.iai, cue.swallow + 0.1, back(-1, 0, 0.3), 230), ...scuff(foxAt, cue.stabs[0], cue.stabs[3] + 0.08, back(1, 0, 0.3), 250, 0.24),
  ...dustRing({ sec: b(3, 2.5), at: onGround([11, -118.7, 0]), radius: 1.5, height: 0.5, count: 12, color: grit, floor: g, seed: 268 }),
  ...dustJet({ sec: cue.blast, at: contact.blast, dir: [-1, 0, 0.12], speed: 16, count: 26, cone: 0.42, size: 0.5, life: 0.6, color: [0.5, 0.42, 0.46], floor: g, seed: 270, alpha: 0.5 }), ...scuff(foxAt, cue.blast + 0.25, cue.launch, back(1, 0, 0.5), 280),
  ...dustColumn({ sec: cue.launch, at: onGround(pillarSpots.b), height: 3.4, radius: 1.1, count: 30, color: grit, floor: g, seed: 300 }),
  ...dustRing({ sec: cue.leap, at: onGround([15.6, -117.2, 0]), radius: 2.4, height: 0.7, count: 18, color: grit, floor: g, seed: 310 }),
  ...landed.flatMap((r) => [...dustRing({ sec: r.t, at: r.spot, radius: 1.4 + r.size, height: 0.9, count: 14, color: grit, floor: g, seed: 320 + r.seed }), ...dustColumn({ sec: r.t, at: r.spot, height: 1.2 + 1.2 * r.size, radius: 0.5 * r.size, count: 16, color: [0.16, 0.12, 0.13], floor: g, seed: 340 + r.seed })]),
  ...dustRing({ sec: cue.crash, at: onGround([43.5, -113.9, 0]), radius: 7, height: 1.6, count: 54, color: grit, floor: g, seed: 380, speed: 1.4 }), ...dustColumn({ sec: cue.crash, at: onGround([43.5, -113.9, 0]), height: 3.2, radius: 1.8, count: 34, color: grit, floor: g, seed: 381 }),
  ...dustJet({ sec: cue.hollow, at: add(foxAt(cue.hollow), 0.4, -1.3, 0.8), dir: [0.9, -0.5, 0.1], speed: 9, count: 16, cone: 0.5, size: 0.42, life: 0.7, color: soot, floor: g, seed: 390, alpha: 0.5 }),
];
export const gusts: readonly Gust[] = [
  { sec: cue.split, at: foxAt(cue.split), radius: 4.5, power: 0.6, kind: 'ring' }, ...row(6, (i): Gust => ({ sec: cue.split + 0.2 + i * 0.32, at: foxAt(cue.split + 0.2 + i * 0.32), radius: 2.6, power: 0.4, kind: 'wake', dir: [-1, 0.2, 0] })),
  { sec: cue.iai, at: herAt(cue.iai), radius: 3.6, power: 0.5, kind: 'ring' }, { sec: cue.sweep, at: herAt(cue.sweep), radius: 3.4, power: 0.5, kind: 'ring' }, { sec: cue.blast, at: foxAt(cue.blast), radius: 7, power: 0.9, kind: 'wake', dir: [-1, 0, 0] },
  { sec: cue.leap, at: foxAt(cue.leap), radius: 4, power: 0.7, kind: 'ring' }, ...landed.map((r): Gust => ({ sec: r.t, at: r.spot, radius: 2.4 + r.size, power: 0.6, kind: 'ring' })),
  { sec: cue.crash, at: [43.5, -113.9, g], radius: 12, power: 1.5, kind: 'ring' }, { sec: cue.hollow, at: foxAt(cue.hollow), radius: 5, power: 0.6, kind: 'wake', dir: [0.4, -1, 0] },
];
export const marks: readonly GroundMark[] = [
  ...landed.map((r): GroundMark => ({ sec: r.t, at: r.spot, kind: 'scorch', size: 0.7 + 0.7 * r.size, seed: r.seed })), { sec: cue.bolt, at: [47.2, -124.4, g], kind: 'scorch', size: 1.1, seed: 5 },
  { sec: cue.iai - 0.3, at: onGround([15.6, -120.9, 0]), kind: 'slash', size: 6, dir: [-1, 0.1, 0], hold: 2.4 }, { sec: cue.launch - 0.06, at: onGround([3.2, -118.1, 0]), kind: 'slash', size: 3.4, dir: [-1, 0, 0], hold: 3 },
  ...row(3, (i): GroundMark => ({ sec: cue.pillarA - 0.1 + i * 0.09, at: [10.4 - i * 1.5, -123 - i * 2, g], kind: 'frost', size: 1.2, seed: 60 + i })),
  { sec: cue.crash, at: [43.5, -114.2, g], kind: 'crater', size: 2, seed: 9 }, { sec: cue.crash, at: [43.5, -114, g], kind: 'sweep', size: 6, dir: [0, -1, 0] }, { sec: cue.hollow, at: onGround([43.4, -115.2, 0]), kind: 'slash', size: 5, dir: [1, 0.2, 0], hold: 4 },
];

// ── 光 ──
/** 刀尖、鞘尾蹭着地拖出来的火星：at 是这一刻蹭在哪，往 dir 那边溅 */
const grinding = (at: (t: number) => V3, from: number, to: number, dir: V3, seed: number, t: number): GlowItem[] => {
  const out: GlowItem[] = [], step = 0.006;
  for (let i = Math.max(0, Math.floor((t - 0.32 - from) / step)); from + i * step < Math.min(t, to); i++) {
    const born = from + i * step, rand = mulberry32(seed * 131 + i * 17), life = 0.12 + 0.2 * rand(), age = t - born;
    if (age > life) continue;
    const p = at(born), v: V3 = [dir[0] * (5 + 9 * rand()) + (rand() - 0.5) * 5, dir[1] * (5 + 9 * rand()) + (rand() - 0.5) * 5, 1 + 4.5 * rand()], fly = (a: number): V3 => [p[0] + v[0] * a, p[1] + v[1] * a, Math.max(g + 0.02, p[2] + v[2] * a - 9 * a * a)];
    out.push(new Glow(fly(Math.max(0, age - 0.03)), fly(age), 0.014, [1, 0.62, 0.2], 1 - age / life, 0.7));
  }
  return out;
};
export const glowsAt = (t: number): readonly GlowItem[] => [
  ...grinding((s) => add(foxAt(s), 0.55, -0.3, 0.05), cue.slide + 0.06, cue.iai - 0.16, [0.95, -0.2, 0], 5, t),
  ...grinding((s) => add(foxAt(s), 0.55, -0.36, 0.03), cue.blast + 0.27, cue.launch, [0.9, 0, 0], 6, t),
  ...grinding(() => add(herAt(cue.crash), 0.08, -0.07, 0.6), cue.crash + 0.08, cue.vanish, [-0.5, 0.4, 0], 7, t),
];
const flash = (t: number, at: number, peak: number, decay: number) => (t < at ? 0 : peak * Math.exp(-(t - at) / decay));
export const lightsAt = (t: number): readonly FxLight[] => {
  const out: FxLight[] = [], put = (at: V3, color: string, intensity: number, distance: number) => { if (intensity > 0.4) out.push(new Lamp(at, color, intensity, distance)); };
  const charging = progress(t, cue.fire - 0.5, cue.fire);
  if (t < cue.fire) put(fireAt(cue.fire), '#ff8a3c', 26 * charging ** 2, 9);
  if (t >= cue.fire && t < cue.split) put(fireAt(t), '#ff8a3c', 40, 15);
  if (t >= cue.split) put(add(fireAt(cue.split), 0, 0, 0.3), '#ffb060', flash(t, cue.split, 90, 0.13), 14);
  if (t >= skullFrom && t < cue.skullBack) put(skullAt(t), '#5ab0ff', 16, 7);
  if (t >= cue.beam && t < cue.iai) put(add(foxAt(t), -0.6, -0.2, 1.7), '#9a4cff', 16 * (1 - clamp01((t - cue.iai + 0.18) / 0.1)), 7);
  put(contact.clang, '#a050ff', flash(t, cue.clang, 46, 0.12), 9);
  // 离开她身边再亮起来：灯贴着胸口的那一两帧会把脸照白
  for (const t0 of cue.waves) if (t > t0 && t < cue.pillarC) { const k = progress(t, t0, cue.pillarC); put(lerpV(waveFrom(t0), target, k), lamps.fox, 24 * clamp01(4 * k), 8); }
  return out;
};
