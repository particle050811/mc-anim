// 抽刀（第 9 小节，一镜到底）：酒狐急停低头，左手摸上头侧的狐狸面具；冷光先照到脸上；一把扯下面具甩掉，面具扫过的地方裂开一道口子；手插进去握住，慢慢出柄，一下抽完，刀尖正好在第 10 小节第一拍脱出；裂缝并回一道线，花瓣和灰喷出来，她张开两臂，两把刀点亮。
// 几个时刻都在 slowBeats 里，要快的版本另给一张表，别的都跟着走。在哪、朝哪由 drawBlade 的参数定，返回的 act 和别的戏一样接进 全场.ts；要骨骼才画得了的（裂缝、甩出去的面具、刀上的光）在 双刀-抽刀-画面.tsx。
// 位置写在站位坐标里：右 +X、前 +Y、上 +Z，脚底正中是原点，她的左边是负的。左臂的角度、刀尖的方向是照骨骼正解反解出来的，手心离该在的地方不到 1 厘米；一行里改一个数，整行都要重解。
// 抽的时候她边抽边往右拧身、往右让，脸一直朝着镜头：手臂只有 0.56 格，刀有 1.26 格，光靠手抽不出来。
// 裂缝合上那一下，碎光聚成第二把鞘落到左胯，往后都是两把。右手那把的鞘单独一把时挂左胯，两把时挂右胯（大招收鞘照这个解的），所以要赶在切镜那一帧先挪过去。
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, easeOutQuad, hermite, lerp, mulberry32, rad, smoothstep, smoothstep01 } from '@engine/core/数学.ts';
import { Glow } from '@库/特效/光片项.ts';
import type { FxLight } from '@库/特效/动态光.tsx';
import type { GlowItem } from '@库/特效/命中火花状态.ts';
import { vCross, vMad, vNorm } from '@库/特效/向量.ts';
import { foxStand, mixPose, type Aim, type Arm, type FoxKey, type FoxPose } from '../../../角色/酒狐姿势.ts';
import { foxFaces, type FaceKey, type FoxFace } from '../../../角色/酒狐表情.ts';
import { hipJoint, pixel } from '../../../角色/酒狐腿.ts';
import type { SheathSeat } from '../../../角色/酒狐.tsx';
import type { CutPlane } from '../../../特效/切齐.tsx';
import { hues } from '../../../特效/颜色.ts';
import type { Ribbon } from '../../../特效/流光项.ts';
import { riftLights, riftPace, type Rift } from '../../../特效/裂缝项.ts';
import { Band, Lamp } from '../../../特效/逐帧件.ts';
import type { PosAt } from '../轨.ts';
import { b, onGround, perch } from './交接.ts';
import { dualPoses } from './双刀-招式.ts';
import { cam, key, progress, row, spline } from './小工具.ts';
import type { Act, FoxGear, HerPart, SceneSound, Shot } from './类型.ts';

/** 几个时刻，写第 9 小节的第几拍（4 就是第 10 小节第一拍）。慢版占满一小节，快版另写一张 */
export const slowBeats = {
  start: 0,
  /** 往后滑着停住；左手摸上面具 */
  settle: 0.36, touch: 0.42,
  /** 冷光照到脸上；抬眼盯住镜头 */
  chill: 0.5, raise: 0.8,
  /** 开始扯面具；裂缝撑开；面具离手 */
  rip: 0.86, open: 1, fling: 1.04,
  /** 手插进洞里；握住刀柄 */
  enter: 1.52, grip: 1.62,
  /** 开始往外抽，慢，柄和护手先出来；从 rush 起一下抽完；刀尖脱出 */
  pull: 2, rush: 3, out: 4,
  /** 裂缝合上；两臂张开、两把刀点亮；沉下去；冲出去 */
  shut: 4.15, spread: 4.55, sink: 4.85, dash: 5,
} as const;
export type DrawMoment = keyof typeof slowBeats;
/** flick 给了，就是抽到头以后先提住，到这一拍左手刀从身前往上一挑（迎面来的东西从当中劈开），再张开两臂；不给就是抽完顺着甩开 */
export type DrawBeats = Readonly<Record<DrawMoment, number>> & { readonly flick?: number };

