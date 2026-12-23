// 3 看穿（第 16～20 小节）：烟散开，亚波伦原样站着掸肩膀；满地断柱，一根没剩；酒狐喘着左右看，想不通；镜头替她往下看：从亚波伦脸前落到脚边，扎进基岩，顺着紫线掉进岩浆洞，找到藏着的那根黑曜石柱。纯数据。
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, easeOutCubic, mulberry32, smoothstep01 } from '@engine/core/数学.ts';
import type { PerformanceBar, PoseName } from '@库/角色/亚波伦/动作/亚波伦演出.ts';
import { Puff } from '@库/特效/烟尘计划.ts';
import { pillar } from '../../../地点/教堂外/战场.ts';
import { dualRunHands, foxPoses, type FoxPose } from '../../../角色/酒狐姿势.ts';
import { moveTrack } from '../轨.ts';
import { b, perch, starts, toOrder, toReveal } from './交接.ts';
import { add, axes, breathe, cam, groundY, key, lift, progress, spline } from './小工具.ts';
import type { Act } from './类型.ts';

const [px, py] = perch;
const herAt = moveTrack(lift([{ t: toReveal.t, p: toReveal.her }, { t: toOrder.t, p: toOrder.her }]));
const foxAt = moveTrack(lift([{ t: toReveal.t, p: toReveal.fox }, { t: b(16, 1), p: toOrder.fox, ease: 'fling' }, { t: toOrder.t, p: toOrder.fox }]));
const bar = (bars: number, beat: number, pose: PoseName, sec = 0.28): PerformanceBar => ({ start: b(bars, beat), dest: b(bars, beat) + sec, pose });

/** 喘着往两边看：先左后右，再抬头盯住她 */
const lookAround = (t: number): FoxPose => {
  const p = breathe('pant', 5)(t), side = smoothstep01(clamp01((t - b(17, 1)) / 0.16)) * 46 - smoothstep01(clamp01((t - b(17, 1.9)) / 0.18)) * 92 + smoothstep01(clamp01((t - b(17, 2.75)) / 0.16)) * 46;
  const up = smoothstep01(clamp01((t - b(17, 0.4)) / 0.4));
  return { ...p, bend: p.bend - 14 * up, head: [p.head[0] + 15 * up, p.head[1] + side, p.head[2] + side * 0.09] };
};

/** 上一段最后那一下炸起来的烟：正好糊住她，被风从左往右扯开，最先走的是镜头前这几团 */
export const smoke = (() => {
  const rand = mulberry32(1603), [d, r] = axes(perch, toOrder.fox), ground = groundY;
  return Array.from({ length: 74 }, (_, i) => {
    const near = i / 74, ahead = 0.2 + 2.9 * near + 0.5 * rand(), side = (rand() - 0.62) * 4.4, h = 0.2 + rand() * 2.9;
    return new Puff({
      sec: b(15, 2.6) + rand() * 0.25, p: [px + d[0] * ahead + r[0] * side, py + d[1] * ahead + r[1] * side, ground + h], v: [r[0] * (2.2 + 3 * rand()) + d[0] * 0.5, r[1] * (2.2 + 3 * rand()) + d[1] * 0.5, 0.4 * rand()],
      drag: 0.35, rise: 0.35, r0: 0.7 + 0.4 * rand(), r1: 1.5 + 0.9 * rand(), grow: 0.5, life: 1.15 + 1.0 * (1 - near) + 0.35 * rand(), alpha: 0.62, fadeIn: 0.05, fadeOut: 0.5,
      color: [0.44, 0.36, 0.4], colorEnd: [0.3, 0.22, 0.26], angle: rand() * 6.28, spin: (rand() - 0.5) * 0.9, tex: i % 4, floor: ground, stretch: 0.16,
    });
  });
})();

/** 3-04 观察者视角：从她脸前落到脚边，扎进基岩，顺着紫线掉进洞里，往后甩开看清全貌，再扑到柱子上那张鬼脸跟前 */
const shaft: V3 = [px - 1.15, py - 1.5, 0], face = pillar.y + 2.45;
const dive = spline([
  [b(17, 3), cam([px - 1.75, py - 1.5, groundY + 2.72], [px, py, groundY + 2.62], 44)],
  [b(18, 0), cam([px - 1.9, py - 1.7, groundY + 1.7], [px, py, groundY + 1.15], 50)],
  [b(18, 0.9), cam([shaft[0] - 0.35, shaft[1] - 0.3, groundY + 0.5], [px, py, groundY - 0.7], 60)],
  [b(18, 1.7), cam([shaft[0], shaft[1], 3.4], [px, py, 0.6], 70)],
  [b(18, 2.6), cam([shaft[0] - 0.6, shaft[1] - 0.6, -1.4], [px, py, -6.4], 74)],
  [b(19, 0), cam([px - 8.2, py - 8.8, -3.4], [px, py, pillar.y - 0.6], 66)],
  [b(19, 1.4), cam([px - 6.2, py - 9.8, -4.6], [px, py, pillar.y + 0.6], 60)],
  [b(19, 3), cam([px - 1.5, py - 4.1, face - 0.75], [px - 0.02, py, face - 0.12], 48)],
  [b(20) + 0.05, cam([px - 0.7, py - 2.75, face - 0.62], [px, py, face + 0.02], 44)],
]);
/** 镜头落到她脚边时，脚底下那条紫线露出来：几成 */
export const footLink = (t: number) => (t < starts.order ? smoothstep01(clamp01((t - b(18, 0)) / 0.2)) : 0);

