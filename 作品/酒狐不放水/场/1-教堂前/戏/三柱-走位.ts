// 三柱这一段（镜 3、镜 4）两个人几时做什么、站在哪、脸朝哪（纯数据、纯函数）。姿势、镜头、特效都从这里取时刻和位置，不各写各的。
// 两镜的戏全在「谁看见了什么」：她拿柱子挡剑，酒狐看见刀磕到柱子她身上的纹就闪；酒狐隔空一次拆三根，她背对着柱子没看见；她看见剑掉在手边，懂了剑在哪人就到哪。
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, hermite } from '@engine/core/数学.ts';
import { b, blades, blinks, starts, toBait, toTrio, trioSpots } from './交接.ts';
import { slowMotion } from './慢放.ts';
import { groundY } from './小工具.ts';

/** 节拍点：招式、打中、柱子都踩在这些时刻上（场里的秒） */
export const cue = {
  /** 镜 3：左肩外亮出一把剑、她拿杖砸地、剑出手、第一根柱子把剑截住、二三根跟上 */
  bare: blades.bait.shoot, stomp: b(6, 2.88), toss: b(6, 2.94), caught: blades.bait.hit, riseB: b(6, 3.36), riseC: b(6, 3.52),
  /** 绕过柱子甩一道刀气、砍在她身上一点没伤 */
  slash: b(6, 3.7), clang: b(7, 0.1),
  /** 黑光束出手、扫到自己的柱子跟前猛地一抬、灭 */
  beam: b(7, 0.6), yank: b(7, 2), beamOff: b(7, 2.35),
  /** 顺着柱子上那把剑闪过去；刀尖磕一下柱子；蹬地跳开 */
  out: blinks.toPillar[0], in: blinks.toPillar[1], tap: b(7, 2.8), hop: b(7, 3.04),
  /** 镜 4：切过来、骷髅群推出去、看着像砍空的一刀、三团斩线亮起来、入鞘那一声 */
  far: b(7, 3.2), skulls: b(7, 3.72), sweep: b(7, 3.84), lit: b(8, 0.1), click: b(8, 1),
  /** 链子抽在她背上、剑掉下来、插在她手边 */
  lash: b(8, 1.5), planted: b(8, 2.08),
  /** 居合剖开骷髅群、冲出去、她拔剑 */
  split: b(8, 2.02), dash: b(8, 2.2), taken: blades.bait.taken,
  /** 切到她脸上、抬眼、懂了、化烟、酒狐砍在烟上 */
  close: b(8, 2.49), raise: b(8, 2.78), smirk: b(8, 2.95), smoke: b(8, 3.38), hollow: b(8, 3.55), end: starts.dual,
} as const;

/** 刀磕上去的那道亮顺着链子跑到她身上要几秒：离切镜还有六帧，两头要在同一个画面里 */
export const ringSec = 0.07;

/** 入鞘那一声以后的慢放：这一段里的人、链子、剑都走这只钟；骷髅群不走，照真的时间一路加速。居合落在加速途中 */
export const slowClock = slowMotion({ from: cue.click, slowest: b(8, 1.68), to: b(8, 2.1) });
export const slow = slowClock.act;
/** 三根柱子碎的钟：入鞘以后头十帧照真的时间，断口错开了再慢下来；和人用同一只的话，居合出手时柱子看着还是整的 */
export const pillarClock = slowMotion({ from: cue.click + 11 / 60, slowest: cue.click + 19 / 60, to: cue.planted, low: 0.6 });