// ── 往外抽的那一路 ──
/** 左手走了 s 格时：整个人往左转几度、上身再往左拧几度、往右让几格、往哪边歪、髋多高、左臂、刀尖朝哪。一开始刀斜着，柄头朝镜头，不从自己袖口里穿过去 */
type PullRow = { s: number; turn: number; twist: number; shift: number; lean: number; hip: number; arm: Arm; tip: V3 };
const pullRows: readonly PullRow[] = [
  { s: 0, turn: 0, twist: 26, shift: 0, lean: 0, hip: 17.2, arm: [-12, 43, -41, 55], tip: [-0.78, -0.6, 0.17] },
  { s: 0.204, turn: 0, twist: 22, shift: 0, lean: 0, hip: 17.2, arm: [-4, 31, -28, 94], tip: [-0.8, -0.57, 0.17] },
  { s: 0.384, turn: 0, twist: 15, shift: 0.02, lean: 1, hip: 17.1, arm: [-6, 16, -23, 107], tip: [-0.84, -0.51, 0.17] },
  { s: 0.587, turn: 0, twist: 5, shift: 0.05, lean: 2, hip: 17, arm: [-14, 0, -22, 111], tip: [-0.88, -0.44, 0.16] },
  { s: 0.796, turn: -4, twist: -4, shift: 0.11, lean: 3, hip: 16.8, arm: [-25, -8, -22, 104], tip: [-0.9, -0.42, 0.15] },
  { s: 1.018, turn: -10, twist: -13, shift: 0.19, lean: 4, hip: 16.5, arm: [-37, -8, -22, 94], tip: [-0.92, -0.38, 0.12] },
  { s: 1.249, turn: -17, twist: -21, shift: 0.28, lean: 5, hip: 16.2, arm: [-50, -6, -22, 80], tip: [-0.94, -0.33, 0.09] },
  { s: 1.492, turn: -24, twist: -28, shift: 0.36, lean: 5, hip: 15.8, arm: [-71, -4, -20, 52], tip: [-0.96, -0.28, 0.07] },
  { s: 1.603, turn: -27, twist: -31, shift: 0.38, lean: 5, hip: 15.8, arm: [-88, -3, -19, 31], tip: [-0.97, -0.25, 0.04] },
];
/** 走到多远护手出洞、刀尖出洞、抽到头 */
const guardOut = 0.18, tipOut = 1.363, pullEnd = 1.603;
const flat = pullRows.map((r) => [r.turn, r.shift, r.twist, r.lean, r.hip, ...r.arm, ...r.tip]);
/** 走到 s 格时那一行的数，过每一行、不拐硬弯 */
const pullAt = (s: number): readonly number[] => {
  let i = 0;
  while (i + 2 < pullRows.length && pullRows[i + 1]!.s <= s) i++;
  const last = pullRows.length - 1, far = (k: number) => pullRows[Math.min(last, Math.max(0, k))]!.s, val = (k: number, c: number) => flat[Math.min(last, Math.max(0, k))]![c]!;
  const h = far(i + 1) - far(i), slope = (k: number, c: number) => (val(k + 1, c) - val(k - 1, c)) / (far(k + 1) - far(k - 1));
  return flat[0]!.map((_, c) => hermite(val(i, c), slope(i, c) * h, val(i + 1, c), slope(i + 1, c) * h, clamp01((s - far(i)) / h)));
};

