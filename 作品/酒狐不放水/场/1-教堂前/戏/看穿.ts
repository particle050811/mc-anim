// 3 看穿（第 16～20 小节）：烟散开，亚波伦原样站着掸肩膀；满地断柱，一根没剩；酒狐喘着左右看，想不通；镜头替她往下看：从亚波伦脸前落到脚边，扎进基岩，顺着紫线掉进岩浆洞，找到藏着的那根黑曜石柱。纯数据。
import { lerpRig, type Cam } from '@engine/core/机位.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, easeOutCubic, mulberry32, smoothstep01 } from '@engine/core/数学.ts';
import type { PerformanceBar, PoseName } from '@库/角色/亚波伦/动作/亚波伦演出.ts';
import { floatOffsetAt } from '@库/角色/亚波伦/动作/悬停起伏.ts';
import type { GlowItem } from '@库/特效/命中火花状态.ts';
import { Puff } from '@库/特效/烟尘计划.ts';
import { pillar } from '../../../地点/教堂外/战场.ts';
import { herGesture } from '../../../角色/亚波伦小动作.ts';
import { dualRunHands, foxPoses, type FoxPose } from '../../../角色/酒狐姿势.ts';
import { moveTrack } from '../轨.ts';
import { b, perch, starts, toOrder, toReveal } from './交接.ts';
import { add, aspect, axes, breathe, cam, groundY, key, lift, progress, spline } from './小工具.ts';
import type { Act } from './类型.ts';

const [px, py] = perch;
const caught = b(19, 2), pop = b(19, 3);
const herWay = moveTrack(lift([{ t: toReveal.t, p: toReveal.her }, { t: toOrder.t, p: toOrder.her }])), floated = floatOffsetAt(caught);
/** 呲牙那一拍她定住不动（表情包本来就是一张静止图）：把演出系统叠上来的起伏抵掉 */
const herAt = (t: number): V3 => { const p = herWay(t); if (t < caught || t >= starts.order) return p; const f = floatOffsetAt(t); return [p[0] + floated[0] - f[0], p[1] + floated[1] - f[1], p[2] + floated[2] - f[2]]; };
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
const shaft: V3 = [px - 1.15, py - 1.5, 0];
/** 鬼脸硬切到她的脸：两边构图一样，两眼隔画面宽的 matchGap，高在画面中线往上半个画面高的 matchUp。鬼脸的眼照发光贴图量（两眼隔 6 像素、离顶 4.5 像素），她的照静帧量 */
const matchGap = 0.16, matchUp = 0.1;
/** 正对着一双眼睛的机位：eyes 是两眼正中，gap 两眼隔几格，from 是从眼睛往镜头去的水平方向 */
const facingEyes = (eyes: V3, gap: number, from: V3, fov: number, far = 1): Cam => {
  const half = gap / matchGap / 2 / aspect, d = (half / Math.tan((fov * Math.PI) / 360)) * far, z = eyes[2] - matchUp * half * far;
  return cam([eyes[0] + from[0] * d, eyes[1] + from[1] * d, z], [eyes[0], eyes[1], z], fov);
};
const ghostEyes: V3 = [px + 0.03, py - pillar.width / 2, pillar.y + 2.84], ghostGap = 0.375;
const dive = spline([
  [b(17, 3), cam([px - 1.75, py - 1.5, groundY + 2.72], [px, py, groundY + 2.62], 44)],
  [b(18, 0), cam([px - 1.9, py - 1.7, groundY + 1.7], [px, py, groundY + 1.15], 50)],
  [b(18, 0.9), cam([shaft[0] - 0.35, shaft[1] - 0.3, groundY + 0.5], [px, py, groundY - 0.7], 60)],
  [b(18, 1.7), cam([shaft[0], shaft[1], 3.4], [px, py, 0.6], 70)],
  [b(18, 2.6), cam([shaft[0] - 0.6, shaft[1] - 0.6, -1.4], [px, py, -6.4], 74)],
  [b(19, 0), cam([px - 8.2, py - 8.8, -3.4], [px, py, pillar.y - 0.6], 66)],
  [b(19, 0.5), cam([px - 4.6, py - 7.4, -4.8], [px, py, pillar.y + 1.4], 56)],
  [b(19, 1.15), facingEyes(ghostEyes, ghostGap, [0, -1, 0], 40, 1.4)],
  [b(19, 1.4), facingEyes(ghostEyes, ghostGap, [0, -1, 0], 40, 1.1)],
  [caught, facingEyes(ghostEyes, ghostGap, [0, -1, 0], 40)],
]);
/** 镜头落到她脚边时，脚底下那条紫线露出来：几成 */
export const footLink = (t: number) => (t < starts.order ? smoothstep01(clamp01((t - b(18, 0)) / 0.2)) : 0);