/** 一串 [几时, 数…] 连成速度连续的一条：切线取前后两段速度的调和平均，来回折的那一点正好停住，不会冲过头。两头照相邻那段的速度进出。时刻写场里的秒，中间照慢放的钟走 */
export const flow = (list: readonly (readonly number[])[]) => {
  const keys = list.map(([t, ...rest]) => [slow(t!), ...rest]);
  const last = keys.length - 1, pace = (i: number, j: number) => (keys[i + 1]![j]! - keys[i]![j]!) / (keys[i + 1]![0]! - keys[i]![0]!);
  const speed = (i: number, j: number) => { if (i === 0) return pace(0, j); if (i === last) return pace(last - 1, j); const p = pace(i - 1, j), q = pace(i, j); return p * q <= 0 ? 0 : (2 * p * q) / (p + q); };
  for (let i = 1; i <= last; i++) if (!(keys[i]![0]! > keys[i - 1]![0]!)) throw new Error(`没按时间排：第 ${i} 个（${keys[i]![0]} 秒）`);
  return (sec: number): number[] => {
    const t = slow(sec);
    let i = 0;
    while (i + 2 <= last && keys[i + 1]![0]! <= t) i++;
    const [p, q] = [keys[i]!, keys[i + 1]!], h = q[0]! - p[0]!, s = clamp01((t - p[0]!) / h);
    return p.slice(1).map((v, j) => hermite(v, speed(i, j + 1) * h, q[j + 1]!, speed(i + 1, j + 1) * h, s));
  };
};
const path = (keys: readonly (readonly [t: number, x: number, y: number, up?: number])[]) => { const at = flow(keys.map(([t, x, y, up = 0]) => [t, x, y, up])); return (t: number): V3 => { const [x, y, up] = at(t); return [x!, y!, groundY + Math.max(0, up!)]; }; };

// ── 酒狐 ──
const chase = path([
  [b(6, 2), toTrio.fox[0], toTrio.fox[1]], [b(6, 2.3), 50.45, -110.35], [cue.bare, 51.33, -110.23], [cue.toss, 53.27, -110.57],
  // 柱子在脸前顶起来，往右一拐，从它南边绕过去。一路不过每秒 11 格半，再快腿就倒不过来
  [b(6, 3.2), 54.23, -111.5], [b(6, 3.5), 55.25, -112.32], [cue.slash, 56.06, -112.78], [b(7), 57.2, -113.1], [b(7, 0.35), 58.3, -113.14], [cue.beam, 58.8, -113.1],
  // 光束追过来，掉头往西跑
  [b(7, 0.9), 58, -113.5], [b(7, 1.25), 56.5, -113.9], [cue.out, 55, -113.95], [cue.in + 0.05, 53.6, -114],
]);
const away = path([
  [cue.in, 54.3, -109.7], [b(7, 2.3), 54.15, -109.75],
  // 退开半步，刀尖正好够着柱子角
  [b(7, 2.7), 53.24, -109.5], [b(7, 2.95), 53.18, -109.5],
  // 蹬着地往西南跳开，落地接着滑：8:0 以前滑到画面左边，不挡最远那根柱子
  [cue.hop + 0.03, 52.98, -109.75, 0.05], [cue.far, 52.5, -110.3, 0.42], [b(7, 3.5), 50.6, -111.9], [cue.skulls, 49.7, -112.6], [b(7, 3.9), 49.15, -113], [b(8, 0.2), 48.92, -113.15], [b(8, 1), 48.8, -113.2], [b(8, 1.75), 48.85, -113.2],
  [cue.split, 49.2, -113.15], [cue.close, 50.9, -112.5],
  // 从她左肩外侧绕过来：正背后冲的话脸让她挡住，跟着他走的那盏托脸灯也会把她的帽子照白
  [b(8, 3), 52.75, -111], [b(8, 3.3), 54.05, -110.4], [cue.hollow, 55, -110.5], [b(8, 3.78), 56.1, -110.8], [cue.end, toBait.fox[0], toBait.fox[1]],
]);
export const foxAt = (t: number): V3 => (t < cue.in ? chase(t) : away(t));
/** 酒狐脸朝哪（度，0 朝北、正 = 往左转）。跑动里一会儿看路一会儿看她，自己定 */
const turn = flow([
  [b(6, 2), -76], [b(6, 2.7), -80], [b(6, 3.05), -112], [b(6, 3.3), -108], [cue.slash, -48], [b(6, 3.9), -36], [b(7, 0.2), -24], [b(7, 0.6), -16], [b(7, 0.9), 74], [b(7, 1.2), 95], [cue.out, 92],
]), turnAway = flow([
  [cue.in, -78], [b(7, 2.7), -78], [cue.far, -74], [b(7, 3.6), -68], [cue.sweep, -60],
  // 横斩的劲带着人往左转过去，背对着她收刀
  [b(8, 0.3), 52], [b(8, 0.6), 92], [b(8, 1), 98], [b(8, 1.3), 84], [b(8, 1.68), 52], [cue.split, -62], [b(8, 2.3), -82], [cue.close, -82], [b(8, 3), -90], [cue.hollow, -74], [cue.end, -48],
]);
export const foxYaw = (t: number) => (t < cue.in ? turn(t) : turnAway(t))[0]!;

