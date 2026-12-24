// 3 看穿（第 17～20 小节）：大招也没伤着她。酒狐转过身来，喘着往两边看满地断柱，眼睛最后停在她的靴子上：她从头到尾没挪过一步。镜头替酒狐往下看：从她脚尖钻进基岩，顺着竖井掉进岩浆洞，找到藏着的那根黑曜石柱；头顶当的一声，洞顶划过一道蓝线，是酒狐在上面剁，剁不开。末了硬切到她被发现的脸。纯数据。
// 蓝线和掉下来的渣要照着洞顶一格格走，画在 看穿-画面.tsx。
import { lerpRig, type Cam } from '@engine/core/机位.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, easeOutCubic, lerp, rad, smoothstep01 } from '@engine/core/数学.ts';
import type { PerformanceBar, PoseName } from '@库/角色/亚波伦/动作/亚波伦演出.ts';
import type { FxLight } from '@库/特效/动态光.tsx';
import type { GlowItem } from '@库/特效/命中火花状态.ts';
import { pillar } from '../../../地点/教堂外/战场.ts';
import { herGesture } from '../../../角色/亚波伦小动作.ts';
import { foxFaces, type FaceKey } from '../../../角色/酒狐表情.ts';
import { foxPoses, foxStand, type FoxPose } from '../../../角色/酒狐姿势.ts';
import { Lamp } from '../../../特效/逐帧件.ts';
import { headingOf, moveTrack } from '../轨.ts';
import { b, onGround, perch, starts, toOrder, toReveal } from './交接.ts';
import { add, aspect, axes, breathe, cam, flowing, groundY, key, lift, progress, spline } from './小工具.ts';
import type { Act } from './类型.ts';

/** 她两脚踩着的地方：柱子正上方的基岩面，这一段一动不动 */
const [px, py] = perch, herFeet: V3 = onGround([px, py, 0]);
const foxAt = moveTrack(lift([{ t: toReveal.t, p: toReveal.fox }, { t: b(18), p: toOrder.fox, ease: 'smooth' }, { t: toOrder.t, p: toOrder.fox }]));
const bar = (bars: number, beat: number, pose: PoseName, sec = 0.28): PerformanceBar => ({ start: b(bars, beat), dest: b(bars, beat) + sec, pose });

// ── 3-01 背对着她喘，回过头去，眼睛停在她的靴子上 ──
/** 靴子上的紫纹亮一下，酒狐的眼睛跟着就过去了 */
const bootsAt = b(17, 1);
const [toHer, right] = axes(toReveal.fox, perch), facingHer = headingOf(toHer[0], toHer[1]);
/** 身子、脸各朝哪：离「背对着她」几度，正的往酒狐自己左手边。先瞥一眼左手边的断柱，再从右肩上回过头去；身子只跟着拧开一点，脸始终让镜头看得见 */
const bodyTurn = flowing([[b(17) - 0.3, 4], [b(17) + 0.1, 0], [b(17) + 0.44, -20], [b(18), -24]], 0.06);
const gaze = flowing([[b(17) - 0.3, 6], [b(17) + 0.05, 22], [b(17) + 0.13, 20], [b(17) + 0.42, -36], [b(18), -40]], 0.045);
/** 眼珠抢在头前面：往右、再往下找到靴子 */
const lookX = flowing([[b(17), 0.5], [b(17) + 0.1, 0.4], [b(17) + 0.2, -0.85], [b(17) + 0.42, -0.9], [b(18), -0.95]], 0.02), lookY = flowing([[b(17), -0.1], [bootsAt + 0.02, 0.05], [bootsAt + 0.08, -0.75], [b(18), -0.75]], 0.012);
/** 认出来那一刻气也不喘了 */
const gasping = (t: number) => 1 - smoothstep01(clamp01((t - bootsAt) / 0.12));
const panting = foxStand(16.6, [2.6, 2.6], [-3.4, 2.8], { ...foxPoses.pant, pitch: -5, bend: 20, twist: 0, head: [12, 0, 0], armR: [-20, 0, 20, 12], armL: [-22, 0, -20, 12] });
const looking = (t: number): FoxPose => {
  const k = gasping(t) * Math.sin(t * 9.4), turn = gaze(t) - bodyTurn(t), twist = 0.35 * turn, still = 1 - gasping(t);
  return { ...panting, bend: panting.bend + 4 * k - 6 * still, twist, head: [panting.head[0] - 3 * k - 2 * still, turn - twist, 0.05 * turn], armR: [panting.armR[0] + 2 * k, 0, panting.armR[2], panting.armR[3]], armL: [panting.armL[0] + 2 * k, 0, panting.armL[2], panting.armL[3]], ears: lerp(0.9, 0.1, still) };
};
/** 从酒狐脸前十格、偏她右手边，用长焦压过去：右边是酒狐的脸，左边隔着十六格是她整个人，靴子就在画面左下角 */
const backShot = (t: number): Cam => {
  const k = progress(t, b(17), b(17, 2)), f = onGround(toReveal.fox), eye: V3 = [f[0] - toHer[0] * 10 - right[0] * 1.4, f[1] - toHer[1] * 10 - right[1] * 1.4, groundY + 1.55];
  return cam(eye, [f[0] - right[0] * 0.37, f[1] - right[1] * 0.37, groundY + 1.32], 6.1 - 0.5 * k);
};
/** 靴子上那圈紫纹：心跳那一下亮起来，再慢慢落回去 */
export const bootPulse = (t: number) => (t < bootsAt - 0.03 || t > b(18) ? 0 : 0.8 * smoothstep01((t - bootsAt + 0.03) / 0.05) * Math.exp(-Math.max(0, t - bootsAt - 0.05) / 0.5));