// ── 姿势 ──
/** 右手的泪之华一直垂在身侧，刀尖朝后下 */
const rightHand = { armR: [30, 0, 58, 14], aimR: [0.72, -0.5, -0.48, 0, 0.4, -0.9] } as const satisfies Partial<FoxPose>;
/** 刃口朝下、稍稍朝前：横过来的时候镜头看见整面刀身 */
const aimOf = (tip: V3): Aim => [...tip, 0, 0.25, -1];
/** 绕竖直轴转 deg 度（正 = 往左） */
const spun = ([x, y, z]: V3, deg: number): V3 => { const c = Math.cos(rad(deg)), s = Math.sin(rad(deg)); return [x * c - y * s, x * s + y * c, z]; };
/** 踩着地站着，髋高 hip 像素；身子往右让 shift 格、整个人转 turn 度，右脚钉着不动、落到身子底下，左脚跟着拖过去、落到身后 */
const planted = (hip: number, shift: number, turn: number, p: Partial<FoxPose>): FoxPose => {
  const foot = (side: 1 | -1, x: number, y: number): readonly [number, number] => { const q = spun([x - shift / pixel, y, 0], -turn); return [q[1], side * q[0] - hipJoint.side]; };
  return foxStand(hip, foot(1, 9.4, -2), foot(-1, -3.2 + (0.7 * shift) / pixel, 3 - (0.8 * shift) / pixel), { ...rightHand, ...p });
};
/** 每帧都要现摆，所以逐项赋值，不写带数字的字面量（原因见 逐帧件.ts） */
const pullPose = (s: number): FoxPose => {
  const [turn, shift, twist, lean, hip, x, y, z, elbow, ...tip] = pullAt(s) as [number, number, number, number, number, number, number, number, number, number, number, number], p = planted(hip, shift, turn, {});
  p.bend = 5;
  p.twist = twist;
  p.lean = lean;
  p.head = [1, -twist - turn, 0];
  p.armL = [x, y, z, elbow];
  p.aimL = aimOf(spun(tip, -turn));
  return p;
};
const drawPoses = {
  /** 急停：低着头，刘海盖住眼睛，左手垂着 */
  bowed: planted(17, 0, 0, { bend: 20, twist: -10, head: [-22, -2, 0], armL: [26, 39, -17, 102], ears: 0.5 }),
  /** 摸上头侧的面具，头还低着、偏过去一点，把面具亮出来 */
  touch: planted(17.4, 0, 0, { bend: 14, twist: -4, head: [-15, -5, 0], armL: [-2, 85, -46, 116], ears: 0.35 }),
  raise: planted(17.4, 0, 0, { bend: 10, head: [-4, -4, 0], armL: [-7, 82, -50, 110] }),
  rip: planted(17.5, 0, 0, { bend: 8, twist: 7, head: [2, -9, 0], armL: [-20, 57, -52, 72] }),
  fling: planted(17.5, 0, 0, { bend: 5, twist: 12, head: [3, -12, 0], armL: [-47, 35, -55, 12] }),
  over: planted(17.5, 0, 0, { bend: 4, twist: 15, head: [3, -15, 0], armL: [-57, 21, -51, 2] }),
  /** 插进洞以前先收一下 */
  ready: planted(17.4, 0, 0, { bend: 5, twist: 10, head: [2, -10, 0], armL: [-15, 24, -33, 79], aimL: aimOf(pullRows[0]!.tip) }),
  enter: planted(17.4, 0, 0, { bend: 4, twist: 22, head: [2, -22, 0], armL: [-8, 44, -43, 55], aimL: aimOf(pullRows[0]!.tip) }),
  /** 抽出来以后刀先往上挑，绕过镜头，再往左下甩开。肘往外抬平：袖子从小臂底下垂着，肘低了柄头会从袖口里穿过去 */
  lift: planted(16.8, 0.33, -15, { bend: 1, twist: -20, lean: 2, head: [0, 34, 0], armL: [5, -5, -64, 99], aimL: [...spun([-0.5, 0.05, 0.87], 15), 0.8, 0.2, 0.45] }),
  /** 迎面来了东西：刀从左边压到身前底下，再贴着身前一路挑过头顶。刃口冲着挑的方向 */
  scoop: planted(16, 0.34, -20, { bend: 15, twist: -16, lean: 2, head: [4, 30, 0], armL: [-34, 0, -16, 18], aimL: [...spun([-0.34, 0.66, -0.67], 20), ...spun([-0.23, 0.44, 0.55], 20)] }),
  flicked: planted(18, 0.3, -8, { bend: -9, twist: 6, head: [8, 4, 0], armL: [-158, 0, -14, 12], aimL: [...spun([-0.12, -0.14, 0.98], 8), ...spun([0.02, -0.99, -0.14], 8)] }),
  across: planted(17.3, 0.28, -6, { bend: -3, twist: -8, head: [-2, 13, 0], armL: [-26, -12, -76, 39], aimL: [...spun([-0.62, 0.16, 0.77], 6), -0.7, 0.3, -0.6] }),
  /** 张开两臂，两把刀朝两边斜下 */
  spread: { ...foxStand(16, [-3, 3.4], [3.6, 3.4], { bend: -9, twist: 0, head: [-2, 0, 0] }), armR: [-6, 0, 56, 10], armL: [-6, 0, -56, 10], aimR: [0.84, 0.3, -0.34, 0.2, 0.25, -1], aimL: [-0.84, 0.3, -0.34, -0.2, 0.25, -1] } as FoxPose,
  /** 起冲前往前压：脚留在原地，整个人倒过脚尖去（dive），两把刀甩到身后。不原地下蹲，劲是往前倒出去的 */
  sink: foxStand(15.6, [-14.2, 1.2], [-7.6, 1.2], { pitch: -34, bend: 27, twist: -8, head: [54, 8, 0], armR: [22, 0, 52, 10], armL: [22, 0, -52, 10], aimR: [0.55, -0.62, -0.55, 0.1, 0.72, -0.68], aimL: [-0.55, -0.62, -0.55, -0.1, 0.72, -0.68], ears: 0.6 }),
} as const satisfies Record<string, FoxPose>;

