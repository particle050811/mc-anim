// 7 世界斩（第 33～41 小节）：重拍上出刀，刀撩到一半，一条白线从天到地；线穿过她，她吃了一惊，被光吞进去，从此不再露面，生死不知（用户 12-23：不给倒地的镜头）；第三拍整个维度从中间劈成两半往两边漂，断面、裂口外头都是真实的银河。
// 之后酒狐收刀、往裂口里看一眼：只有碎了的光环漂着；过很久，星空一格格褪掉，露出被劈开的方块。裂口不合上。纯数据、纯函数；画面在 世界斩-画面.tsx 和 ../劈开/。
// 几镜共用一根竖线：出刀时在她身后、穿过亚波伦时在正中、裂开时从它往两边张，镜头都放在刀口那个面上。
import type { V3 } from '@engine/core/坐标.ts';
import { easeInOutSine, easeOutCubic, clamp01, lerp, smoothstep01 } from '@engine/core/数学.ts';
import type { PerformanceBar, PoseName } from '@库/角色/亚波伦/动作/亚波伦演出.ts';
import type { FxLight } from '@库/特效/动态光.tsx';
import { swingWhoosh } from '@库/音效/打击音效.ts';
import { carried, unmoved, type HalfPose } from '../../../地点/下界剖面/姿态.ts';
import { foxPoses, type FoxPose } from '../../../角色/酒狐姿势.ts';
import { foxFaces } from '../../../角色/酒狐表情.ts';
import type { GalaxyAim } from '../../../特效/星空.ts';
import { cutArc, hues } from '../../../特效/斩光.ts';
import { moveTrack } from '../轨.ts';
import { b, perch, slashSpot, starts, toCut } from './交接.ts';
import { breathe, cam, groundY, key, lift, progress, spline } from './小工具.ts';
import { coiled } from './蓄势.ts';
import type { Act } from './类型.ts';

const [px, py] = perch, sx = slashSpot[0];
// ── 时刻 ──
/** 出刀的那一刻：重拍 */
export const slashAt = toCut.t;
/** 镜头切到出刀那一镜：比重拍早一帧 */
const cutIn = slashAt - 0.02;
/** 白线从天到地：重拍后第 3 帧，刀正撩过半路，一帧就全在 */
export const lineAt = slashAt + 0.045;
/** 世界裂开的那一下：第三拍。在这以前安静，响的都从这里起 */
export const openAt = b(33, 2);
/** 光从线上漫出来把她盖住；她在光最宽的那一刻没了，光再收回成一条线 */
const engulf = [b(33, 1) + 0.2, openAt - 0.11] as const;
export const swallowed = engulf[1];
/** 镜头在维度外面的那一段：天、灯、地都换成 劈开/大全景.tsx 自己的 */
export const outsideSpan = [b(34), b(35, 1)] as const;
export const outsideAt = (t: number) => t >= outsideSpan[0] && t < outsideSpan[1];
/** 回到地底，藏着的那根柱子再裂一次：同一刻换个地方给一眼，从合着的样子重新来 */
export const pillarSpan = [b(35, 1), b(36)] as const;
export const pillarCut = pillarSpan[0] + 0.3;
/** 世界是不是裂着（不算维度外那一镜）：场地换成两半的画法 */
export const splitWorldAt = (t: number) => t >= openAt && !outsideAt(t);
/** 裂开几秒了；地底那一镜按它自己重来的那一次算 */
export const openSec = (t: number) => (t >= pillarSpan[0] && t < pillarSpan[1] ? t - pillarCut : t - openAt);

