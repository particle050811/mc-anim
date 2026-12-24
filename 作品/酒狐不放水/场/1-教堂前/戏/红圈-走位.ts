// 红圈这一段（4:2～6:2）几时做什么、两个人站在哪（纯数据、纯函数）：她拿自己当饵站进陨石的落点，最后埋的是自己。姿势在 红圈-动作，镜头在 红圈-机位，特效在 红圈-特效，都从这里取时刻和位置。
// 坐标用交接点那一套（场景坐标，z 写离地几格）。最后一镜走慢放的钟：动作的时刻写成 slow.act(场里的秒)。
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, smoothstep01 } from '@engine/core/数学.ts';
import { flowPath, type PathKey } from '../../../角色/酒狐连招轨.ts';
import { b, blades, blinks, meteorSpot, onGround, starts, toCircle, toTrio } from './交接.ts';
import { slowMotion } from './慢放.ts';
import type { PosAt } from '../轨.ts';

export const frame = 1 / 60;
export const cue = {
  /** 她散成烟、一刀砍在烟上、酒狐看见脚下亮了、远处那把剑亮 */
  smoke: b(4, 2.2), cut: b(4, 2.5), notice: b(4, 2.8),
  /** 烟到红圈正中现身；人跟着闪过来 */
  back: blinks.toCircle[0], out: blinks.toCircle[0], in: blinks.toCircle[1],
  /** 陷阱在远处炸空；尖牙从外往里合；一圈扫断；四把剑升起来、到她头顶 */
  trap: b(4, 3.4), fangs: b(4, 3.4), spin: b(4, 3.7), sweep: b(5, 0.2), rise: blades.kept.rise, over: blades.kept.over,
  /** 切到她眼里 */
  eyes: b(5, 0.5),
  /** 刀尖一压、她刚要化烟、剑落下来钉住、切回来 */
  press: blades.kept.fall, slip: b(5, 1.75), wide: b(5, 1.7), pinned: blades.kept.hit,
  /** 刀回鞘；她挣两下；两手举杖朝天；黑光束顶上去 */
  sheathed: b(5, 2.7), tug: [b(5, 2.4), b(5, 2.8)], raise: b(5, 3.1), beam: b(5, 3.3),
  /** 居合到、陨石炸 */
  hit: b(6, 1), end: starts.trio,
} as const;

/** 居合前压低那一下的慢放：最慢那一两帧拇指把刀顶开，出来的时候人已经蹬出去了 */
export const slowest = cue.hit - 10 * frame;
export const slow = slowMotion({ from: cue.hit - 28 * frame, slowest, to: cue.hit + 2 * frame });
const act = slow.act;

/** 酒狐站在她西边两格多，居合以前退半步 */
const beside: V3 = [45.8, -111.6, 0], coiled: V3 = [44.9, -111.8, 0];
const foxPath = flowPath(([
  { t: starts.circle, p: toCircle.fox, speed: [2, 1.6, -0.6] }, { t: cue.cut, p: [58.95, -101.05, 0], speed: [2.6, 2, 0] }, { t: b(4, 2.9), p: [59.2, -100.85, 0] },
  { t: cue.in, p: beside, cut: true }, { t: cue.sweep, p: [45.7, -111.6, 0] }, { t: cue.wide, p: [45.5, -111.65, 0] }, { t: cue.pinned, p: [45.45, -111.67, 0] },
  { t: cue.sheathed, p: coiled }, { t: act(cue.hit) - 9 * frame, p: [44.82, -111.82, 0] }, { t: act(cue.hit), p: [46.72, -111.33, 0], speed: [22, 5.7, 0] }, { t: act(cue.end), p: toTrio.fox, speed: [5, 0.8, 0] },
] satisfies PathKey[]).map((k) => ({ ...k, p: onGround(k.p) })));
export const foxAt: PosAt = slow.play(foxPath);

/** 她：站着挨刀的假样子 → 化烟贴地飘十七格，往北绕一点（直着走会从镜头跟前擦过去、出画） → 红圈正中，一步不挪 → 挨刀往东北东飞 */
const herPath = flowPath(([
  { t: starts.circle, p: toCircle.her, speed: [0.4, 0, 0] }, { t: cue.smoke, p: [60.05, -100.45, 0.1], speed: [-10, 1, 0] }, { t: cue.smoke + 11 * frame, p: [54.6, -101.4, 0.1], speed: [-46, -17, 0] }, { t: cue.back - 1e-3, p: [meteorSpot[0], meteorSpot[1], 0.1], speed: [-4, -40, 0] },
  { t: cue.back, p: meteorSpot, cut: true }, { t: cue.slip, p: meteorSpot }, { t: cue.pinned, p: [48.12, -110.95, 0] }, { t: cue.pinned + 8 * frame, p: meteorSpot }, { t: act(cue.hit), p: meteorSpot, speed: [0, 0, 0] },
  { t: act(cue.hit) + 1e-3, p: meteorSpot, speed: [46, 14, 7] }, { t: act(cue.end), p: toTrio.her, speed: [8, 2.4, -2] },
] satisfies PathKey[]).map((k) => ({ ...k, p: onGround(k.p) })));
export const herAt: PosAt = slow.play(herPath);

/** 陨石：从北边天上斜着压向红圈正中，炸开的时候球心离地五格多，就在她杖尖前头。跟着慢放的钟走 */
const fallDir: V3 = [0.06, 0.42, 0.9], fallSpeed = 9;
export const burstAt: V3 = onGround([48.2, -107.8, 5.6]), rockSize = 4.4;
export const meteorAt = (t: number): V3 => { const s = (act(cue.hit) - act(Math.min(t, cue.hit))) * fallSpeed; return [burstAt[0] + fallDir[0] * s, burstAt[1] + fallDir[1] * s, burstAt[2] + fallDir[2] * s]; };

/** 她抬头看见的那一镜单独一套：眼睛在哪、朝哪看、陨石离她多远（另一颗，一路压到跟前，最后几帧占住画面上半） */
export const herEye: V3 = onGround([meteorSpot[0], meteorSpot[1] - 0.1, 1.62]);
const skyward = (upDeg: number): V3 => { const a = (upDeg * Math.PI) / 180; return [0, Math.cos(a), Math.sin(a)]; };
const looming = (t: number) => clamp01((t - cue.eyes) / (cue.wide - cue.eyes));
/** 视线：先对着陨石，后半往下低 9 度，陨石就到了上半 */
export const gazeAt = (t: number): V3 => skyward(58 - 9 * smoothstep01(clamp01((looming(t) - 0.35) / 0.65)));
export const loomAt = (t: number): V3 => { const d = skyward(58), far = 17.5 - 10.3 * looming(t); return [herEye[0] + d[0] * far, herEye[1] + d[1] * far, herEye[2] + d[2] * far]; };