// ── 3-02 从她脚尖一直往下 ──
/** 上面那一刀剁在基岩上；蓝线从西头划到东头用几秒，划完多久灭干净 */
export const chopAt = b(18, 3);
export const scratch = { draw: 0.12, fade: 0.62 } as const;
/** 不死心，再剁一刀：观众看着她的脸、听见这一声，下一镜切过去刀正好弹起来 */
const chopAgain = b(19, 3.8);
/** 第 20 小节第一拍的酒狐：右手的刀刚从基岩上弹回来，甩在身后，人被顶得往后让，左手已经空出来。下单从这个姿势接 */
export const bounced: FoxPose = foxStand(15.2, [-7.6, 2.2], [6.2, 2], { pitch: 16, bend: -4, twist: 10, head: [-8, -10, 6], armR: [-128, 0, 52, 30], aimR: [0.62, -0.62, 0.48, 0.3, 0.6, 0.7], armL: [-84, 10, -10, 62], ears: 0.7 });
/** 蓝线亮几成：划的时候最亮，抖一下，慢慢灭 */
export const scratchLight = (t: number) => { const u = t - chopAt; return u < 0 || u > scratch.draw + scratch.fade ? 0 : u < scratch.draw ? 1 : Math.max(1 - (u - scratch.draw) / 0.07, 0.75 * Math.exp(-(((u - scratch.draw - 0.12) / 0.06) ** 2)), 0.34 * (1 - smoothstep01((u - scratch.draw) / scratch.fade))); };
/** 镜头从哪往哪看：离柱心往东、往北几格，场景高度，朝哪（正东往北几度）、抬头几度，视角 */
const aimed = (east: number, north: number, z: number, yaw: number, pitch: number, fov: number): Cam => {
  const pos: V3 = [px + east, py + north, z], level = 4 * Math.cos(rad(pitch));
  return cam(pos, [pos[0] + level * Math.cos(rad(yaw)), pos[1] + level * Math.sin(rad(yaw)), z + 4 * Math.sin(rad(pitch))], fov);
};
/** 鬼脸硬切到她的脸：两边构图一样，两眼隔画面宽的 matchGap，高在画面中线往上半个画面高的 matchUp。鬼脸的眼照发光贴图量（两眼隔 6 像素、离顶 4.5 像素），她的照静帧量 */
const matchGap = 0.16, matchUp = 0.1;
/** 正对着一双眼睛的机位：eyes 是两眼正中，gap 两眼隔几格，from 是从眼睛往镜头去的水平方向，far 是退到几倍远 */
const facingEyes = (eyes: V3, gap: number, from: V3, fov: number, far = 1): Cam => {
  const half = gap / matchGap / 2 / aspect, d = (half / Math.tan(rad(fov) / 2)) * far, z = eyes[2] - matchUp * half * far;
  return cam([eyes[0] + from[0] * d, eyes[1] + from[1] * d, z], [eyes[0] - from[0] * (4 - d), eyes[1] - from[1] * (4 - d), z], fov);
};
const ghostEyes: V3 = [px + 0.03, py - pillar.width / 2, pillar.y + 2.84], ghostFace = (far: number) => facingEyes(ghostEyes, 0.375, [0, -1, 0], 40, far);
const caught = b(19, 1), pop = b(19, 2);
/** 竖井往南错开紫线，洞里退到柱子西南；18:2.5 起几乎不动，等头顶那一声，看清了再推到鬼脸跟前。离石头多远、每帧转几度是照地下洞的格子一帧帧量过的 */
const dive = spline([
  [b(17, 2), aimed(-2.2, -2.1, groundY + 1.25, 43, -6, 46)],
  [b(17, 2.8), aimed(-1.7, -1.8, groundY + 0.72, 46, -13, 50)],
  [b(17, 3.5), aimed(-1.05, -1.45, groundY + 0.2, 52, -27, 58)],
  [b(18, 0.1), aimed(-0.8, -1.25, 4.3, 57, -44, 67)],
  [b(18, 0.6), aimed(-0.8, -1.3, 1.1, 61, -50, 72)],
  [b(18, 1.1), aimed(-1.1, -2.7, -2.1, 66, -41, 73)],
  [b(18, 1.8), aimed(-1.7, -5.8, -5.9, 72, -15, 71)],
  [b(18, 2.5), aimed(-2.1, -8.3, -8.7, 75, 11, 68)],
  [b(18, 3), aimed(-2.2, -8.9, -9.4, 76, 17.5, 67)],
  [b(18, 3.6), aimed(-2.1, -8.9, -9.4, 76.5, 18, 66)],
  [b(19, 0.25), aimed(-0.7, -5, -6.9, 86, 7, 50)],
  [b(19, 0.58), ghostFace(1.42)],
  [b(19, 0.8), ghostFace(1.1)],
  [caught, ghostFace(1)],
]);
/** 镜头扎进地面、进洞的时刻：底噪跟着换 */
export const sinkAt = b(17, 3.6), caveAt = b(18, 1.2);
/** 镜头落到她脚边时，脚底下那条紫线露出来：几成 */
export const footLink = (t: number) => (t < starts.order ? smoothstep01(clamp01((t - b(17, 2.7)) / 0.2)) : 0);

