// 7 世界斩（第 33～41 小节）：重拍上出刀，整个维度从中间劈成两半往两边漂开，断面全是星空；她被裂口吞进去，生死不知（用户 12-23：不给倒地的镜头）；过很久星空褪掉，露出被劈开的方块。纯数据。
import { easeInOutSine, easeOutCubic, clamp01, lerp, smoothstep01 } from '@engine/core/数学.ts';
import type { PerformanceBar, PoseName } from '@库/角色/亚波伦/动作/亚波伦演出.ts';
import { groundQuake, swingWhoosh, wallSmash } from '@库/音效/打击音效.ts';
import type { HalfPose } from '../../../地点/下界剖面/剖面.tsx';
import { moveTrack } from '../轨.ts';
import { b, perch, slashSpot, starts, toCut } from './交接.ts';
import { bladeColor, cam, groundY, key, lift, progress, spline, swing } from './小工具.ts';
import { coiled } from './蓄势.ts';
import type { Act } from './类型.ts';

const [, py] = perch, sx = slashSpot[0];
/** 出刀的那一刻：重拍 */
export const slashAt = toCut.t;
/** 世界裂开的那一下：第二拍 */
export const openAt = b(33, 2);
/** 她被裂口吞掉 */
export const swallowed = slashAt + 0.48;

const herAt = moveTrack(lift([{ t: slashAt, p: toCut.her }, { t: starts.end, p: toCut.her }]));
const foxAt = moveTrack(lift([{ t: slashAt, p: toCut.fox }]));
const bar = (bars: number, beat: number, pose: PoseName, sec = 0.28, ease?: '线性'): PerformanceBar => ({ start: b(bars, beat), dest: b(bars, beat) + sec, pose, ease });

// ── 维度外面看的大全景 ──
/** 镜头在维度外面的那一段：天、灯、地都换成 劈开/大全景.tsx 自己的 */
export const outsideSpan = [b(34), b(35, 1)] as const;
export const outsideAt = (t: number) => t >= outsideSpan[0] && t < outsideSpan[1];
/** 两半绕着东头往外翻，像翻开一本书：西头张得大，两片断面都朝着镜头；上沿再往外倒一点。南边那半往下沉 */
export const outsidePose = (side: 'north' | 'south', t: number): HalfPose => {
  const k = progress(t, openAt - 0.25, outsideSpan[1] + 0.9), open = 1 - (1 - k) ** 2.6, s = side === 'north' ? 1 : -1;
  return { move: [0, s * 17 * open, side === 'north' ? 2.5 * open : -13 * open], roll: -s * 4.5 * open, pitch: side === 'north' ? 1.1 * open : -1.9 * open, yaw: -s * 17.5 * open, pivot: [224, py, -57] };
};
/** 从裂口里倒退着冲出去，前快后慢，停下来以后还在慢慢往外漂 */
export const outsideCam = (t: number) => {
  const k = progress(t, outsideSpan[0], outsideSpan[1] + 0.25), out = 1 - (1 - k) ** 3.1, rise = easeInOutSine(clamp01(k * 1.15));
  return cam([lerp(-64, -330, out), lerp(py, py - 9, rise), lerp(-46, 34, rise)], [lerp(100, 24, out), py - 1.5 * rise, lerp(-57, -50, rise)], lerp(68, 55, out), lerp(-3.5, 0, out));
};

export const worldCut: Act = {
  name: '世界斩', from: starts.worldCut, to: starts.end,
  fox: {
    at: foxAt,
    poses: [key(slashAt, coiled), key(slashAt + 0.07, 'worldEnd', 'snap'), key(b(36, 0), 'worldEnd'), key(b(36, 1), 'noto'), key(b(36, 2.4), 'noto'), key(b(37, 0), 'stare'), key(b(41), 'stare')],
    faces: [{ t: b(33), face: 'fierce' }, { t: b(36), face: 'calm' }],
    gear: (t) => ({ hold: t < b(36, 1.4) ? 'R' : 'none', weapon: 'infinity', sheaths: true }),
    yaw: () => -90,
    trails: [{ ...swing(slashAt, 'R', bladeColor.infinity), weapon: 'infinity' }],
  },
  her: { at: herAt, bars: [bar(33, 0.2, '后仰闪', 0.12, '线性')], gone: [[swallowed, starts.end + 1]] },
  shots: [
    { name: '7-01', from: b(33) - 0.02, cam: (t) => { const k = easeOutCubic(progress(t, b(33), b(34))); return cam([sx - 5.2 - 2.8 * k, py - 2.6, groundY + 1.4 + 1.6 * k], [sx + 30, py, groundY + 9 - 2 * k], 70); } },
    { name: '7-04', from: outsideSpan[0], cam: outsideCam },
    { name: '7-05', from: outsideSpan[1], cam: spline([
      [outsideSpan[1], cam([41, py - 0.8, 15], [54, py + 0.3, -3], 64)], [b(35, 2), cam([44.5, py - 0.4, 1.5], [53, py + 0.4, -6.4], 58)], [b(36), cam([46.8, py - 0.2, -3.6], [52.6, py + 0.6, -6.6], 50)],
    ]) },
    { name: '7-06', from: b(36), cam: (t) => { const k = progress(t, b(36), b(37)); return cam([sx + 2.7 - 0.3 * k, py - 1.9, groundY + 1.05], [sx, py + 0.1, groundY + 1.12], 50); } },
    { name: '7-07', from: b(37), cam: (t) => { const k = progress(t, b(37), b(39)); return cam([sx - 6.7 + 0.8 * k, py - 14.5 + 0.6 * k, groundY + 8.6], [sx + 18, py + 2.4, -2.4], 54); } },
    { name: '7-08', from: b(39), cam: (t) => { const k = progress(t, b(39), b(41)); return cam([42.6 + 0.9 * k, py - 3.3, 4.8 - 0.4 * k], [53.6, py + 2.2, -4.4], 64); } },
  ],
  impacts: [{ sec: slashAt + 0.14, strength: 0.045, durationSec: 1.4 }],
  // 重拍上先劈下去，地裂开的轰跟在后面；酒狐收刀一下
  sounds: [
    ...swingWhoosh(slashAt, { heavy: true, gainDb: 0 }), ...wallSmash(slashAt + 0.14, { gainDb: -2 }), ...groundQuake(b(33, 1), { gainDb: -2 }),
    { asset: '音效/诡厄巫法/goety.thunder_strike_fast.1', 在: { sec: slashAt + 0.05 }, peakDb: -8, name: '劈' }, { asset: '音效/block.glass.break.1', 在: { sec: b(35, 1) }, peakDb: -10, name: '柱子裂', 速率: 0.7 }, { asset: '音效/block.amethyst_block.break.2', 在: { sec: b(35, 1) }, peakDb: -10, name: '柱子裂开' },
    { asset: '音效/irons_spellbooks.entity.citadel_keeper.sword_impact.2', 在: { sec: b(36, 2.4) }, peakDb: -15, name: '收刀', 速率: 1.6 },
  ],
};

/** 断面上的星空还剩多少（1 盖满、0 褪完） */
export const coverAt = (t: number) => 1 - smoothstep01(clamp01((t - b(39, 0)) / (b(40, 2.4) - b(39, 0))));
/** 星空自己流动的钟 */
export const cosmicClock = (t: number) => t - slashAt;
/** 藏在底下的柱子裂开几成 */
export const splitAt = (t: number) => clamp01((t - b(35, 1)) / 0.7);