// ── 表情：眼睛一直盯着镜头，不看洞 ──
const stare: FoxFace = { ...foxFaces.fierce, lidR: 0.26, lidL: 0.26, brow: -0.4, frown: 0.85, mouth: 'flat', squint: 0.35, shade: 0.45, glow: 0.75 };
const effort: FoxFace = { ...foxFaces.strain, sweat: 0, glow: 0.6, lidL: 0.16 };

// ── 裂缝和面具 ──
/** 洞心、洞面朝哪、长轴朝哪：在她左手边，斜对着她和镜头，顶端往她歪 12 度 */
const riftSpot = { at: [-0.62, 0.02, 1.21], normal: [0.93, 0.3, -0.2], up: [0.208, 0, 0.978], tall: 0.425 } as const satisfies Pick<Rift, 'at' | 'normal' | 'up' | 'tall'>;
/** 面具离手以后：往镜头这边、画面右上甩出去，擦着镜头边上飞走；像扔盘子那样打着转 */
const maskFlight = { v: [-1, 2.7, 0.9], fall: 5, turn: 11 } as const;

export type DrawScene = {
  act: Act;
  /** 各时刻是场里的第几秒 */
  when: Readonly<Record<DrawMoment, number>>;
  rift: Rift;
  /** 站位坐标里的方向 → 场景里的方向 */
  way: (v: V3) => V3;
  /** 面具：离手时脸朝哪、耳朵朝哪（站位方向）；离手 age 秒挪开多少（场景坐标）、转了几弧度 */
  mask: { front: V3; up: V3; move: (age: number) => V3; turn: (age: number) => number };
  /** 第二把鞘几时落到腰上：裂缝并成一道线、崩出碎光，隔五帧碎光飞到，往后都是两把 */
  sheathed: number;
  /** 往外抽到几成（刀尖脱出是 1） */
  drawn: (t: number) => number;
  /** 全场再压暗几成：冷光一亮背景就沉下去，裂缝合上才回来 */
  hush: (t: number) => number;
  /** 刀上缠的电多强：两臂张开才起来 */
  spark: (t: number) => number;
};

/** 右胯那把鞘的挂法：同 角色/酒狐.tsx 的 sheathAt。单独一把鞘按左胯算转向，所以这里反过来写 */
const rightHip: SheathSeat = { at: [4.3, -1.6, -1.6], turn: -14, tilt: 28 };
/** 手里腰上头上的东西，每帧现造（原因见 逐帧件.ts） */
class Gear implements FoxGear {
  readonly hold: FoxGear['hold'];
  readonly weapon = 'dual';
  readonly sheaths = true;
  readonly loneSheath: boolean;
  readonly mask: boolean;
  readonly cutL: CutPlane | undefined;
  readonly glow: number;
  readonly sling: SheathSeat | undefined;
  constructor(hold: FoxGear['hold'], loneSheath: boolean, mask: boolean, cutL: CutPlane | undefined, glow: number, sling: SheathSeat | undefined) {
    this.hold = hold;
    this.loneSheath = loneSheath;
    this.mask = mask;
    this.cutL = cutL;
    this.glow = glow;
    this.sling = sling;
  }
}