// ── 3-03 被发现了 ──
// 她摆出那张呲牙的表情包（用户 12-23 给的图）：杖早松了手、浮在身边，两只方块手拿棱对着嘴角，翅膀半张着。脸在 角色/亚波伦表情.ts，动作在 亚波伦小动作.ts
const [herFront, herLeft] = axes(perch, toOrder.fox);
/** 她脸上一点：离身子中线往画面左边 side 格、离脚底 up 格。数是照静帧量的 */
const onHer = (side: number, up: number, front = 0.2): V3 => [px + herFront[0] * front + herLeft[0] * side, py + herFront[1] * front + herLeft[1] * side, herFeet[2] + up];
const herEyes = onHer(0.06, 1.544), herGap = 0.135;
/** 定住半拍，镜头往后一弹，看得见杖自己浮在她身边 */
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

// ── 光 ──
const lights = (t: number): FxLight[] => {
  // 鬼脸的紫光还留在她脸上，从下往上，四分之一秒退掉
  if (t >= caught) return t < caught + 0.4 ? [new Lamp(onHer(0, 1, 0.6), '#a24dff', 7 * Math.exp(-(t - caught) * 9), 2.4)] : [];
  // 蓝线划到哪亮到哪，划完整道照着洞顶；柱子朝镜头这面另补一盏，暗处认得出它有多高
  if (t >= b(18, 1.6)) {
    const lit = scratchLight(t), run = clamp01((t - chopAt) / scratch.draw), rim = new Lamp([px - 1.6, py - 3, pillar.y + 2.2], '#b493ff', 26 * smoothstep01((t - b(18, 1.6)) / 0.3), 6);
    return lit <= 0.01 ? [rim] : [rim, ...[-8, 0, 8].map((east) => new Lamp([px + east, py + 2.5, -0.5], '#5aa8ff', 70 * lit * clamp01((run * 24 - 12 - east) / 3 + 1), 12))];
  }
  if (t < b(17) || t >= b(17, 2)) return [];
  const f = onGround(toReveal.fox);
  return [new Lamp(add(f, -toHer[0] * 1.8 - right[0] * 1.6, -toHer[1] * 1.8 - right[1] * 1.6, 1.9), '#ffc0a0', 13, 6), new Lamp(add(herFeet, -toHer[0] * 0.5, -toHer[1] * 0.5, 0.35), '#a24dff', 1.5 + 12 * bootPulse(t), 2.4)];
};

