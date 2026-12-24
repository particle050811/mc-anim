// 大招（14:0～17:0）：她把结界甩出去罩住酒狐，酒狐刀扎地面从裂缝里掉下去；结界攥碎里头是空的，背后伸出两把刀绞她，只有灰烟；次元斩·绝铺满全屏，收鞘碎掉，烟散开她原地没动，掸了掸肩。
// 每一下都有来由：地上没剑了她才舍得把结界甩出去；他看见结界反而迎上去，是早想好从地里走；她听见背后有动静也懒得躲。她从头到尾没挪过一步（脚底下还压着第七根柱子），丙、戊两镜都要看得见两只脚。
// 逐镜的时刻、站位照数据根 run/酒狐第三版/打戏分镜-定稿.md 第四节；三维的特效在 大招-画面.tsx。
import type { V3 } from '@engine/core/坐标.ts';
import { lerp, rad, smoothstep01 } from '@engine/core/数学.ts';
import { herFaces, type HerFacePose } from '../../../角色/亚波伦表情.ts';
import { stance, type Stance } from '../../../角色/亚波伦招式.ts';
import { foxFaces } from '../../../角色/酒狐表情.ts';
import { foxBehindNeck, foxPose, foxPoses, foxShiver, foxStand, type Aim, type FoxPose } from '../../../角色/酒狐姿势.ts';
import { throwToLand } from '../../../特效/结界轨.ts';
import type { CutPlane } from '../../../特效/切齐.tsx';
import type { Rift } from '../../../特效/裂缝项.ts';
import { facing, headingOf, moveTrack } from '../轨.ts';
import { b, cageSpot, onGround, perch, starts, toFinale, toReveal } from './交接.ts';
import { dualPoses } from './双刀-招式.ts';
import { cam, key, lift, spline } from './小工具.ts';
import type { Act, FoxGear } from './类型.ts';

/** 14:0 起第几帧 */
const at = (frame: number) => b(14) + frame / 60;
/** 要紧的几个时刻 */
export const finaleBeats = {
  /** 收到杖尖、甩出去、罩住 */
  gather: at(11), throwOut: b(14, 2) - 20 / 60, land: b(14, 2),
  /** 左手刀扎进地里、裂缝撑开、人掉下去、没了 */
  stab: b(14, 3), sink: at(84), gone: at(91),
  /** 攥紧、炸开 */
  squeeze: b(15) - 13 / 60, burst: b(15),
  /** 背后的裂缝、刀伸出来、架住、当 */
  behind: at(104), reach: b(15, 0.3), lock: at(122), clang: b(15, 1),
  /** 落地，全场定住 */
  freeze: b(15, 1.7),
  /** 滑停、左手刀轻轻入鞘、右手刀重重入鞘 */
  slide: at(177), clickL: at(190), click: b(16),
} as const;
const { gather, land, stab, sink, gone, squeeze, burst, behind, clang, freeze, click, clickL } = finaleBeats;

// ── 站位 ──
const her = onGround(perch), neck: V3 = [perch[0], perch[1], 1.34];
/** 绞脖子的时候她脸朝东；他从她右肩后头斜着探出来（朝东北），脸才不会让她的帽子全挡住。off 往后退几格 */
const neckYaw = -58, hang = (off: number): V3 => { const p = foxBehindNeck(neck, neckYaw), a = rad(neckYaw); return [p[0] + Math.sin(a) * off, p[1] - Math.cos(a) * off, p[2]]; };
/** 弹开落在哪；全场定住以后绕着她跑的几个点 */
const bounced: V3 = [48.1, -132.2, 0];
export const foxPath = moveTrack(lift([
  { t: b(14), p: toFinale.fox },
  { t: at(9), p: [69.2, -127.4, 0], ease: 'smooth' },
  { t: at(58), p: cageSpot },
  { t: sink, p: cageSpot },
  { t: gone, p: [cageSpot[0], cageSpot[1], -2.3], ease: 'drop' },
  { t: behind, p: hang(1), cut: true },
  { t: at(111), p: hang(0.5), ease: 'smooth' },
  { t: at(117), p: hang(0.5) },
  { t: at(123), p: hang(0), ease: 'smooth' },
  { t: at(131), p: hang(0) },
  { t: freeze, p: bounced, ease: 'fling', hop: 0.35 },
  { t: at(152), p: bounced },
  { t: at(160), p: [52.6, -125, 0], ease: 'linear', bow: 1.6 },
  { t: at(168), p: [53.4, -133.2, 0], ease: 'linear', bow: 1.5 },
  { t: at(177), p: [40.4, -132, 0], ease: 'linear', bow: 1 },
  { t: at(198), p: toReveal.fox, ease: 'fling' },
]));
const herAt = () => her;
/** 滑停的时候背对着她，朝西偏南 */
const away = headingOf(-3.7, -0.8);
const turn = facing(foxPath, herAt, [behind], { locked: [[at(100), at(151)]] });

