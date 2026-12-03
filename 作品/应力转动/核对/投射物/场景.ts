// 投射物核对的几出戏（纯模块，视图.ts、画面.tsx 都读）：都摆在古城4x 的场子北半边（游戏 z 212～226 那一片地面平、到洞顶 20 格都空着，见 anim world slice）。
// 风矢：黄叛站在场子西头往东射，胸口高横穿 55 格（风矢一）；同一个人往前下方射腿，离地越飞越低、一路擦出火花（风矢二，照原片 6:46～6:47 箭贴地飞）。
// 追踪迫击炮：刘心忠在东头，李樱在西头往南跑；五发齐射追他（齐射）；两发从两边包他、他最后一刻往回闪（擦过）；一发正对他、他一刀劈开（劈开）。
// 坐标：场景坐标（G4 换算，Z 朝上）；时间：剧情秒（各视图的钟换过来）。
import type { V3 } from '@engine/core/坐标.ts';
import { G4 } from '../../地点/古城4x/古城4x坐标.ts';
import { windArrowPlan } from '@库/特效/风矢计划.ts';
import { cutShell, flyHoming, homingStateAt, homingVolley, homingVec as v, type TargetFn } from '@库/特效/追踪弹道.ts';

/** 场子地面（脚底 y −51） */
export const GROUND = G4(0, -51, 0)[2];

// ---------- 风矢 ----------
export const archer = { feet: G4(-900, -51, 220), yaw: -90 };
/** 拉满时箭尖：左手平伸肩高前方（同 篇/古城寻卷/借刀/戏/风矢.ts 的 bowTip，朝 +x 时左手边是 +y） */
export const archerTip: V3 = [archer.feet[0] + 0.91, archer.feet[1] + 0.22, archer.feet[2] + 1.24];
export const windTimes = { spinStart: 0.3, release: 1.6 };
export const windChest = windArrowPlan({ tip: archerTip, hitAt: G4(-845, -49.6, 219.8), spinStart: windTimes.spinStart, release: windTimes.release, groundZ: GROUND, dustSpan: [2, 40], seed: 71 });
export const windSkim = windArrowPlan({ tip: archerTip, hitAt: G4(-856, -50.8, 220.2), spinStart: windTimes.spinStart, release: windTimes.release, groundZ: GROUND, dustSpan: [2, 40], seed: 72 });

// ---------- 追踪迫击炮 ----------
export const caster = { feet: G4(-848, -51, 216), yaw: 90 };
/** 杖头（出膛点）：杖往前举，在他身前偏上 */
export const staffTip: V3 = [caster.feet[0] - 0.7, caster.feet[1] + 0.25, caster.feet[2] + 2.1];
/** 李樱往南跑（场景 −y），9 格/秒 */
const RUN = { from: G4(-888, -51, 211.5), speed: 9 };
export const runnerFeet = (t: number): V3 => [RUN.from[0], RUN.from[1] - RUN.speed * Math.max(0, t), RUN.from[2]];
const chest = (feet: V3): V3 => [feet[0], feet[1], feet[2] + 1.1];
export const volleyTimes = { launch: 0.5 };
const tuning = { speed: 50, groundZ: GROUND } as const;
export const volley = homingVolley({ from: staffTip, launchSec: volleyTimes.launch, target: (t) => chest(runnerFeet(t)), count: 5, fanDeg: 160, spreadDeg: 34, seed: 7, ...tuning });

// 擦过：两发从左右两边包过来、几乎同时到；先按不闪算出打中的时刻，他在那之前 0.08 秒往回（+y）闪 3.5 格（0.12 秒），两发擦过去、失锁、拐不回来、扎到地上炸
const dodgeShots = { from: staffTip, launchSec: volleyTimes.launch, count: 2, spreadDeg: 30, fanDeg: 180, intervalSec: 0.01, speedJitter: 0.005, seed: 11, ...tuning };
const dodgeProbe = homingVolley({ ...dodgeShots, target: (t) => chest(runnerFeet(t)) });
export const dodgeStart = Math.min(...dodgeProbe.map((p) => p.end.sec)) - 0.08;
export const dodgeFeet = (t: number): V3 => {
  const base = runnerFeet(t);
  const k = Math.min(1, Math.max(0, (t - dodgeStart) / 0.12));
  return [base[0], base[1] + 3.5 * k * k * (3 - 2 * k), base[2]];
};
export const dodgeVolley = homingVolley({ ...dodgeShots, target: (t) => chest(dodgeFeet(t)) });

// 劈开：他站着，一发正对他来；离他胸口 2 格时一刀从右上往左下劈，两半被刀推开、往他两边飞过去
export const cutterFeet = G4(-880, -51, 216);
export const cutterYaw = -90;
const cutTarget: TargetFn = () => chest(cutterFeet);
export const cutPath = flyHoming({ from: staffTip, dir: v.add(v.norm(v.sub(chest(cutterFeet), staffTip)), [0, 0.35, 0.25]), launchSec: volleyTimes.launch, target: cutTarget, seed: 21, ...tuning });
const cutSec = (() => {
  for (let t = cutPath.launchSec; t < cutPath.end.sec; t += 1 / 960) if (v.len(v.sub(homingStateAt(cutPath, t)!.p, chest(cutterFeet))) < 2) return t;
  return cutPath.end.sec - 0.05;
})();
export const cut = cutShell({ path: cutPath, sec: cutSec, bladeDir: [0.2, -0.45, -1], splitSpeed: 17, keep: 0.4, fates: [{ kind: 'explode', afterSec: 0.12, size: 2.2 }, { kind: 'fizzle', afterSec: 0.22 }], groundZ: GROUND, seed: 5 });