// 被发现了，她摆出那张呲牙的表情包（用户 12-23 给的图）：杖早松了手、浮在身边，两只方块手拿棱对着嘴角，翅膀半张着。脸在 角色/亚波伦表情.ts，动作在 亚波伦小动作.ts
const [herFront, herLeft] = axes(perch, toOrder.fox), herFeet = groundY + perch[2];
/** 她脸上一点：离身子中线往画面左边 side 格、离脚底 up 格。数是照静帧量的 */
const onHer = (side: number, up: number, front = 0.2): V3 => [px + herFront[0] * front + herLeft[0] * side, py + herFront[1] * front + herLeft[1] * side, herFeet + up];
const herEyes = onHer(0.06, 1.544), herGap = 0.135;
/** 3-05 定住半拍，镜头往后一弹，看得见杖自己浮在她身边 */
const grinShot = (t: number) => {
  const back = easeOutCubic(progress(t, pop, pop + 0.1)), close = facingEyes(herEyes, herGap, herFront, 30), far = 2.45 + 0.12 * progress(t, pop + 0.1, starts.order);
  return back <= 0 ? close : lerpRig(close, cam(onHer(0.02, 1.4, far), onHer(0.02, 1.36, 0), 34), back);
};
const grinning = (() => {
  // 从「两手捧着腮」那一拍切进来，一直到这一段完；后半截（把杖接回来）不要
  const g = herGesture('grin', caught - 0.62), holding = g.moves.findLast((m) => m.t <= caught)!;
  return { moves: [...g.moves.filter((m) => m.t <= caught), { ...holding, t: starts.order + 0.02 }, { t: starts.order + 0.05, pose: 'free' as const }], faces: [...g.faces.filter((f) => f.t < caught), { t: starts.order, face: 'smirk' as const, sec: 0.1 }] };
})();
/** 牙上那一闪：在她嘴的右上角，十字的一颗星 */
const glint = (t: number): GlowItem[] => {
  const u = (t - pop - 0.03) / 0.3;
  if (u <= 0 || u >= 1) return [];
  const k = Math.sin(Math.PI * Math.min(1, u * 1.6 > 1 ? 0.5 + (u - 0.625) / 0.75 : u * 0.8)), at = onHer(0.031, 1.495, 0.21);
  const ray = (dx: number, dz: number, w: number): GlowItem => ({ a: [at[0] - herLeft[0] * dx, at[1] - herLeft[1] * dx, at[2] - dz], b: [at[0] + herLeft[0] * dx, at[1] + herLeft[1] * dx, at[2] + dz], w, color: [1, 0.96, 0.86], alpha: 0.95 * k, hot: 1 });
  return [ray(0, 0.09 * k, 0.02), ray(0.07 * k, 0, 0.018), { a: at, w: 0.036 * k, color: [1, 0.98, 0.92], alpha: k, hot: 1 }];
};