// ── 酒狐的姿势 ──
/** 刀尖、刃口按「她面朝的水平方向」写（右、前、上），身子前倾多少在这里换算掉 */
const level = (pitch: number, a: Aim): Aim => {
  const c = Math.cos(rad(pitch)), s = Math.sin(rad(pitch)), v = (y: number, z: number): [number, number] => [y * c + z * s, z * c - y * s];
  return [a[0], ...v(a[1], a[2]), a[3], ...v(a[4], a[5])];
};
const aimed = (p: FoxPose): FoxPose => ({ ...p, aimR: level(p.pitch, p.aimR), aimL: level(p.pitch, p.aimL) });
/** 直冲：定住的一个大跨步，贴着地滑过去，不倒腿。右手刀拖在身后，左手刀先朝前 */
const dashLegs = { ground: 0, legR: [62, 74, 4], legL: [-34, 22, 4] } as const satisfies Partial<FoxPose>;
const dashOpen = aimed(foxPose({ ...dashLegs, lift: -0.06, pitch: -34, bend: 12, twist: -14, head: [34, 12, 0], armR: [48, 0, 34, 10], armL: [-52, 0, -20, 62], aimR: [0.42, -0.88, 0.1, 0, 0.1, -1], aimL: [-0.25, 0.7, 0.66, 0, 0.66, -0.7], ears: 0.8 }));
/** 左手把刀转成反握，刀尖朝下 */
const dashFlip = aimed({ ...dashOpen, ...foxPose({ ...dashLegs, lift: -0.06, pitch: -40, bend: 14, twist: -20, head: [40, 18, 0], armR: [52, 0, 38, 8], armL: [-74, 0, 4, 84], aimR: [0.42, -0.88, 0.1, 0, 0.1, -1], aimL: [-0.55, 0.12, -0.83, 0, 1, 0.15], ears: 0.9 }) });
const planted: Aim = [0.12, 0.67, -0.74, 0, 0.74, 0.67];
/** 罩子里单膝跪住：右手刀拄着地，左手反握着刀收在胸前，抬头盯着她，不挣扎。这三个姿势的手臂、刀尖是照手心该在的地方反解的（右手一直拄在同一点），改上身要连手臂一起重解 */
const pinned: FoxPose = { ...foxPoses.kneelBrace, bend: 20, twist: 6, head: [16, -6, 0], armR: [-31, -44, -10, 87], aimR: planted, armL: [-41, 31, 18, 129], aimL: [-0.35, 0.48, -0.81, 0, 0.87, 0.49], ears: 0.5 };
/** 左手抬到身子外侧、齐肩高，刀尖朝地 */
const stabWind: FoxPose = { ...pinned, bend: 8, twist: 22, lean: -4, head: [18, -26, 0], armR: [-31, -57, -12, 76], armL: [-62, 71, -66, 2], aimL: [0.05, 0.49, -0.87, 0, 0.87, 0.49] };
/** 扎进地里：整个上身跟着压下去，眼睛还盯着她 */
const stabEnd: FoxPose = { ...pinned, bend: 34, twist: -10, head: [34, 8, 0], armR: [-37, -33, -9, 109], armL: [-9, 24, -20, 74], aimL: [0.04, 0.44, -0.9, 0, 0.9, 0.44], ears: 0.9 };
/** 弹开：两条手臂被震得甩到身后上方，人往后仰 */
const thrown = aimed(foxPose({ ground: 0, pitch: 20, bend: -12, twist: 8, head: [-14, -6, 0], armR: [-118, 0, 58, 20], armL: [-108, 0, -62, 24], legR: [46, 40, 8], legL: [22, 58, 8], aimR: [0.72, -0.2, 0.66, 0, 0.9, 0.3], aimL: [-0.72, -0.2, 0.66, 0, 0.9, 0.3], ears: 0.7 }));
/** 刹住，两把刀往腰后收，眼睛抬起来：换成来真的 */
const settle = dualPoses.brake;
/** 收鞘那一段：背对着她滑停，左手刀先轻轻回鞘，右手刀慢慢推进去。每只手几行：刀还露在外头多少（像素，刀身长 19.4）、手臂；角度照鞘挂的位置反解，手心一直在柄上、刀一直顺着鞘 */
const slot = { R: { 9: [-89, 9, 8, 5], 6: [-38, 13, 10, 77], 3: [-2, 18, 8, 106], 0: [35, 18, -2, 120] }, L: { 9: [-85, -11, -6, 4], 6: [-35, -15, -8, 72], 3: [0, -20, -5, 99], 0: [33, -17, 6, 109] } } as const;
const sheathing = (R: keyof typeof slot.R, L: keyof typeof slot.L): FoxPose => foxStand(15.4, [7.4, 2], [-8.2, 2.4], { pitch: -12, bend: 12, head: [6, 0, 0], armR: slot.R[R], armL: slot.L[L], aimR: [0.21, -0.94, -0.28, -0.11, 0.26, -0.96], aimL: [-0.21, -0.94, -0.28, 0.11, 0.26, -0.96], ears: 0.5 });
/** 喘：弯着腰，两只手按着膝盖 */
const pant = (t: number): FoxPose => { const p = foxPoses.pant, k = Math.sin(t * 7.2); return { ...p, bend: 34 + 4 * k, head: [-10 - 3 * k, 0, 0], armR: [-34 + 2 * k, 0, 12, 14], armL: [-34 - 2 * k, 0, -12, 14] }; };
const lookBack = (t: number): FoxPose => { const p = pant(t); return { ...p, bend: p.bend - 14, twist: -26, head: [4, -52, 0] }; };