/** 眼睛一路跟着看的地方走；认出来以后睁大，嘴慢慢合上 */
const looks: readonly FaceKey[] = Array.from({ length: 27 }, (_, i): FaceKey => {
  const t = b(17) + (i * 2) / 60, k = smoothstep01((t - bootsAt - 0.03) / 0.14);
  return { t, sec: 2 / 60, face: { ...foxFaces.tired, panting: k < 0.5, lidR: lerp(0.3, 0.02, k), lidL: lerp(0.3, 0.02, k), brow: lerp(0.05, 0.4, k), frown: lerp(-0.55, 0.1, k), gape: lerp(1, 0.5, k), look: [lookX(t), lookY(t)], pupil: lerp(1, 0.8, k), sweat: 1, steady: true } };
});

export const reveal: Act = {
  name: '看穿', from: starts.reveal, to: starts.order,
  fox: {
    at: foxAt,
    yaw: (t) => facingHer + (t < b(17, 2.5) ? 180 + bodyTurn(t) : 0),
    poses: [
      key(b(17), looking), key(b(17, 2.5), looking), key(b(18, 1), breathe('pant', 3)), key(chopAt - 0.24, 'chopWind'), key(chopAt, 'chopEnd', 'in'), key(b(19, 0.6), breathe('pant', 3)),
      key(chopAgain - 0.24, 'chopWind'), key(chopAgain, 'chopEnd', 'in'), key(toOrder.t, bounced, 'out'),
    ],
    faces: looks,
    gear: (t) => ({ hold: t < b(17, 2.5) ? 'none' : 'R', weapon: 'dual', sheaths: true }),
  },
  her: {
    at: () => herFeet, bars: [bar(17, 0, '站立', 0.1)],
    moves: grinning.moves, faces: [{ t: b(17), face: 'bored', sec: 0.2 }, ...grinning.faces],
    wings: [{ t: b(17), pose: 'half' }, { t: b(18, 3), pose: 'half' }, { t: b(19), pose: 'body' }],
  },
  shots: [{ name: '3-01', from: b(17), cam: backShot }, { name: '3-02', from: b(17, 2), cam: dive }, { name: '3-03', from: caught, cam: grinShot }],
  impacts: [{ sec: chopAt, strength: 0.02, durationSec: 0.3 }, { sec: chopAgain, strength: 0.007, durationSec: 0.2 }],
  glows: glint,
  lights,
  sounds: [
    { asset: '音效/entity.warden.heartbeat.1', 在: { sec: bootsAt }, peakDb: -11, name: '心跳1' }, { asset: '音效/entity.warden.heartbeat.2', 在: { sec: b(17, 2.8) }, peakDb: -11, name: '心跳2' },
    { asset: '音效/block.portal.trigger', 在: { sec: b(17, 2.6) }, peakDb: -13, name: '往下坠', 速率: 1.25, end: { 长秒: 2.6 }, fadeOutSec: 0.5 },
    { asset: '音效/block.anvil.land', 在: { sec: chopAt }, peakDb: -5, name: '剁在基岩上', 速率: 0.74 }, { asset: '音效/block.metal.hit.3', 在: { sec: chopAt }, peakDb: -9, name: '刀弹开', 速率: 0.8 },
    { asset: '音效/block.deepslate.break.2', 在: { sec: chopAt + 0.01 }, peakDb: -9, name: '石头闷响', 速率: 0.55 },
    // 再剁一刀：这回在地面上听，离得近、更脆，尾音盖过切镜
    { asset: '音效/block.anvil.land', 在: { sec: chopAgain }, peakDb: -7, name: '又剁一刀', 速率: 0.92 }, { asset: '音效/block.metal.hit.3', 在: { sec: chopAgain }, peakDb: -10, name: '刀又弹开', 速率: 1 },
    ...[0.16, 0.3, 0.47, 0.6].map((late, i) => ({ asset: `音效/block.gravel.hit.${i + 1}`, 在: { sec: chopAt + late }, peakDb: -20 - 2 * i, name: `掉渣${i}`, 速率: 1.2 })),
    { asset: '音效/block.chain.hit.2', 在: { sec: b(19, 0) }, peakDb: -9, name: '锁链1', 速率: 0.55 }, { asset: '音效/block.chain.hit.5', 在: { sec: caught }, peakDb: -12, name: '锁链2', 速率: 0.62 },
    { asset: '音效/entity.warden.heartbeat.3', 在: { sec: b(19, 0) }, peakDb: -9, name: '心跳3' }, { asset: '音效/entity.experience_orb.pickup', 在: { sec: pop + 0.02 }, peakDb: -10, name: '牙上叮一下', 速率: 1.7 },
  ],
};