// ── 两半世界 ──
/** 维度外面看：两半绕着东头往外翻，像翻开一本书：西头张得大，两片断面都朝着镜头；上沿再往外倒一点。南边那半往下沉。镜头停下来以后还在慢慢漂 */
export const outsidePose = (side: 'north' | 'south', t: number): HalfPose => {
  const k = progress(t, openAt - 0.25, outsideSpan[1] + 0.9), open = 1 - (1 - k) ** 2.6 + 0.045 * Math.max(0, t - outsideSpan[0]), s = side === 'north' ? 1 : -1;
  return { move: [0, s * 17 * open, side === 'north' ? 2.5 * open : -13 * open], roll: -s * 4.5 * open, pitch: side === 'north' ? 1.1 * open : -1.9 * open, yaw: -s * 17.5 * open, pivot: [224, py, -57] };
};
/** 站在场地里看：北半边不动，南半边往外漂。身后那一镜越往东张得越大，天边也裂开一大截；以后停在四十多格宽，还在慢慢漂 */
export const southPose = (t: number): HalfPose => {
  if (t < openAt) return unmoved;
  if (t < outsideSpan[1]) {
    const open = 1 - (1 - progress(t, openAt, openAt + 1.35)) ** 2.3;
    return { move: [0, -0.35 - 15 * open, -5.5 * open], roll: 7 * open, pitch: 0, yaw: -23 * open, pivot: [-6, py, -57] };
  }
  if (t < pillarSpan[1]) {
    const open = 1 - (1 - progress(t, pillarCut, pillarSpan[1] + 0.5)) ** 1.8;
    return { move: [0, -0.12 - 6.4 * open, -0.7 * open], roll: 1.6 * open, pitch: 0, yaw: -3 * open, pivot: [px, py, -57] };
  }
  const drift = t - pillarSpan[1];
  return { move: [0, -44 - 0.18 * drift, -7 - 0.05 * drift], roll: 3, pitch: -1, yaw: -5 - 0.04 * drift, pivot: [sx, py, -57] };
};
/** 断面上的星空还剩多少（1 盖满、0 褪完） */
export const coverAt = (t: number) => 1 - smoothstep01(clamp01((t - b(39, 0.4)) / (b(40, 3.2) - b(39, 0.4))));
/** 星空自己流动的钟；过很久的那一段流得快 */
export const cosmicClock = (t: number) => t - slashAt + 2.6 * Math.max(0, Math.min(t, b(39)) - b(37));
/** 过了多久（0～1）：花瓣堆厚、长出新的树和菌子都看它 */
export const ageAt = (t: number) => clamp01((t - b(37, 0.8)) / (b(39) - 0.1 - b(37, 0.8)));
/** 过很久那一镜一开头酒狐还站在断口边上，时间一快起来就不在了 */
export const foxLeft = b(37, 0.9);
/** 从裂口里往上看酒狐那一镜从几时起 */
export const lookSpan = [b(36, 2), b(37)] as const;
/** 裂口外头的天调成什么样（GalaxyAim 的 sky）：大场面留一点银河本来的暖；裂口窄窄地夹在下界和断面中间时更冷更暗，不然像一堵发黄的岩壁 */
const wideSky = [0.6, 0.1, 0.85, 0.8] as const, gapSky = [0.85, 0.15, 0.7, 1] as const;
/** 每一镜银河怎么摆，从几时起。数是照各镜的机位搜出来的：断面从上到下都有云和尘带，裂口正中对着银心。铺多远和取哪一块是一对，只改一个就跑到别处去 */
const galaxies: readonly (readonly [number, Omit<GalaxyAim, 'flow'>])[] = [
  [openAt, { depth: 40, at: [13.9, -1.6], near: 1, core: [-6, 8, 0], sky: wideSky }],
  [outsideSpan[0], { depth: 40, at: [9.7, 2.32], near: 1, core: [0, -30, 0], sky: wideSky }],
  // 两面断面夹着看，离墙只有一到三格
  [pillarSpan[0], { depth: 150, at: [14.7, 2.2], near: 0, core: [-1, -4, 0], sky: gapSky }],
  [b(36), { depth: 100, at: [-36.3, -2.5], near: 1, core: [-1, -4, 0], sky: gapSky }],
  // 从裂口里仰看，离断面六格：铺得最远，不然图上一个点摊成一大块
  [lookSpan[0], { depth: 400, at: [-19.5, -27.4], near: 0, core: [-1, -4, 0], sky: gapSky }],
  [b(37), { depth: 100, at: [20.1, 5], near: 1, core: [-6, 2, 4], sky: gapSky }],
  [b(39), { depth: 100, at: [-28.7, 3.5], near: 1, core: [175, -45, -6], sky: gapSky }],
];
/** 云跟着断面近处那几层星一起慢慢流，外头的银河慢慢转：两半世界在漂。都从这一镜开头摆好的样子流起 */
export const galaxyAt = (t: number): GalaxyAim => {
  const [from, aim] = galaxies.findLast(([sec]) => t >= sec) ?? galaxies[0]!, gone = cosmicClock(t) - cosmicClock(from), [az, up, roll] = aim.core;
  return { ...aim, flow: [2 * gone, -0.75 * gone], core: [az + 0.4 * gone, up, roll + 0.8 * gone] };
};
/** 她头后的光环：碎成两半，在酒狐脚下的裂口里漂着，正对着镜头；下一镜时间一快起来就漂远、熄了 */
export const haloAt = (t: number): { at: V3; age: number; yaw: number; tilt: number; bright: number } | null => {
  if (t >= lookSpan[0] && t < lookSpan[1]) { const age = t - lookSpan[0]; return { at: [sx + 0.52, py - 1.3 - 0.1 * age, groundY - 1.6 - 0.14 * age], age: 0.7 + 0.8 * age, yaw: 4, tilt: 40, bright: 0.86 + 0.08 * Math.sin(t * 11) }; }
  if (t >= b(37) && t < b(38)) { const age = t - b(37); return { at: [sx + 5 + 5 * age, py - 8 - 3 * age, groundY - 1.8 - 1.2 * age - 3 * age * age], age: 1.6 + 2 * age, yaw: 45, tilt: 20, bright: 0.85 * Math.exp(-1.6 * age) }; }
  return null;
};
/** 同一镜里她帽上那撮红羽毛：漂在两半光环中间，离镜头两格多，比光环近才认得出；底下还落着单独的一根。绕 x 转 2.26 弧度时正对着仰看的镜头 */
export const plumesAt = (t: number): { at: V3; turn: V3; nth?: number }[] => {
  if (t < lookSpan[0] || t >= lookSpan[1]) return [];
  const age = t - lookSpan[0], sway = Math.sin(age * 2.1);
  return [
    { at: [sx + 0.78 + 0.03 * sway, py - 4.4, groundY - 3.76 + 0.03 * age], turn: [2.26 + 0.25 * sway, -0.5 + 0.8 * age, 0.5 + 0.3 * age] },
    { at: [sx + 0.77 - 0.04 * sway, py - 3.44, groundY - 3.34 - 0.03 * age], turn: [2.0, 0.4 - 0.7 * age, -0.9 + 0.4 * sway], nth: 0 },
  ];
};