/** at 脚底在哪（停稳以后），heading 朝哪（度，0 朝北、正 = 往左转）。her 是亚波伦这几拍在干什么，不给就在柱子上头待着。aside 原来那把鞘几时挪到右胯（场里的秒，踩在切镜上），不给就等第二把落下时才换 */
export const drawBlade = ({ at, heading, beats = slowBeats, bar = 9, aside = Infinity, her = { at: () => onGround(perch), bars: [] } }: { at: V3; heading: number; beats?: DrawBeats; bar?: number; aside?: number; her?: HerPart }): DrawScene => {
  const when = Object.fromEntries(Object.entries(beats).map(([k, v]) => [k, b(bar, v)])) as Record<DrawMoment, number>, T = when, flick = beats.flick === undefined ? undefined : b(bar, beats.flick);
  const [c, s] = [Math.cos(rad(heading)), Math.sin(rad(heading))], way = ([r, f, u]: V3): V3 => [r * c - f * s, r * s + f * c, u];
  const put = (p: V3): V3 => vMad(at, way(p), 1);

  // ── 抽到哪 ──
  const slow = 0.3, frame = 1 / 60;
  const pulled = (t: number): number => {
    const span = (from: number, to: number) => ({ u: clamp01((t - from) / (to - from)), sec: to - from }), v1 = (1.5 * slow) / (T.rush - T.pull), v2 = (1.7 * (tipOut - slow)) / (T.out - T.rush), end = T.out + 0.075;
    if (t < T.rush) { const { u, sec } = span(T.pull, T.rush); return hermite(0, 0, slow, v1 * sec, u); }
    if (t < T.out) { const { u, sec } = span(T.rush, T.out); return hermite(slow, v1 * sec, tipOut, v2 * sec, u); }
    const { u, sec } = span(T.out, end);
    return hermite(tipOut, v2 * sec, pullEnd, 0, u);
  };
  const guardSec = (() => { let t: number = T.pull; while (t < T.out && pulled(t) < guardOut) t += frame / 4; return t; })();
  const pulling = (t: number) => pullPose(pulled(t));

  // ── 站哪：往后滑着停住；抽刀时往右让，张开时再让回来一点；最后冲出去 ──
  const slide = (t: number) => 0.8 * (1 - easeOutQuad(progress(t, T.start - 0.02, T.settle)));
  /** 抽完以后：刀举起来、甩过身前、两臂张开，各在几时 */
  const held = T.out + 0.07, lifted = flick === undefined ? lerp(T.shut, T.spread, 0.45) : flick + frame, crossed = flick === undefined ? lerp(T.shut, T.spread, 0.72) : lerp(lifted, T.spread, 0.45);
  /** 整个人转几度、往右让几格 */
  const lastRow = pullRows[pullRows.length - 1]!, settling = [[held, lastRow.turn, lastRow.shift], [lifted, -15, 0.33], [crossed, -6, 0.28], [T.spread, 0, 0.2]] as const;
  const bodyAt = (t: number, k: 0 | 1): number => {
    if (t < held) return pullAt(pulled(t))[k]!;
    let i = 0;
    while (i + 2 < settling.length && settling[i + 1]![0] <= t) i++;
    return lerp(settling[i]![k + 1]!, settling[i + 1]![k + 1]!, progress(t, settling[i]![0], settling[i + 1]![0]));
  };
  const run = (t: number) => { const u = Math.max(0, t - T.dash + 0.03); return (36 * u * u) / (u + 0.07); };
  /** 起冲前身子往前压过脚尖多远：正好是两只脚在 spread 和 sink 里差的那 11.2 像素 */
  const dive = (t: number) => 11.2 * pixel * smoothstep01(progress(t, lerp(T.spread, T.sink, 0.55), T.sink));
  const foxAt: PosAt = (t) => { const p = put([bodyAt(t, 1), slide(t) + dive(t) + run(t), 0]); return [p[0], p[1], p[2] + 0.5 * smoothstep01(progress(t, T.dash, T.dash + 0.12))]; };

  const P = drawPoses;
  const poses: FoxKey[] = [
    key(T.start, P.bowed), key(T.start + 0.45 * (T.touch - T.start), P.bowed), key(T.touch, P.touch, 'out'), key(T.chill + 2 * frame, P.touch), key(T.raise, P.raise), key(T.rip, P.raise),
    key(T.open, P.rip, 'in'), key(T.fling, P.fling, 'linear'), key(Math.min(T.fling + 5 * frame, lerp(T.fling, T.enter, 0.45)), P.over, 'out'), key(lerp(T.fling, T.enter, 0.72), P.ready), key(T.enter, P.enter, 'in'), key(T.grip, pulling, 'out'), key(held, pulling),
    ...(flick === undefined
      ? [key(lifted, P.lift), key(crossed, P.across, 'linear'), key(T.spread, mixPose(P.across, P.spread, 1.1), 'out'), key(lerp(T.spread, T.sink, 0.55), P.spread), key(T.sink, P.sink), key(T.dash - 2 * frame, P.sink)]
      // 挑到顶不停，两臂顺势往后一甩就压下去冲
      : [key(flick - 9.5 * frame, P.scoop), key(flick - 4 * frame, P.scoop), key(lifted, P.flicked, 'out'), key(T.sink, P.sink, 'linear')]),
    key(T.dash, mixPose(P.sink, dualPoses.glide, 0.35), flick === undefined ? 'in' : 'linear'),
  ];
  const faces: FaceKey[] = [
    { t: T.start, face: 'closed', sec: 0.01 }, { t: T.chill + 2 * frame, face: 'cold', sec: 0.1 }, { t: T.rip, face: stare, sec: 0.07 }, { t: lerp(T.pull, T.rush, 0.55), face: effort, sec: 0.15 }, { t: T.out - 3 * frame, face: stare, sec: 0.06 }, { t: lifted, face: 'shout', sec: 0.07 }, { t: T.sink, face: 'fierce', sec: 0.1 },
  ];

  const rift: Rift = { at: put(riftSpot.at), normal: way(riftSpot.normal), up: way(riftSpot.up), tall: riftSpot.tall, line: T.open - 1.6 * frame, open: T.open, close: T.shut, ground: at[2], beyond: 1, seed: 3 };
  const shutSec = T.shut + riftPace.shut, sheathed = shutSec + 5 * frame;

  // ── 机位：跟着她滑停，一镜到底，只往后退；末了被裂缝合上的那阵风顶出去，两把刀都进画面 ──
  const look = (pos: V3, tgt: V3, roll = 0) => cam(put(pos), put(tgt), 40, roll);
  const rail = spline([
    [T.start, look([-0.08, 1.46, 1.22], [-0.11, 0, 1.33], 2)],
    [T.chill, look([-0.12, 1.48, 1.23], [-0.15, 0, 1.35], 1)],
    [T.open, look([-0.22, 1.62, 1.24], [-0.27, 0, 1.33])],
    [T.enter, look([-0.27, 1.72, 1.24], [-0.32, 0, 1.31])],
    [lerp(T.pull, T.rush, 0.5), look([-0.26, 1.66, 1.24], [-0.31, 0, 1.3])],
    [T.rush, look([-0.23, 1.72, 1.24], [-0.24, 0, 1.29])],
    [T.out, look([-0.06, 1.88, 1.24], [-0.05, 0, 1.28])],
    [shutSec, look([0, 1.98, 1.22], [0.02, 0, 1.26])],
    [T.spread, look([0.18, 3, 1.08], [0.17, 0, 1.12])],
    [T.sink, look([0.24, 3.3, 0.9], [0.2, 0, 0.94])],
    [T.dash, look([0.34, 3.5, 0.86], [0.22, 0, 0.92])],
  ]);
  const shots: Shot[] = [{ name: '2-02', from: T.start, cam: (t) => { const r = rail(t), off = way([0, slide(t - 0.03), 0]); return { ...r, pos: vMad(r.pos, off, 1), tgt: vMad(r.tgt, off, 1) }; } }];

  // ── 光 ──
  const chill = (t: number) => smoothstep01(progress(t, T.chill, T.chill + 6 * frame));
  /** 刀尖脱出前后亮四五帧 */
  const flash = (t: number) => (t < T.out - 2 * frame ? 0 : smoothstep(T.out - 2 * frame, T.out, t) * Math.exp(-Math.max(0, t - T.out - frame) / 0.05));
  /** 冷光从她左前方来：离脸近的那半边亮，离伸着的手远一点。带一点紫的蓝，橙色的头发照了才不发绿 */
  const coldLight = put([-0.42, 1.12, 1.68]), coldColor = '#8fb2ff';
  const lights = (t: number): FxLight[] => {
    if (t < T.chill || t > T.dash) return [];
    // 裂缝还没露面，光先从她左边照到脸上；撑开以后交给裂缝自己的灯
    const before = chill(t) * (1 - smoothstep01(progress(t, T.open, T.open + 0.08))), blast = flash(t);
    return [
      ...(before > 0 ? [new Lamp(coldLight, coldColor, 5 * before, 5)] : []),
      ...riftLights(rift, t).map((x) => new Lamp(coldLight, coldColor, 1.1 * x.intensity, 5)),
      ...(blast > 0.02 ? [new Lamp(put([-0.3, 0.95, 1.35]), '#8adcff', 7 * blast, 5)] : []),
    ];
  };

  // ── 洞面上蹦的碎光：握住、护手出来、刀尖脱出，各两三片 ──
  const splashes = [{ sec: T.grip, count: 3, size: 0.7 }, { sec: guardSec, count: 4, size: 0.9 }, { sec: T.out, count: 7, size: 1.35 }] as const;
  const shards = (t: number): Ribbon[] => splashes.flatMap(({ sec, count, size }, i) => {
    const age = t - sec, rand = mulberry32(90 + i);
    if (age < 0 || age > 0.32) return [];
    return row(count, (k): Ribbon => {
      const a = ((k + rand()) / count) * Math.PI * 2, n = vNorm(way(riftSpot.normal)), side = vNorm(vCross(n, [0, 0, 1])), up = vCross(side, n), life = lerp(0.18, 0.32, rand()), fast = size * lerp(1.2, 2.4, rand()), out = lerp(0.5, 1.1, rand());
      const dir = vNorm(vMad(vMad(vMad([0, 0, 0], n, out), side, Math.cos(a)), up, Math.sin(a))), from = vMad(rift.at, dir, 0.05);
      const where = (x: number): V3 => { const p = vMad(from, dir, (fast / 7) * (1 - Math.exp(-7 * Math.max(0, x)))); return [p[0], p[1], p[2] - 1.6 * x * x]; };
      return new Band([where(age - 0.045), where(age - 0.02), where(age)], [0, 0.016 * size, 0.006], 'beam', hues.blue, clamp01((1 - age / life) * 2.5), 300 + i * 10 + k, 0.5);
    });
  });
  const glows = (t: number): GlowItem[] => {
    const held = t - T.grip, k = held < 0 || held > 0.12 ? 0 : 1 - held / 0.12;
    return k <= 0 ? [] : [new Glow(put([-0.55, 0.05, 1.21]), undefined, 0.11, hues.blue.body, 0.9 * k, 0.8, 0.2)];
  };

  // ── 风从裂缝里来：张开着往里吸，合上那一下喷出来 ──
  // 一直带一点往前：全场平常的风是往她身后吹的，会把腰带垂下来的两条压进围裙里，等裂缝一吸再从布里钻出来；光从右往左横着吸，侧发会埋进衣襟
  const calm = way([-0.2, 1.4, 0.1]), inward = way([-1, 0.55, 0.16]), outward = way([0.86, 0.45, 0.28]);
  const wind = (t: number): V3 => {
    const pull = lerp(3.4, 1.4, smoothstep(T.rush, T.out, t)) * smoothstep(T.open, T.open + 0.3, t) * (1 - smoothstep(T.shut, shutSec, t)) * (1 + 0.25 * Math.sin(t * 23)), blow = t < shutSec ? 0 : 15 * Math.exp(-(t - shutSec) / 0.16);
    return vMad(vMad(pull + blow > 0.5 ? [0, 0, 0] : calm, inward, pull), outward, blow);
  };

  // ── 声音：撑开、伸手、脱出、合上各用一样，别的都轻。hit 是文件里要对上 sec 的那一刻（最响的地方）。只照长短、起音和频段挑的，没有听过 ──
  const say = (asset: string, sec: number, peakDb: number, name: string, { rate = 1, hit = 0, until, fade = 0.1 }: { rate?: number; hit?: number; until?: number; fade?: number } = {}): SceneSound => ({ asset: `音效/${asset}`, 在: { sec: sec - hit / rate }, peakDb, name: `抽刀-${name}`, 速率: rate, ...(until === undefined ? {} : { end: { sec: until }, fadeOutSec: fade }) });
  const sounds: SceneSound[] = [
    say('诡厄巫法/goety.void_prepare_spell.1', T.open, -22, '冷光', { rate: 1.6, hit: 0.57, until: T.open + 0.2, fade: 0.2 }),
    say('item.armor.equip_generic.5', T.rip, -15, '扯面具', { hit: 0.03 }), say('efn.whoosh_light_3', T.fling, -15, '甩面具', { hit: 0.14 }),
    // 撑开：一下脆的；开着的时候底下一直有低频嗡鸣，合上就断
    say('efn.dmc5_jc2', T.open, -8, '撑开', { hit: 0.03 }), say('诡厄巫法/goety.void_rift_open', T.open, -10, '嗡鸣', { until: shutSec, fade: 0.08 }),
    say('诡厄巫法/goety.soul_eat.2', T.enter, -9, '伸手进去', { rate: 1.25, hit: 0.4, until: T.pull + 0.15, fade: 0.25 }),
    say('block.amethyst_block.hit.1', guardSec, -20, '护手出来'),
    say('epicfight.entity.weapon.whoosh_sharp', lerp(T.rush, T.out, 0.75), -16, '快抽', { hit: 0.17 }), say('efn.yamato_in', T.out, -7, '脱出', { rate: 0.8, hit: 0.03 }),
    say('block.beacon.deactivate', T.shut, -10, '合上', { rate: 1.3, until: T.shut + 0.7, fade: 0.4 }), say('诡厄巫法/goety.wall_disappear', shutSec, -10, '合拢', { hit: 0.11 }), say('irons_spellbooks.spell.gust.cast.3', shutSec + 0.06, -15, '喷风', { rate: 1.3, hit: 0.38 }),
    say('efn.whoosh_heavy_1', lerp(crossed, T.spread, 0.6), -12, '挥开', { hit: 0.2 }), say('诡厄巫法/goety.shock_cast.1', T.spread, -14, '点亮', { hit: 0.14 }),
  ];

  const act: Act = {
    name: '抽刀', from: T.start, to: T.dash,
    fox: {
      at: foxAt, poses, faces, yaw: (t) => heading + bodyAt(t, 0),
      gear: (t) => new Gear(t < T.grip ? 'R' : 'both', t < sheathed, t < T.rip, t >= T.grip && t < T.out ? rift : undefined, 1 + 0.8 * smoothstep(T.rush, T.out, t) + 2.4 * flash(t) + 2 * smoothstep(T.shut, T.spread, t) * Math.exp(-Math.max(0, t - T.spread) / 0.25), t >= aside && t < sheathed ? rightHip : undefined),
      // 这一段都不加惯性：急停会自动低头、手会甩过头，起冲前还会自动往下蹲，这里都是摆好的。冲出去以后再放开
      inertia: (a) => smoothstep01(progress(a, T.dash, T.dash + 0.1)),
    },
    her, shots, lights, glows, wind, sounds, ribbons: shards,
    shocks: [
      { at: rift.at, sec: T.open, radius: 1.5, strength: 0.8, rim: 0.16, rimColor: [0.4, 0.72, 1], maxScreen: 0.6 },
      { at: rift.at, sec: shutSec, radius: 2.4, strength: 1, rim: 0.2, rimColor: [0.5, 0.8, 1], maxScreen: 0.8 },
    ],
    impacts: [{ sec: T.open, strength: 0.011, durationSec: 0.3 }, { sec: T.out, strength: 0.01, durationSec: 0.25 }, { sec: shutSec, strength: 0.013, durationSec: 0.35 }],
    gusts: [{ sec: T.open, at, radius: 4, power: 0.6, kind: 'lift' }, { sec: shutSec, at, radius: 8, power: 1, kind: 'ring' }],
    marks: [{ sec: shutSec, at, kind: 'sweep', size: 4 }],
  };
  return {
    act, when, rift, way, sheathed,
    mask: { front: [0.28, 0.95, -0.1], up: [-0.45, 0, 0.9], move: (age) => way([maskFlight.v[0] * age, maskFlight.v[1] * age, maskFlight.v[2] * age - (maskFlight.fall * age * age) / 2]), turn: (age) => maskFlight.turn * age },
    drawn: (t) => pulled(t) / tipOut,
    hush: (t) => 0.42 * chill(t) * (1 - smoothstep01(progress(t, T.shut, T.spread))),
    spark: (t) => smoothstep(lifted, T.spread, t),
  };
};