/** 烟一散她正打着哈欠掸袖子，切走前斜眼瞥过来：砍了半天，她当没这回事 */
const yawning = herGesture('yawnDust', b(16, 0.2), 1.25);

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
    // 20:0 起伏放开，位置跳一下：打个断点，身子倾斜不拿跳前跳后的位置算速度
    at: herAt, cuts: [starts.order], bars: [bar(16, 0, '悬停', 0.1)],
    moves: [...yawning.moves, ...grinning.moves], faces: [...yawning.faces, { t: b(17, 0.6), face: 'bored', sec: 0.2 }, ...grinning.faces],
  },
  shots: [
    { name: '3-01', from: b(16), cam: (t) => { const her = herAt(t), [d, r] = axes(her, toOrder.fox), k = easeOutCubic(progress(t, b(16), b(16, 3))); return cam([her[0] + d[0] * (3.9 - 0.9 * k) + r[0] * 0.7, her[1] + d[1] * (3.9 - 0.9 * k) + r[1] * 0.7, her[2] + 0.75 + 0.35 * k], add(her, 0, 0, 1.62), 46); } },
    { name: '3-02', from: b(16, 3), cam: (t) => { const f = foxAt(b(17)), [d, r] = axes(f, perch), k = progress(t, b(16, 3), b(17, 1)); return cam([f[0] - d[0] * (13.5 - 1.2 * k) + r[0] * 3.4, f[1] - d[1] * (13.5 - 1.2 * k) + r[1] * 3.4, f[2] + 6.6 - 0.5 * k], [px - 5.5, py - 0.6, groundY + 1.7], 31); } },
    { name: '3-03', from: b(17, 1), cam: (t) => { const f = foxAt(b(17)), [d, r] = axes(f, perch), k = progress(t, b(17, 1), b(17, 3)); return cam([f[0] + d[0] * (2.1 - 0.25 * k) - r[0] * 0.75, f[1] + d[1] * (2.1 - 0.25 * k) - r[1] * 0.75, f[2] + 0.98], add(f, 0, 0, 1.16), 44); } },
    { name: '3-04', from: b(17, 3), cam: dive },
    { name: '3-05', from: caught, cam: grinShot },
  ],
  gusts: [{ sec: b(16, 0.2), at: [px, py, groundY], radius: 9, power: 0.7, kind: 'ring' }],
  glows: glint,
  lights: (t) => {
    const [d, r] = axes(toOrder.fox, perch), f = toOrder.fox;
    // 鬼脸的紫光还留在她脸上，从下往上，四分之一秒退掉
    if (t >= caught && t < caught + 0.4) return [{ at: onHer(0, 1, 0.6), color: '#a24dff', intensity: 7 * Math.exp(-(t - caught) * 9), distance: 2.4 }];
    return t >= b(17, 1) && t < b(17, 3) ? [{ at: [f[0] + d[0] * 2 + r[0] * 1.4, f[1] + d[1] * 2 + r[1] * 1.4, groundY + 1.5], color: '#ffb490', intensity: 16, distance: 7 }] : [];
  },
  sounds: [
    { asset: '音效/entity.player.attack.nodamage.2', 在: { sec: b(16, 1.9) }, peakDb: -22, name: '掸肩', 速率: 1.5 },
    { asset: '音效/entity.warden.heartbeat.1', 在: { sec: b(17, 1) }, peakDb: -12, name: '心跳1' }, { asset: '音效/entity.warden.heartbeat.2', 在: { sec: b(17, 3) }, peakDb: -11, name: '心跳2' },
    { asset: '音效/block.portal.trigger', 在: { sec: b(17, 3.4) }, peakDb: -13, name: '往下坠', 速率: 1.25, end: { 长秒: 2.6 }, fadeOutSec: 0.5 },
    { asset: '音效/block.chain.hit.2', 在: { sec: b(19, 0) }, peakDb: -9, name: '锁链1', 速率: 0.55 }, { asset: '音效/block.chain.hit.5', 在: { sec: b(19, 1) }, peakDb: -12, name: '锁链2', 速率: 0.62 },
    { asset: '音效/entity.warden.heartbeat.3', 在: { sec: b(19, 0) }, peakDb: -9, name: '心跳3' }, { asset: '音效/entity.experience_orb.pickup', 在: { sec: pop + 0.02 }, peakDb: -10, name: '牙上叮一下', 速率: 1.7 },
  ],
};