// ── 白线 ──
/** 白线这一刻多亮；引着看的亮头沿线跑到哪（0 天上、1 地面） */
export const lineGlow = (t: number) => (t < lineAt || t >= openAt + 0.5 ? 0 : t < openAt ? 0.78 + 0.5 * Math.exp(-(t - lineAt) * 14) + 0.06 * Math.sin(t * 61) : Math.exp(-(t - openAt) * 9));
/** 盖住她的那道光多宽（格，半宽） */
export const engulfWidth = (t: number) => {
  if (t < engulf[0] || t >= openAt) return 0;
  return t < engulf[1] ? 1.75 * progress(t, engulf[0], engulf[1]) ** 1.7 : 1.75 * (1 - progress(t, engulf[1], openAt - 0.02)) ** 1.5;
};

// ── 酒狐 ──
/** 一刀撩到头顶：刀竖着指天，正在刀口那个面上，天上的白线像是从刀尖长出来的。腿还是蓄势那个弓步，身子跟着直起来。胳膊往外让开，不挡脸 */
const skyward: FoxPose = { ...coiled, pitch: -12, lift: 0.05, bend: 4, twist: -26, lean: 0, head: [16, 22, 0], armR: [-176, 0, -16, 4], armL: [50, 6, -8, 44], legR: [92, 76, 10], legL: [-34, 8, 8], aimR: [0.08, 0.1, 0.99, 0, -0.99, 0.1], ears: 0 };
/** 路上两个样子：刀先平着往前抽出去，再往上撩。不写这两个，刀会从背后绕上去 */
const drawn: FoxPose = { ...coiled, pitch: -21, bend: 15, twist: 4, head: [36, -6, 0], armR: [-84, 22, 0, 16], aimR: [0.12, 0.97, -0.2, 0, 0.2, 0.97] };
const rising: FoxPose = { ...coiled, pitch: -16, lift: 0.07, bend: 8, twist: -14, head: [26, 10, 0], armR: [-128, 8, 4, 6], legR: [98, 81, 10], legL: [-32, 8, 8], aimR: [0.06, 0.74, 0.67, 0, -0.67, 0.74] };
/** 劲往回弹一点，定住 */
const poised: FoxPose = { ...skyward, bend: 0, twist: -20, armR: [-168, 0, -20, 10], aimR: [0.10, 0.2, 0.97, 0, -0.97, 0.2] };
/** 站直，刀垂到身侧、刀尖朝外：天在她面前裂开，她不动 */
const after: FoxPose = { ...foxPoses.stare, bend: 0, twist: -8, head: [8, 6, 0], armR: [-18, 0, 38, 6], armL: [10, 0, -18, 26], legR: [16, 12, 8], legL: [-16, 8, 8], aimR: [0.62, 0.34, -0.7, 0.2, -0.88, -0.4], ears: 0 };
/** 收刀：刀还有几厘米在外头（0 = 推到底）。手臂是照骨骼正解解的：刀的朝向就是鞘的轴线，手沿着它走一条直线，左手扶着鞘不动 */
const slides = { 32: [-54.9, 39.8, -4.7, 46.9], 24: [-45.7, 48, 1.3, 62.9], 16: [-37.3, 56.8, 2, 71.7], 8: [-32.7, 66.5, 3.2, 75.2], 0: [-28.6, 76.3, 1.5, 73.7] } as const;
const sheathing = (out: keyof typeof slides): FoxPose => ({ ...foxPoses.noto, head: [-9, 2, 0], armR: slides[out], aimR: [0.263, -0.902, -0.343, -0.084, 0.333, -0.939] });
/** 收完刀往底下看 */
const peer: FoxPose = { ...foxPoses.stare, pitch: -5, bend: 16, twist: 10, head: [-26, 8, 4], armR: [-10, 0, 14, 16], armL: [40, 12, -6, 70], legR: [12, 12, 8], legL: [-10, 6, 8], ears: 0.35 };
/** 刀一出去人往北让半步，正好站在断口北沿上 */
const edgeSpot: V3 = [sx + 0.35, py + 0.62, 0];
const foxAt = moveTrack(lift([{ t: slashAt, p: toCut.fox }, { t: slashAt + 0.09, p: edgeSpot, ease: 'fling' }, { t: starts.end, p: edgeSpot }]));