// ── 亚波伦 ──
/** 骷髅群推出去以后她站的地方：链子抽在背上，往前一个趔趄停在这儿，剑正好掉在手边 */
export const herStop: V3 = [55.7, -111.6, groundY];
export const herAt = path([
  [b(6, 2), toTrio.her[0], toTrio.her[1], toTrio.her[2]], [b(6, 2.5), 58.6, -108.4, 0.12], [cue.stomp, 60, -108.6], [b(6, 3.2), 60.35, -108.7], [cue.clang, 60.4, -108.7], [b(7, 0.3), 60.75, -108.45], [b(7, 3.3), 60.75, -108.45],
  // 跟在骷髅后头往前飘
  [cue.skulls, 60.2, -108.8, 0.12], [b(8), 58.7, -109.7, 0.2], [cue.click, 56.9, -110.85, 0.15], [cue.lash, 56.6, -111.05, 0.12], [b(8, 1.9), 55.95, -111.45], [b(8, 2.2), herStop[0], herStop[1]], [cue.end, herStop[0], herStop[1]],
]);

/** 柱子：第一根在她和剑之间，三根都在她身后看得见 */
export const [pillarA, pillarB, pillarC] = trioSpots.map((p): V3 => [p[0], p[1], groundY]) as [V3, V3, V3];
/** 剑扎在第一根柱子的西面，离地这么高：人闪过来蹲得下 */
export const stuckAt: V3 = [pillarA[0] - 0.44, pillarA[1] - 0.05, groundY + 1.82];

/** 这几段里链子自己画：刀磕上去以后抖一阵；断了以后甩回来 */
export const ownChains = [[cue.tap, cue.tap + 0.5], [cue.click, starts.dual]] as const;

// ── 黑光束 ──
/** 光束打在哪：从酒狐脚后跟东边一路往西追，追到自己的柱子跟前，猛地抬到天上去 */
const sweepOf = flow([[cue.beam, 60, -113], [b(7, 0.9), 59.3, -113.4], [b(7, 1.25), 57.7, -113.8], [cue.out, 55.9, -113.9], [b(7, 1.85), 55, -112.7], [cue.yank, 54.9, -111.4], [b(7, 2.15), 54.7, -109.6]]);
const rise = flow([[cue.yank, 0], [cue.yank + 0.03, 0.5], [cue.yank + 0.1, 7], [cue.beamOff, 15]]);
export const beamSpot = (t: number): V3 => { const [x, y] = sweepOf(t); return [x!, y!, groundY + Math.max(0, rise(Math.max(cue.yank, t))[0]!)]; };
/** 链子抽完她往右转过身，去看是什么抽的她：正好背对着冲过来的酒狐，脸朝镜 4 乙的镜头 */
const turnBack = flow([[cue.lash, 105.5], [b(8, 1.86), 95], [cue.planted, 46], [b(8, 2.28), -18], [cue.close, -36], [cue.end, -44]]);
export const herYaw = (t: number): number | undefined => (t < cue.lash ? undefined : turnBack(t)[0]!);
/** 她看着哪：光束扫到哪看到哪，抬起来以后瞟一眼柱子还在不在。链子抽上来以后照 herYaw 转 */
export const herLook = (t: number): V3 => {
  if (t > cue.beam - 0.05 && t < cue.yank) return beamSpot(t);
  if (t >= cue.yank && t < b(7, 2.7)) return pillarA;
  return foxAt(t);
};