export const reveal: Act = {
  name: '看穿', from: starts.reveal, to: starts.order,
  fox: {
    at: foxAt,
    poses: [key(b(16, 0.6), { ...foxPoses.skid, ...dualRunHands }), key(b(16, 2.2), lookAround), key(b(18), lookAround), key(b(19, 2), breathe('pant', 3)), key(b(19, 3.4), 'stare')],
    faces: [{ t: b(16), face: 'fierce' }, { t: b(16, 2), face: 'tired' }, { t: b(17, 1.7), face: 'puzzled', sec: 0.2 }],
    gear: () => ({ hold: 'both', weapon: 'dual', sheaths: true }),
    eyesOn: [[b(16), b(20)]],
  },
  her: {
    at: herAt, bars: [bar(16, 0, '悬停', 0.1), bar(19, 3.6, '指向', 0.3)],
    moves: [{ t: b(16, 1.1), pose: 'free' }, { t: b(16, 1.9), pose: 'dust' }, { t: b(16, 2.4), pose: 'dust' }, { t: b(17, 0.4), pose: 'free' }],
    faces: [{ t: b(16), face: 'bored' }, { t: b(16, 0.9), face: 'yawn', sec: 0.16 }, { t: b(16, 2.1), face: 'side', sec: 0.16 }, { t: b(17, 0.6), face: 'bored', sec: 0.2 }],
  },
  shots: [
    { name: '3-01', from: b(16), cam: (t) => { const her = herAt(t), [d, r] = axes(her, toOrder.fox), k = easeOutCubic(progress(t, b(16), b(16, 3))); return cam([her[0] + d[0] * (3.9 - 0.9 * k) + r[0] * 0.7, her[1] + d[1] * (3.9 - 0.9 * k) + r[1] * 0.7, her[2] + 0.75 + 0.35 * k], add(her, 0, 0, 1.62), 46); } },
    { name: '3-02', from: b(16, 3), cam: (t) => { const f = foxAt(b(17)), [d, r] = axes(f, perch), k = progress(t, b(16, 3), b(17, 1)); return cam([f[0] - d[0] * (13.5 - 1.2 * k) + r[0] * 3.4, f[1] - d[1] * (13.5 - 1.2 * k) + r[1] * 3.4, f[2] + 6.6 - 0.5 * k], [px - 5.5, py - 0.6, groundY + 1.7], 31); } },
    { name: '3-03', from: b(17, 1), cam: (t) => { const f = foxAt(b(17)), [d, r] = axes(f, perch), k = progress(t, b(17, 1), b(17, 3)); return cam([f[0] + d[0] * (2.1 - 0.25 * k) - r[0] * 0.75, f[1] + d[1] * (2.1 - 0.25 * k) - r[1] * 0.75, f[2] + 0.98], add(f, 0, 0, 1.16), 44); } },
    { name: '3-04', from: b(17, 3), cam: dive },
  ],
  gusts: [{ sec: b(16, 0.2), at: [px, py, groundY], radius: 9, power: 0.7, kind: 'ring' }],
  lights: (t) => {
    const [d, r] = axes(toOrder.fox, perch), f = toOrder.fox;
    return t >= b(17, 1) && t < b(17, 3) ? [{ at: [f[0] + d[0] * 2 + r[0] * 1.4, f[1] + d[1] * 2 + r[1] * 1.4, groundY + 1.5], color: '#ffb490', intensity: 16, distance: 7 }] : [];
  },
  sounds: [
    { asset: '音效/entity.player.attack.nodamage.2', 在: { sec: b(16, 1.9) }, peakDb: -22, name: '掸肩', 速率: 1.5 },
    { asset: '音效/entity.warden.heartbeat.1', 在: { sec: b(17, 1) }, peakDb: -12, name: '心跳1' }, { asset: '音效/entity.warden.heartbeat.2', 在: { sec: b(17, 3) }, peakDb: -11, name: '心跳2' },
    { asset: '音效/block.portal.trigger', 在: { sec: b(17, 3.4) }, peakDb: -13, name: '往下坠', 速率: 1.25, end: { 长秒: 2.6 }, fadeOutSec: 0.5 },
    { asset: '音效/block.chain.hit.2', 在: { sec: b(19, 0) }, peakDb: -9, name: '锁链1', 速率: 0.55 }, { asset: '音效/block.chain.hit.5', 在: { sec: b(19, 1) }, peakDb: -12, name: '锁链2', 速率: 0.62 },
    { asset: '音效/entity.warden.heartbeat.3', 在: { sec: b(19, 0) }, peakDb: -9, name: '心跳3' }, { asset: '音效/entity.warden.heartbeat.4', 在: { sec: b(19, 3) }, peakDb: -8, name: '心跳4' },
  ],
};