const herAt = moveTrack(lift([{ t: slashAt, p: toCut.her }, { t: starts.end, p: toCut.her }]));
const bar = (bars: number, beat: number, pose: PoseName, sec = 0.28, ease?: '线性'): PerformanceBar => ({ start: b(bars, beat), dest: b(bars, beat) + sec, pose, ease });

// ── 机位 ──
/** 从裂口里倒退着冲出去，前快后慢，停下来以后还在慢慢往外漂 */
const outsideCam = (t: number) => {
  const k = progress(t, outsideSpan[0], outsideSpan[1] + 0.25), out = 1 - (1 - k) ** 3.1, rise = easeInOutSine(clamp01(k * 1.15));
  return cam([lerp(-64, -330, out), lerp(py, py - 9, rise), lerp(-46, 34, rise)], [lerp(100, 24, out), py - 1.5 * rise, lerp(-57, -50, rise)], lerp(68, 55, out), lerp(-3.5, 0, out));
};
/** 酒狐身后：裂口往两边张，镜头跟着往南让一点、往裂口正中转，左右对称着开 */
const behindCam = (t: number) => {
  const far = carried([224, py, groundY], southPose(t)), k = progress(t, openAt, outsideSpan[0]);
  return cam([sx - 5.6 - 1.5 * k, py - 0.55 - 0.5 * k, groundY + 2.1 + 0.5 * k], [224, py + 0.46 * (far[1] - py), groundY + 24 + 14 * k], 56 + 4 * k);
};
const pillarCam = (t: number) => {
  const p = southPose(t), k = progress(t, pillarSpan[0], pillarSpan[1]);
  return cam([px - 8.2 + 0.7 * easeOutCubic(k), py + p.move[1] * 0.5, -5.8], [px, py + p.move[1] * 0.5, -6.35], 50);
};
/** 收刀：从她左手边平着看，刀往鞘里推，身后是裂口对面那半边世界 */
const sheathCam = (t: number) => { const k = progress(t, b(36), lookSpan[0]); return cam([sx + 2.42 - 0.1 * k, py + 2.36 - 0.08 * k, groundY + 1.4], [sx + 0.28, py + 0.58, groundY + 1.1], 38); };
/** 往下看一眼：镜头在裂口里头，隔着碎成两半的光环仰看她探出头来。断口的棱挡在她脚前，看不到裙底 */
const belowCam = (t: number) => { const k = easeOutCubic(progress(t, lookSpan[0], lookSpan[1])); return cam([sx + 0.95, py - 6.4 + 0.25 * k, groundY - 5.1 + 0.15 * k], [sx + 0.45, py + 0.25, groundY + 0.42], 26 - 1.5 * k); };

