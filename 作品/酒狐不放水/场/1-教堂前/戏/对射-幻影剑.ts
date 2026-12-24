// 对射里的八把幻影剑（纯数据、纯函数）：在酒狐肩后一把一把亮成一面扇子；射四把，被箭打碎两把，拍飞一把，扎进她左翅膀一把；留下的四把跟着人跑，交给红圈那一段。
// 剑插在哪、几时亮几时碎照 交接.ts 的 blades。
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, lerp, lerpV, rad, smoothstep01 } from '@engine/core/数学.ts';
import { blades, onGround, starts, westBlade } from './交接.ts';
import { cue, foxAt, foxWay, herAt } from './对射-走位.ts';
import { viewOf } from '../../../特效/按画面.ts';
import { shots } from './对射-机位.ts';
import { add, norm, row } from './小工具.ts';
import type { BladePose, Phantom } from './类型.ts';

/** 每帧现造的位置用类造：roll 一会儿整数一会儿小数，写成字面量渲染页会崩（来由见 特效/逐帧件.ts） */
class Held implements BladePose {
  readonly at: V3;
  readonly dir: V3;
  readonly roll: number;
  constructor(at: V3, dir: V3, roll: number) { this.at = at; this.dir = dir; this.roll = roll; }
}
/** 剑尖离护手几格、扎进去几格（照 幻影剑项.ts） */
const reach = 2.25 * 0.5, sink = 0.35;
/** 跟着人跑，慢半拍：人已经到了，剑再收拢过来 */
const lag = 0.07;
const anchor = (t: number): V3 => {
  // 瞬步那一下剑不闪，在后头追过去，比人晚几帧到
  const k = smoothstep01(clamp01((t - cue.gone) / (cue.arrive - cue.gone + 0.07)));
  return t > cue.gone ? lerpV(foxAt(cue.gone), foxAt(cue.arrive), k) : foxAt(t - lag);
};
/** 扇子上的一格：deg 离正上方几度（正 = 右边） */
const fan = (deg: number, t: number): BladePose => {
  const s = Math.sin(rad(deg)), c = Math.cos(rad(deg)), base = anchor(t), bob = 0.05 * Math.sin(t * 5 + deg * 0.1), out = 0.6 + bob, way = foxWay(t - lag, s * out * 1.15, -0.42, 1.3 + c * out);
  return new Held(add(base, ...way), norm(foxWay(t - lag, s, -0.22, c * 0.95 + 0.12)), deg);
};
const spread = [-78, -56, -34, -11, 11, 34, 56, 78] as const;
/** 亮的次序：从当中往两边开 */
const order = [3, 4, 2, 5, 1, 6, 0, 7], litAt = (slot: number) => cue.lit + order.indexOf(slot) * (3 / 60);
/** 留下的四把占当中四格。那四把一走就收到他左肩外头（偏正上方几度，负 = 左），像半边翅膀；左右照镜头算，不照他的身子算，不然他一转身剑就横到她脸上 */
const keptSlots = [2, 3, 4, 5], flank = [-47, -32, -17, -2] as const;
const beside = (i: number, t: number): BladePose => {
  const [into, right] = viewOf(shots[0]!.cam(t)), a = rad(flank[i]!), s = Math.sin(a), c = Math.cos(a), out = 0.95 + 0.05 * Math.sin(t * 5 + i), base = anchor(t), side = s * out - 0.34;
  return new Held(add(base, right[0] * side - into[0] * 0.25, right[1] * side - into[1] * 0.25, 0.74 + c * out), norm([right[0] * s + into[0] * 0.12, right[1] * s + into[1] * 0.12, c]), flank[i]!);
};
export const keptAt = (i: number) => (t: number): BladePose => {
  const k = smoothstep01(clamp01((t - cue.volley[1]) / 0.4)), p = fan(spread[keptSlots[i]!]!, t);
  if (k <= 0) return p;
  const q = beside(i, t);
  return new Held(lerpV(p.at, q.at, k), norm(lerpV(p.dir, q.dir, k)), lerp(p.roll ?? 0, q.roll ?? 0, k));
};
/** 出手前六帧：往后缩一点，剑尖掉过来冲着她 */
const aimed = (slot: number, shoot: number) => (t: number): BladePose => {
  const p = fan(spread[slot]!, t), k = smoothstep01(clamp01((t - shoot + 0.13) / 0.12)), h = herAt(shoot + 0.3), d = norm([h[0] - p.at[0], h[1] - p.at[1], h[2] + 1.2 - p.at[2]]);
  return new Held(add(p.at, -0.3 * d[0] * k, -0.3 * d[1] * k, -0.3 * d[2] * k), norm(lerpV(p.dir, d, k)), p.roll ?? 0);
};
/** 飞到一半碎掉的两把：几时出手、几时碎，每秒飞 44 格 */
const flight = 44;
const doomed = [{ slot: 1, shoot: cue.volley[0], end: cue.smashed[0] }, { slot: 6, shoot: cue.volley[1], end: cue.smashed[1] }].map(({ slot, shoot, end }) => {
  const hold = aimed(slot, shoot), start = hold(shoot), pose = (t: number): BladePose => (t < shoot ? hold(t) : new Held(add(start.at, ...(start.dir.map((v) => v * flight * (t - shoot)) as V3)), start.dir, start.roll ?? 0));
  return { slot, end, pose };
});
/** 两把剑碎在哪：箭就冲着这儿去 */
export const smashSpots: readonly V3[] = doomed.map(({ pose, end }) => pose(end).at);
/** 第三把：飞到她右翅膀跟前（画面左边那扇），一翅膀抽回去，打着转往西飞出画，插在地上 */
const swatHer = herAt(blades.west.swat), foxThen = foxAt(blades.west.swat), toFox = norm([foxThen[0] - swatHer[0], foxThen[1] - swatHer[1], 0]);
export const swatSpot: V3 = [swatHer[0] + toFox[0] * 0.75 + toFox[1] * 0.95, swatHer[1] + toFox[1] * 0.75 - toFox[0] * 0.95, swatHer[2] + 1.35];
const west = { hold: aimed(0, blades.west.shoot), land: onGround(westBlade), into: norm([-0.42, -0.2, -0.88]) };
const swatFrom = (() => { const d = norm(west.hold(blades.west.shoot).at.map((v, i) => swatSpot[i]! - v) as V3); return add(swatSpot, d[0] * (sink - reach), d[1] * (sink - reach), d[2] * (sink - reach)); })();
const landed = add(west.land, west.into[0] * (sink - reach), west.into[1] * (sink - reach), west.into[2] * (sink - reach));
const tumble = (t: number): BladePose => {
  const u = clamp01((t - blades.west.swat) / (blades.west.hit - blades.west.swat)), p = lerpV(swatFrom, landed, u), a = 6.283 * 3.5 * u + 0.6, flat = norm([landed[0] - swatFrom[0], landed[1] - swatFrom[1], 0]), end = smoothstep01(clamp01((u - 0.8) / 0.2));
  const spun: V3 = [flat[0] * Math.cos(a), flat[1] * Math.cos(a), -Math.sin(a)];
  return new Held([p[0], p[1], p[2] + 5.2 * u * (1 - u) * 4 * 0.5], norm(lerpV(spun, west.into, end)), 200 * u);
};
/** 第四把：她光顾着拍第三把，它从她头顶上越过去，在她右上方（画面里）掉个头，再斜着扎下来，正中左翅膀 */
const over = { from: starts.salvo + 109 / 60, dive: starts.salvo + 115 / 60 }, wingHold = aimed(7, blades.wing.shoot);
const above: V3 = (() => { const h = herAt(over.dive), [into, right] = viewOf(shots[0]!.cam(over.dive)); return add(h, right[0] * 2.1 + into[0] * 0.3, right[1] * 2.1 + into[1] * 0.3, 2.6); })();
const hover = (() => {
  const start = wingHold(blades.wing.shoot).at, d = norm([above[0] - start[0], above[1] - start[1], above[2] - start[2]]), at = add(above, d[0] * (sink - reach), d[1] * (sink - reach), d[2] * (sink - reach)), h = herAt(blades.wing.hit), right = viewOf(shots[0]!.cam(blades.wing.hit))[1];
  const down = norm([h[0] + right[0] * 1.5 - at[0], h[1] + right[1] * 1.5 - at[1], h[2] + 2.1 - at[2]]);
  return (t: number): BladePose => { const u = clamp01((t - over.from) / (over.dive - over.from)), k = smoothstep01(u); return new Held(add(at, 0, 0, 0.35 * Math.sin(Math.PI * u) * 0.6), norm(add(lerpV(d, down, k), right[0] * 0.5 * Math.sin(Math.PI * k), right[1] * 0.5 * Math.sin(Math.PI * k), 0)), 160 * k); };
})();
export const phantoms: readonly Phantom[] = [
  ...doomed.map(({ slot, end, pose }, i): Phantom => ({ id: `对射-碎${i}`, born: litAt(slot), end, stages: [{ from: litAt(slot), how: 'free', pose }] })),
  { id: '西', born: litAt(0), end: blades.west.end, glints: blades.west.glints, stages: [
    { from: litAt(0), how: 'free', pose: west.hold }, { from: blades.west.shoot, how: 'fly', to: swatSpot }, { from: blades.west.swat, how: 'free', pose: tumble }, { from: blades.west.hit, how: 'stuck', at: west.land, dir: west.into },
  ] },
  { id: '翅', born: litAt(7), end: blades.wing.end, glints: blades.wing.glints, stages: [{ from: litAt(7), how: 'free', pose: wingHold }, { from: blades.wing.shoot, how: 'fly', to: above }, { from: over.from, how: 'free', pose: hover }, { from: over.dive, how: 'fly' }, { from: blades.wing.hit, how: 'wing', side: 'L' }] },
  ...row(4, (i): Phantom => ({ id: `肩后${i}`, born: litAt(keptSlots[i]!), end: starts.circle, gone: 'handover', quiet: i % 2 === 1, stages: [{ from: litAt(keptSlots[i]!), how: 'free', pose: keptAt(i) }] })),
];