// ── 她的姿势 ──
const grip: Pick<Stance, 'hand' | 'axis'> = { hand: [0.46, 0.04, 1.02], axis: [0.34, 0.3, 0.89] };
/** 往脚边一扫：那把剑没了，周围地上一把都不剩 */
const scan = stance({ ...grip, torso: { bend: 6, turn: 14 }, look: [46, -26, 4], left: [-0.4, 0.06, 1.0], wings: 'folded' });
/** 杖举起来，结界往杖尖上收；再往后一带，甩出去 */
const drawIn = stance({ torso: { bend: -6, turn: 12, side: -3 }, hip: 4, look: [2, 2], hand: [0.42, 0.26, 1.42], axis: [0.16, 0.3, 0.94], slide: 0.3, elbow: [0.9, -0.4, -0.7], left: [-0.36, 0.2, 1.1], legs: [4, 10, 4, 14], wings: 'folded' });
const windUp = stance({ torso: { bend: -12, turn: 30, side: -5 }, hip: 8, look: [2, 0], hand: [0.5, -0.06, 1.3], axis: [0.34, -0.42, 0.84], slide: 0.12, elbow: [0.9, -0.4, -0.6], left: [-0.3, 0.36, 1.2], legs: [-6, 12, 14, 24], wings: 'folded' });
const fling = stance({ torso: { bend: 14, turn: -30, side: 3 }, hip: -8, look: [0, -2], hand: [0.18, 0.56, 1.26], axis: [-0.1, 0.99, 0.02], slide: 0.55, elbow: [0.8, 0, -0.8], left: [-0.4, -0.1, 1.04], legs: [12, 20, -8, 18], wings: 'folded' });
/** 左手朝结界伸着，五指张开；攥紧往怀里一收 */
const reachOut = stance({ ...grip, torso: { bend: 4, turn: 22 }, hip: 6, look: [-4, 2], left: [-0.2, 0.6, 1.38], elbowL: [-0.8, 0.1, -0.8], wings: 'half' });
const fist = stance({ ...grip, torso: { bend: -4, turn: 10 }, hip: 4, look: [-4, -2, 2], left: [-0.26, 0.36, 1.2], elbowL: [-0.6, -0.1, -1], wings: 'half' });
/** 左右找：先往她左边，再往右边 */
const seekL = stance({ ...grip, torso: { bend: 2, turn: -4 }, look: [-26, -8, -2], left: [-0.3, 0.32, 1.12], elbowL: [-0.6, -0.1, -1], wings: 'half' }), seekR = stance({ ...grip, torso: { bend: 2, turn: 4 }, look: [18, -6, 2], left: [-0.32, 0.26, 1.06], elbowL: [-0.6, -0.1, -1], wings: 'half' });
/** 两把刀架上脖子，下巴抬起来一点，手照样垂着，不挡不躲 */
const throat = stance({ ...grip, torso: { bend: -3 }, look: [0, 10], left: [-0.4, 0.06, 0.99], wings: 'half' }), struck = stance({ ...grip, torso: { bend: -5 }, look: [0, 13, 1], left: [-0.41, 0.06, 1.0], wings: 'half' });
/** 掸肩、歪头 */
const dustIn = stance({ ...grip, torso: { turn: -8, side: 4 }, look: [24, -18, 7], left: [0.13, 0.22, 1.31], elbowL: [-0.4, 0.55, -1] }), dustOut = stance({ ...grip, torso: { turn: -2, side: 2 }, look: [20, -12, 5], left: [0.31, 0.25, 1.2], elbowL: [-0.2, 0.6, -1] }), tilted = stance({ ...grip, torso: { bend: -2, turn: 4, side: 3 }, look: [0, -4, 17], left: [-0.42, 0.06, 0.99] });
/** 只有眼珠动：眼皮半搭着，看着哪儿 */
const eyes = (x: number, y = 0, lid = 0.18): HerFacePose => ({ ...herFaces.bored, lid, look: [x, y], blink: false });