/** 镜头退到维度外面，响着的四分之一秒里抽干净 */
const sucked = { end: { sec: outsideSpan[0] + 0.12 }, fadeOutSec: 0.25 } as const;

const lights = (t: number): FxLight[] => {
  const out: FxLight[] = [], line = lineGlow(t);
  // 出刀那两帧白线还没到，接着蓄势那盏灯，认得出脸。各段的灯是整场一起算的，两头都要卡，不然前几段的酒狐也被它照亮
  if (t >= cutIn && t < lineAt) out.push({ at: [sx + 1.6, py - 0.7, groundY + 1.2], color: '#cdbcff', intensity: 8, distance: 7, decay: 1.75 });
  // 白线照着人：出刀那一镜在她身后勾边，她那一镜从正面照着脸。衰减 1.75 是 天光.tsx 的 actorDecay：地不吃这几盏，不会有一圈光斑
  if (line > 0 && t < b(33, 1)) out.push({ at: [sx - 1.5, py - 0.5, groundY + 2.2], color: '#cfe0ff', intensity: 34 * line, distance: 8, decay: 1.75 }, { at: [sx + 2.4, py - 1.9, groundY + 1.7], color: '#e6ecff', intensity: 11 * line, distance: 7, decay: 1.75 }, { at: [sx - 0.4, py, groundY + 0.5], color: '#9fbcff', intensity: 3.5 * line, distance: 6 });
  if (line > 0 && t >= b(33, 1) && t < openAt) out.push({ at: [toCut.her[0] - 2.3, py - 0.6, groundY + toCut.her[2] + 1.6], color: '#dce8ff', intensity: 17 * line + 60 * engulfWidth(t), distance: 9, decay: 1.75 });
  // 收刀、往下看：裂口底下的星光从南边托上来，照着脸
  if (t >= b(36) && t < b(37, 1)) out.push({ at: [sx + 1.2, py - 2.6, groundY + 0.2], color: '#8fb4ff', intensity: t < lookSpan[0] ? 20 : 34, distance: 8 }, { at: [sx + 2.4, py + 1.6, groundY + 2.6], color: '#c8a8ff', intensity: 7, distance: 7 });
  return out;
};