// ── 裂缝 ──
/** 平躺在他脚底下的那道：刀一扎就裂开，人整个掉下去 */
export const floorRift: Rift = { at: onGround([cageSpot[0], cageSpot[1], 0.03]), normal: [0, 0, 1], up: [1, 0.25, 0], tall: 1.15, wide: 0.78, line: stab, open: stab + 0.05, drawn: 0.05, close: gone + 1 / 60, debris: 0.8, ground: her[2], seed: 1401 };
/** 她脖子后头：先是两道小口子，只伸出两把刀；人往前一探，两道并成一道大的。三道在同一个竖面上，整个人都按这个面切 */
const neckWay: V3 = [-Math.sin(rad(neckYaw)), Math.cos(rad(neckYaw)), 0], neckSide: V3 = [neckWay[1], -neckWay[0], 0], neckPlane = (side: number, up = 0): V3 => onGround([neck[0] - 0.42 * neckWay[0] + side * neckSide[0], neck[1] - 0.42 * neckWay[1] + side * neckSide[1], neck[2] + up]);
const slit = (side: 1 | -1): Rift => ({ at: neckPlane(side * 0.19, 0.04), normal: neckWay, up: [0, 0, 1], tall: 0.3, wide: 0.14, line: behind - 4 / 60, open: behind, close: at(119), debris: 0.15, ground: her[2], seed: 1502 + side });
export const neckRifts: readonly Rift[] = [slit(1), slit(-1), { at: neckPlane(0.1), normal: neckWay, up: [0, 0, 1], tall: 0.66, line: at(115), open: at(116), close: at(139), debris: 0.3, ground: her[2], seed: 1510 }];
/** 进出裂缝的时候齐着洞面切；每帧现造，所以用类 */
class Gear implements FoxGear {
  readonly weapon = 'dual';
  readonly sheaths = true;
  readonly hold: FoxGear['hold'];
  readonly cut: CutPlane | undefined;
  constructor(hold: FoxGear['hold'], cut?: CutPlane) { this.hold = hold; this.cut = cut; }
}
const floorCut: CutPlane = { at: floorRift.at, normal: floorRift.normal }, neckCut: CutPlane = { at: neckPlane(0), normal: neckWay };