export const worldCut: Act = {
  name: '世界斩', from: starts.worldCut, to: starts.end,
  fox: {
    at: foxAt,
    poses: [
      // 五帧从身后抽到头顶：再快就只看见结果，看不见刀走过来
      key(slashAt, coiled), key(slashAt + 0.036, drawn, 'in'), key(slashAt + 0.066, rising, 'linear'), key(slashAt + 0.092, skyward, 'linear'), key(slashAt + 0.2, poised, 'inOut'), key(b(33, 2.2), poised), key(b(33, 3.4), after),
      key(b(35, 2), after), key(b(36) - 0.02, sheathing(32)), key(b(36, 0.42), sheathing(24), 'in'), key(b(36, 0.74), sheathing(16), 'linear'), key(b(36, 1.05), sheathing(8), 'out'), key(b(36, 1.36), sheathing(8)), key(b(36, 1.5), sheathing(0), 'in'), key(b(36, 1.95), sheathing(0)), key(b(36, 2.9), peer), key(b(37, 0.5), peer), key(b(41), breathe('stare', 1)),
    ],
    faces: [{ t: b(33), face: 'fierce' }, { t: slashAt + 0.05, face: 'shout', sec: 0.04 }, { t: slashAt + 0.3, face: 'cold', sec: 0.16 }, { t: b(36), face: 'cold' }, { t: b(36, 2), face: { ...foxFaces.puzzled, steady: true }, sec: 0.3 }],
    gear: (t) => ({ hold: t < b(36, 1.5) ? 'R' : 'none', weapon: 'infinity', sheaths: true }),
    // 出刀那几帧、收刀时手都要走在排好的线上，不加惯性
    inertia: (t) => (t < b(34) ? smoothstep01(progress(t, slashAt + 0.1, slashAt + 0.2)) : 1 - smoothstep01(progress(t, b(35, 3), b(35, 3.6))) * (1 - smoothstep01(progress(t, b(36, 1.6), b(36, 2.1))))),
    yaw: (t) => lerp(-90, -115, smoothstep01(progress(t, b(35, 2), b(36) - 0.05))) - 49 * smoothstep01(progress(t, b(36, 1.9), b(36, 2.7))),
  },
  her: {
    at: herAt, bars: [bar(33, 1, '开盘', 0.05)], moves: [{ t: b(33, 1) + 0.05, pose: 'free' }, { t: b(33, 1) + 0.13, pose: 'reel', ease: 'snap' }],
    faces: [{ t: slashAt, face: 'calm' }, { t: b(33, 1) + 0.03, face: 'shock', sec: 0.06 }], gone: [[swallowed, starts.end + 1]],
  },
  shots: [
    { name: '7-01', from: cutIn, cam: (t) => { const k = easeOutCubic(progress(t, b(33), b(33, 1))); return cam([sx + 3.0 + 0.3 * k, py - 1.0 - 0.1 * k, groundY + 0.82 + 0.06 * k], [sx + 0.2, py + 0.3, groundY + 1.68 + 0.1 * k], 50); } },
    { name: '7-02', from: b(33, 1), cam: (t) => { const k = progress(t, b(33, 1), openAt); return cam([toCut.her[0] - 4.2 + 0.45 * k, py, groundY + toCut.her[2] + 1.52], [toCut.her[0], py, groundY + toCut.her[2] + 1.86], 35); } },
    { name: '7-03', from: openAt, cam: behindCam },
    { name: '7-04', from: outsideSpan[0], cam: outsideCam },
    { name: '7-05', from: pillarSpan[0], cam: pillarCam },
    { name: '7-06甲', from: b(36), cam: sheathCam },
    { name: '7-06乙', from: lookSpan[0], cam: belowCam },
    { name: '7-07', from: b(37), cam: () => cam([30.6, py + 3.5, groundY + 2.6], [52, py - 19, -1.6], 60) },
    { name: '7-08', from: b(39), cam: spline([[b(39), cam([107, py - 31, 13], [36, py - 1, -32], 62)], [b(40), cam([99, py - 28, 9], [40, py - 1, -27], 60)], [b(41) + 0.1, cam([82, py - 21, 1], [46, py - 1, -18], 56)]]) },
  ],
  wind: (t) => (t < openAt ? [0, 0, 0] : t < b(36) ? [-8 - 1.5 * Math.sin(t * 9), 3.5 + Math.sin(t * 7), 1.6] : [-0.9, 1.6 + 0.5 * Math.sin(t * 1.3), 0.5]),
  // 刀光：一大道圆弧，从左腰底下撩过身前到头顶，弧头跟着刀尖走
  ribbons: (t) => (t < slashAt || t > slashAt + 0.5 ? [] : cutArc({ sec: slashAt + 0.0865, center: [sx + 0.35, py + 0.45, groundY + 1.3], from: [0.65, 0.57, -0.5], axis: [0.66, -0.75, 0], sweepDeg: 128, radius: 1.95, width: 0.3, hue: hues.blue, tail: hues.white, swing: 0.085, linger: 0.3, seed: 71 }, t)),
  // 身后那一镜看的是一百多格外的天边，震屏的平移跟着看点的远近放大，照默认的给会让跟前的酒狐一帧横跳两三格，所以只留一点点
  impacts: [{ sec: openAt, strength: 0.05, durationSec: 1.3, freq: 15, translate: 0.006 }, { sec: pillarCut, strength: 0.03, durationSec: 0.5 }],
  lights,
  // 先静后响：出刀只有刀出鞘一声尖的，轰的一下留给第三拍世界裂开；镜头一退到维度外面，响的全抽走，只剩歌。
  // 第三拍上叠了六样，各自的峰值是照混出来的总峰值定的：合起来约 −1 dBFS，再加就削波
  sounds: [
    { asset: '音效/irons_spellbooks.entity.citadel_keeper.sword_impact.2', 在: { sec: slashAt }, peakDb: -8, name: '出鞘', 速率: 1.9 }, ...swingWhoosh(slashAt + 0.06, { strength: 0.85, heavy: true, pitch: 'high', prefix: '出刀-', gainDb: -7 }),
    { asset: '音效/诡厄巫法/goety.thunder_strike_fast.1', 在: { sec: openAt }, ...sucked, peakDb: -8, name: '劈' }, { asset: '音效/entity.lightning_bolt.thunder.3', 在: { sec: openAt }, ...sucked, peakDb: -11, name: '裂开的低频', 速率: 0.55 },
    { asset: '音效/诡厄巫法/goety.void_rift_open', 在: { sec: openAt }, ...sucked, peakDb: -11, name: '裂口张开', 速率: 0.8 }, { asset: '音效/block.deepslate.break.1', 在: { sec: openAt + 0.05 }, peakDb: -12, name: '石头裂1', 速率: 0.5 }, { asset: '音效/block.deepslate.break.3', 在: { sec: openAt + 0.22 }, peakDb: -12, name: '石头裂2', 速率: 0.45 },
    { asset: '音效/block.glass.break.1', 在: { sec: openAt + 0.06 }, peakDb: -14, name: '法术碎', 速率: 0.8 },
    { asset: '音效/block.glass.break.2', 在: { sec: pillarCut }, peakDb: -8, name: '柱子裂', 速率: 0.55 }, { asset: '音效/block.amethyst_block.break.2', 在: { sec: pillarCut + 0.02 }, peakDb: -10, name: '柱子裂开' },
    { asset: '音效/诡厄巫法/goety.soul_explode.1', 在: { sec: pillarCut + 0.03 }, end: { sec: pillarSpan[1] }, fadeOutSec: 0.7, peakDb: -16, name: '紫线断' }, { asset: '音效/block.respawn_anchor.deplete.1', 在: { sec: pillarCut + 0.05 }, end: { sec: pillarSpan[1] + 0.3 }, fadeOutSec: 0.5, peakDb: -12, name: '紫线熄' },
    { asset: '音效/irons_spellbooks.entity.citadel_keeper.sword_impact.2', 在: { sec: b(36, 1.5) }, peakDb: -9, name: '收刀', 速率: 1.6 },
    // 歌淡出去，底下的岩浆才听得见
    { asset: '音效/block.lava.ambient', 在: { sec: b(39, 1) }, end: { sec: b(41) }, fadeOutSec: 0.6, peakDb: -20, name: '断口底下的岩浆' },
  ],
};