// ── 机位 ──
const eyeAt = (x: number, y: number, z: number): V3 => onGround([x, y, z]);
const overShoulder = spline([
  [b(14), cam(eyeAt(50.5, -131.3, 1.75), eyeAt(56.6, -127.2, 1.42), 31)],
  [at(30), cam(eyeAt(50.55, -131.25, 1.74), eyeAt(56.6, -127.5, 1.38), 30)],
  [at(61), cam(eyeAt(50.7, -131.15, 1.72), eyeAt(56.7, -127.8, 1.3), 29)],
]);
const kneeling = spline([
  [at(61), cam(eyeAt(57.6, -129.9, 1.95), eyeAt(61, -128.3, 0.66), 34)],
  [at(92), cam(eyeAt(57.75, -129.85, 1.92), eyeAt(61, -128.3, 0.6), 34)],
]);
const throughCage = spline([
  [at(92), cam(eyeAt(69, -126, 1.75), eyeAt(52.5, -128.95, 1.12), 11)],
  [at(116), cam(eyeAt(68.4, -126.1, 1.72), eyeAt(52.5, -128.95, 1.12), 10.4)],
  [at(144), cam(eyeAt(68.2, -126.15, 1.7), eyeAt(52.5, -128.97, 1.13), 10.2)],
  [at(172), cam(eyeAt(67.4, -126.3, 1.66), eyeAt(52.5, -129, 1.42), 6.2)],
  [at(179), cam(eyeAt(67.3, -126.3, 1.66), eyeAt(52.5, -129, 1.44), 6)],
]);
const backToHer = spline([
  [at(179), cam(eyeAt(33.5, -131.9, 1.5), eyeAt(38.6, -132.35, 1.1), 40)],
  [at(204), cam(eyeAt(33.65, -131.95, 1.48), eyeAt(38.6, -132.4, 1.08), 39)],
  [at(241), cam(eyeAt(33.8, -132, 1.46), eyeAt(38.6, -132.4, 1.08), 38.5)],
]);
const bothAgain = spline([
  [at(241), cam(eyeAt(22.8, -133.2, 1.65), eyeAt(38, -132.1, 1.02), 10.4)],
  [b(17), cam(eyeAt(23.2, -133.2, 1.62), eyeAt(38, -132.1, 1.04), 10)],
]);

export const finale: Act = {
  name: '大招', from: starts.finale, to: starts.reveal,
  fox: {
    at: foxPath,
    yaw: (t) => (t < behind ? turn(t) : t < at(178) ? lerp(neckYaw, turn(t), smoothstep01((t - at(132)) / 0.13)) : away),
    poses: [
      key(at(8), 'crouch'), key(at(16), dashOpen, 'out'), key(at(21), dashOpen), key(at(33), dashFlip), key(at(49), dashFlip), key(at(58), pinned, 'out'), key(at(67), foxShiver(pinned, 0.5)),
      key(at(73), stabWind, 'out'), key(stab - 2 / 60, stabWind), key(stab + 1 / 60, stabEnd, 'snap'), key(gone, stabEnd),
      { t: behind, pose: 'riftReach', ease: 'hold' }, key(at(117), 'riftReach'), key(at(122), 'riftLock', 'out'), key(at(126), 'riftLock'), key(clang + 1 / 60, 'riftCut', 'snap'), key(clang + 3 / 60, 'riftCut'),
      key(at(136), thrown, 'snap'), key(at(141), thrown), key(freeze, settle, 'out'), key(at(151), settle), key(at(154), dualPoses.glide, 'snap'), key(at(177), dualPoses.glide),
      key(at(183), sheathing(9, 9), 'out'), key(at(185), sheathing(9, 6)), key(at(187.5), sheathing(9, 3)), key(clickL, sheathing(9, 0)), key(at(194), sheathing(9, 0)), key(at(197.5), sheathing(6, 0)), key(at(201), sheathing(3, 0)), key(at(203), sheathing(3, 0)), key(click, sheathing(0, 0), 'snap'), key(at(232), sheathing(0, 0)), key(at(245), pant), key(at(284), pant), key(at(303), lookBack), key(b(17), lookBack),
    ],
    faces: [{ t: b(14), face: 'focus' }, { t: at(30), face: 'cold', sec: 0.1 }, { t: at(136), face: 'strain', sec: 0.08 }, { t: at(148), face: 'cold', sec: 0.1 }, { t: at(241), face: 'tired', sec: 0.1 }],
    gear: (t) => new Gear(t < clickL ? 'both' : t < click ? 'R' : 'none', t >= stab && t < gone + 0.1 ? floorCut : t >= gone && t < at(140) ? neckCut : undefined),
    cuts: [behind],
    ghosts: [{ span: [at(152), at(184)], tint: '#7fd8ff' }],
  },
  her: {
    at: herAt,
    lookAt: (t) => (t < at(226) ? onGround(cageSpot) : foxPath(t)),
    bars: [{ start: b(14), pose: '站立' }],
    moves: [
      { t: at(8), pose: scan, ease: 'out' }, { t: at(12), pose: scan }, { t: at(21), pose: drawIn }, { t: at(24), pose: drawIn }, { t: at(29), pose: windUp }, { t: at(33), pose: fling, ease: 'snap' }, { t: at(50), pose: fling },
      { t: at(66), pose: reachOut }, { t: squeeze + 2 / 60, pose: reachOut }, { t: burst, pose: fist, ease: 'inOut' }, { t: at(105), pose: fist }, { t: at(110), pose: seekL }, { t: at(112), pose: seekL }, { t: at(118), pose: seekR },
      { t: at(123), pose: throat, ease: 'out' }, { t: clang, pose: throat }, { t: clang + 2 / 60, pose: struck, ease: 'snap' }, { t: at(230), pose: struck },
      { t: at(240), pose: 'free' }, { t: at(268), pose: 'free' }, { t: at(275), pose: dustIn, ease: 'out' }, { t: at(277), pose: dustIn }, { t: at(281), pose: dustOut, ease: 'snap' }, { t: at(283), pose: dustOut }, { t: at(287), pose: dustIn }, { t: at(291), pose: dustOut, ease: 'snap' }, { t: at(293), pose: dustOut }, { t: at(301), pose: tilted }, { t: b(17), pose: tilted },
    ],
    wings: [
      { t: at(6), pose: 'folded' }, { t: at(66), pose: 'folded' }, { t: at(90), pose: 'half' }, { t: at(236), pose: 'half' },
      { t: at(244), pose: 'raised' }, { t: at(251), pose: 'pushed' }, { t: at(253), pose: 'pushed' }, { t: at(261), pose: 'raised' }, { t: at(267), pose: 'pushed' }, { t: at(270), pose: 'pushed' }, { t: at(290), pose: 'body' },
    ],
    faces: [
      { t: at(2), face: { ...herFaces.down, look: [0.6, -1] }, sec: 0.08 }, { t: at(13), face: 'smirk', sec: 0.12 }, { t: at(27), face: 'glare', sec: 0.08 }, { t: at(92), face: 'smirk', sec: 0.1 },
      { t: at(104), face: eyes(0, 0, 0), sec: 0.05 }, { t: at(108), face: eyes(-1, 0, 0.05), sec: 0.05 }, { t: at(113), face: eyes(1, 0, 0.1), sec: 0.06 }, { t: at(121), face: eyes(1, -0.4, 0.3), sec: 0.08 },
      { t: at(153), face: eyes(-1, 0, 0.2), sec: 0.05 }, { t: at(161), face: eyes(1, 0, 0.2), sec: 0.1 }, { t: at(170), face: eyes(-0.2, 0, 0.3), sec: 0.08 },
      { t: at(240), face: 'closed', sec: 0.05 }, { t: at(256), face: 'bored', sec: 0.1 }, { t: at(272), face: 'down', sec: 0.1 }, { t: at(292), face: 'side', sec: 0.1 }, { t: at(300), face: 'smirk', sec: 0.12 },
    ],
  },
  shots: [
    { name: '4-甲 过肩：甩结界', from: b(14), cam: overShoulder },
    { name: '4-乙 扎地', from: at(61), cam: kneeling },
    { name: '4-丙 里头是空的', from: at(92), cam: throughCage },
    { name: '4-丁 收鞘', from: at(179), cam: backToHer },
    { name: '4-戊 脚没挪', from: at(241), cam: bothAgain },
  ],
  blows: [{ t: clang, who: 'her', kind: 'smoke', strength: 1, at: [neck[0] + 0.24, neck[1], her[2] + 1.36], dir: [1, 0, 0.35] }, { t: click, who: 'her', kind: 'smoke', strength: 1.6, at: [her[0], her[1], her[2] + 1.1], dir: [-0.6, 0, 1] }],
  stops: [[clang, 5 / 60], [click, 9 / 60]],
  freeze: [freeze, click],
  blinks: [{ out: gone, in: behind, quiet: true }],
  cageMoves: [
    { t: b(14), act: 'wear', still: true }, { t: gather, act: 'gather', sec: 0.3 },
    throwToLand(land, { to: onGround(cageSpot), sec: 20 / 60, bright: 0.9 }), { t: squeeze, act: 'crush', sec: burst - squeeze },
  ],
};
