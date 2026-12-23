// 酒狐的打斗姿势（纯数据、纯函数）：关键姿态、姿态之间的插值、换成模型骨骼。画在 酒狐.tsx。
// 角度照九胡模型（基岩动画约定）：手臂、腿 x 负 = 往前抬；右臂 z 正 = 往外张，左臂 z 负 = 往外张；y 是绕大臂往身前拐，右臂正、左臂负；肘、膝都写弯多少（正）。身子的 pitch 负 = 往前倾，绕髋转。
// 刀往哪指直接写身体坐标里的方向（右手 +X、正面 +Y、上 +Z），手腕该转多少由 物品/双刀/握刀.tsx 反算，所以摆姿势不用管手腕。
// 裙底不能露（九胡.tsx 文件头）：腿抬多高，裙片照 jiuhuStandBones 跟多少，这里不另给裙子的角度。
import { clamp01, easeOutQuad, lerp, smoothstep01 } from '@engine/core/数学.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { sprintPose } from '@库/角色/疾跑.ts';

/** 大臂 x、y、z 三个转角加肘弯 */
export type Arm = readonly [number, number, number, number];
/** 大腿往前抬（正）、膝弯、往外张 */
export type Leg = readonly [number, number, number];
/** 刀尖方向和刃口方向 */
export type Aim = readonly [number, number, number, number, number, number];
export type FoxPose = {
  /** 整个身子绕髋倒（负 = 前倾） */
  pitch: number;
  /** 绕前后那根轴侧翻（度） */
  roll: number;
  /** 绕身体长轴自转（度） */
  drill: number;
  /** 踩地的程度：1 = 髋高按弯得少的那条腿算，脚正好落在地上；0 = 腾空，髋停在站直的高度。再加 lift（格） */
  ground: number;
  lift: number;
  /** 上身：往前弯、往左拧、往右歪 */
  bend: number;
  twist: number;
  lean: number;
  /** 头：抬（正）、往左转、往右歪 */
  head: V3;
  armR: Arm;
  armL: Arm;
  legR: Leg;
  legL: Leg;
  aimR: Aim;
  aimL: Aim;
  /** 耳朵往后塌多少（0～1）、嘴张不张 */
  ears: number;
};

const down: Aim = [0.2, 0.75, -0.55, 0, -0.55, -0.8];
const downL: Aim = [-0.2, 0.75, -0.55, 0, -0.55, -0.8];
const base: FoxPose = {
  pitch: 0, roll: 0, drill: 0, ground: 1, lift: 0, bend: 0, twist: 0, lean: 0, head: [0, 0, 0],
  armR: [-12, 0, 16, 18], armL: [6, 0, -14, 16], legR: [4, 2, 4], legL: [-4, 2, 4],
  aimR: down, aimL: downL, ears: 0,
};
/** 摆一个新姿势：只写和站直不一样的 */
export const foxPose = (p: Partial<FoxPose>): FoxPose => ({ ...base, ...p });
const pose = foxPose;

/** 关键姿态。预备（wind）和收势（end）成对写，出手那几帧从一个直接插到另一个 */
export const foxPoses = {
  /** 持刀站定：侧身，刀斜在身前 */
  guard: pose({ bend: 6, twist: -22, head: [-2, 20, 0], armR: [-38, 10, 14, 42], armL: [10, 0, -20, 24], legR: [-14, 12, 8], legL: [18, 16, 8], aimR: [-0.25, 0.82, 0.52, 0, -0.5, -0.85] }),
  /** 居合：压低，左手扶鞘，右手按柄，刀还在鞘里。两条手臂的角度是照鞘挂的位置用骨骼正解解出来的，手心离刀柄不到 0.1 像素 */
  iai: pose({ pitch: -16, bend: 16, twist: 34, head: [18, -30, 0], armR: [-26, 73, -2, 74], armL: [69, 17, 1, 93], legR: [48, 62, 12], legL: [-34, 34, 10], aimR: [0.62, -0.72, -0.3, 0.3, 0.1, -0.95] }),
  /** 横斩：从左腰拉到右外侧 */
  sweepWind: pose({ pitch: -10, bend: 10, twist: 46, head: [8, -40, 0], armR: [-58, 40, -26, 40], armL: [24, 0, -34, 20], legR: [30, 30, 10], legL: [-28, 22, 10], aimR: [-0.86, -0.3, 0.1, 0.3, -0.9, 0] }),
  sweepEnd: pose({ pitch: -14, bend: 8, twist: -52, head: [8, 46, 0], armR: [-52, -20, 74, 4], armL: [34, 0, -58, 12], legR: [36, 34, 12], legL: [-40, 18, 12], aimR: [0.95, -0.24, 0.1, 0.24, 0.95, 0] }),
  /** 上挑：从右下拉到左上 */
  riseWind: pose({ pitch: -18, bend: 22, twist: -36, head: [22, 30, 0], armR: [34, 0, 34, 10], armL: [-20, 0, -36, 30], legR: [-26, 40, 10], legL: [46, 58, 10], aimR: [0.4, -0.7, -0.6, 0, 0.6, -0.8] }),
  riseEnd: pose({ ground: 0, pitch: 6, bend: -14, twist: 26, head: [20, -20, 0], armR: [-158, 12, 6, 8], armL: [30, 0, -44, 14], legR: [22, 22, 8], legL: [-26, 10, 8], aimR: [-0.3, 0.35, 0.9, 0, 0.9, 0.35] }),
  /** 劈：举过头顶，砸到身前脚下 */
  chopWind: pose({ ground: 0, pitch: 12, bend: -18, twist: -10, head: [-6, 8, 0], armR: [-176, 0, 8, 58], armL: [-150, 0, -22, 40], legR: [34, 70, 8], legL: [-12, 46, 8], aimR: [0.1, -0.86, 0.3, 0, 0.3, 0.95] }),
  chopEnd: pose({ pitch: -26, bend: 34, twist: 8, head: [28, 0, 0], armR: [-58, 0, -8, 6], armL: [-30, 0, -40, 20], legR: [40, 46, 10], legL: [-36, 40, 10], aimR: [0, 0.8, -0.6, 0, -0.6, -0.8] }),
  /** 半空收腿 */
  tuck: pose({ ground: 0, pitch: -14, bend: 10, twist: -14, head: [16, 10, 0], armR: [10, 0, 46, 26], armL: [-30, 0, -60, 26], legR: [62, 84, 8], legL: [16, 70, 8], aimR: [0.6, -0.6, -0.2, 0, 0.3, -0.95] }),
  /** 从天上往下扎：刀在头顶后面拖着 */
  dive: pose({ ground: 0, pitch: -58, bend: 8, twist: 0, head: [48, 0, 0], armR: [-168, 0, 14, 40], armL: [20, 0, -60, 10], legR: [-8, 40, 6], legL: [-26, 60, 6], aimR: [0.12, -0.55, 0.83, 0, 0.83, 0.55] }),
  /** 滑铲 */
  slide: pose({ ground: 0, lift: -0.55, pitch: 34, bend: 16, twist: -30, head: [-4, 26, 0], armR: [-44, 0, 40, 20], armL: [44, 0, -40, 6], legR: [66, 6, 6], legL: [52, 74, 10], aimR: [0.72, 0.3, 0.5, 0.4, 0.5, 0.75] }),
  /** 挨了一下往后飞 */
  hurt: pose({ ground: 0, pitch: 30, bend: -22, twist: 14, head: [-24, 10, 10], armR: [-70, 0, 60, 12], armL: [-80, 0, -58, 14], legR: [44, 26, 10], legL: [28, 40, 10], aimR: [0.86, 0.4, -0.2, 0, 0.2, -0.95], ears: 0.6 }),
  /** 落地滑停：一手撑地 */
  skid: pose({ pitch: -20, bend: 26, twist: -24, head: [34, 16, 0], armR: [36, 0, 48, 14], armL: [-46, 0, -20, 12], legR: [54, 78, 16], legL: [-40, 40, 16], aimR: [0.7, -0.62, 0.2, 0, 0.2, -0.95] }),
  /** 双刀张开：两臂斜下摊开，刀尖朝外 */
  dualOpen: pose({ bend: -4, twist: 0, head: [-4, 0, 0], armR: [-14, 0, 30, 14], armL: [-14, 0, -30, 14], legR: [6, 10, 6], legL: [-10, 22, 6], aimR: [0.82, 0.3, -0.36, 0.2, 0.25, -1], aimL: [-0.82, 0.3, -0.36, -0.2, 0.25, -1] }),
  /** 双刀剪：两把在头顶交叉，劈开到两边 */
  crossWind: pose({ ground: 0, pitch: -4, bend: -12, head: [4, 0, 0], armR: [-140, 24, -30, 50], armL: [-140, -24, 30, 50], legR: [40, 62, 8], legL: [-18, 50, 8], aimR: [-0.66, -0.2, 0.72, -0.5, 0.8, 0], aimL: [0.66, -0.2, 0.72, 0.5, 0.8, 0] }),
  crossEnd: pose({ pitch: -24, bend: 20, head: [22, 0, 0], armR: [-20, 0, 62, 6], armL: [-20, 0, -62, 6], legR: [34, 40, 12], legL: [-40, 26, 12], aimR: [0.9, 0.1, -0.42, 0, -0.9, -0.4], aimL: [-0.9, 0.1, -0.42, 0, -0.9, -0.4] }),
  /** 双刀连转：两臂横开，身子转起来靠 yaw */
  spin: pose({ ground: 0, pitch: -18, bend: 10, head: [14, 0, 0], armR: [-70, 0, 76, 6], armL: [40, 0, -80, 6], legR: [24, 40, 10], legL: [-30, 52, 10], aimR: [0.96, 0.26, 0, 0.26, -0.96, 0], aimL: [-0.96, -0.26, 0, -0.26, 0.96, 0] }),
  /** 停下来喘 */
  pant: pose({ pitch: -4, bend: 30, twist: -6, head: [-6, 4, 0], armR: [-26, 0, 14, 8], armL: [-30, 0, -14, 8], legR: [16, 20, 10], legL: [-10, 16, 10], aimR: [0.3, 0.5, -0.82, 0, -0.85, -0.5], aimL: [-0.3, 0.5, -0.82, 0, -0.85, -0.5], ears: 1 }),
  /** 停下来抬头看 */
  stare: pose({ bend: 8, head: [10, 0, 0], armR: [-6, 0, 16, 10], armL: [-6, 0, -16, 10], legR: [6, 6, 6], legL: [-6, 6, 6], aimR: [0.35, 0.45, -0.82, 0, -0.85, -0.5], aimL: [-0.35, 0.45, -0.82, 0, -0.85, -0.5], ears: 0.5 }),
  /** 左手举着终端看，右手点 */
  tablet: pose({ bend: 6, twist: -8, head: [-14, 6, 0], armR: [-74, 24, -10, 52], armL: [-66, 0, -4, 50], legR: [-8, 14, 8], legL: [20, 22, 8] }),
  /** 往后空翻躲 */
  hopBack: pose({ ground: 0, pitch: 22, bend: 4, twist: -10, head: [-16, 10, 0], armR: [-58, 0, 26, 30], armL: [-64, 0, -6, 48], legR: [50, 60, 8], legL: [30, 76, 8] }),
  /** 伸手抓刀 */
  reach: pose({ ground: 0, pitch: -6, bend: -6, twist: 24, head: [16, -10, 0], armR: [-128, 8, 4, 10], armL: [22, 0, -44, 18], legR: [28, 34, 8], legL: [-30, 20, 8], aimR: [0, 0.3, 0.95, 0, 0.95, -0.3] }),
  /** 世界斩的收势：刀从头顶一路劈到脚前 */
  worldEnd: pose({ pitch: -22, bend: 30, twist: 14, head: [30, -6, 0], armR: [-46, 0, -6, 4], armL: [30, 0, -46, 16], legR: [56, 58, 12], legL: [-46, 24, 12], aimR: [0, 0.72, -0.7, 0, -0.7, -0.72] }),
  /** 收刀：左手扶鞘，右手把刀往回送 */
  noto: pose({ bend: 4, twist: 26, head: [-12, -22, 0], armR: [-29, 73, 1, 75], armL: [68, 17, 1, 93], legR: [8, 8, 6], legL: [-10, 8, 6], aimR: [-0.3, -0.92, -0.2, 0.2, 0.2, -0.95] }),
} as const satisfies Record<string, FoxPose>;
export type FoxPoseName = keyof typeof foxPoses;

const mixAll = <T,>(a: T, b: T, k: number): T => {
  if (typeof a === 'number') return lerp(a, b as number, k) as T;
  if (Array.isArray(a)) return a.map((v, i) => lerp(v as number, (b as number[])[i]!, k)) as T;
  const out = {} as Record<string, unknown>;
  for (const key of Object.keys(a as object)) out[key] = mixAll((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key], k);
  return out as T;
};
export const mixPose = (a: FoxPose, b: FoxPose, k: number): FoxPose => (k <= 0 ? a : k >= 1 ? b : mixAll(a, b, k));

/** 冲刺：疾跑的步态换到她身上，拿刀那只手往后拖着。cycles 每加 1 左右各一步，v 米/秒 */
export const foxRun = (cycles: number, v: number, hands: Pick<FoxPose, 'armR' | 'armL' | 'aimR' | 'aimL'> = { armR: [46, 0, 34, 14], armL: [-34, 0, -20, 60], aimR: [0.35, -0.9, 0.05, 0, 0.05, -1], aimL: downL }): FoxPose => {
  const p = sprintPose([0, 0, 0], 0, cycles, v, { height: 1.7, burst: 0.7, stride: 0.6 });
  const sway = Math.sin(cycles * Math.PI * 2);
  return {
    pitch: p.pitch - 6, roll: 0, drill: 0, ground: 1, lift: 0.05 + 0.05 * Math.sin(cycles * Math.PI * 4), bend: 10, twist: (p.twist ?? 0) * 0.8, lean: 0, head: [Math.min(34, -p.pitch * 0.9), -(p.twist ?? 0) * 0.6, 0],
    armR: [hands.armR[0] + sway * 5, hands.armR[1], hands.armR[2], hands.armR[3]],
    armL: [hands.armL[0] - sway * 9, hands.armL[1], hands.armL[2], hands.armL[3]],
    legR: [p.legR, p.kneeR ?? 0, 3], legL: [p.legL, p.kneeL ?? 0, 3], aimR: hands.aimR, aimL: hands.aimL, ears: 0.35,
  };
};
/** 双刀冲刺：两把都拖在身后 */
export const dualRunHands = { armR: [52, 0, 40, 6], armL: [52, 0, -40, 6], aimR: [0.42, -0.88, 0.12, 0.1, 0.1, -1], aimL: [-0.42, -0.88, 0.12, -0.1, 0.1, -1] } as const satisfies Pick<FoxPose, 'armR' | 'armL' | 'aimR' | 'aimL'>;

/** 到这一帧怎么过去：snap 一下就到、末尾慢停（出手）；hold 到点才换 */
export type Ease = 'inOut' | 'linear' | 'snap' | 'out' | 'in' | 'hold';
const eases: Record<Ease, (x: number) => number> = { inOut: smoothstep01, linear: (x) => x, snap: (x) => 1 - (1 - x) ** 4, out: easeOutQuad, in: (x) => x * x, hold: (x) => (x < 1 ? 0 : 1) };
export type FoxKey = { t: number; pose: FoxPoseName | FoxPose | ((sec: number) => FoxPose); ease?: Ease };
/** 关键姿态轨：给秒，返回这一刻的姿势。姿势可以是函数（跑步这种一直在动的），两帧之间两边各自照走再混 */
export const foxTrack = (keys: readonly FoxKey[]) => {
  for (let i = 1; i < keys.length; i++) if (keys[i]!.t < keys[i - 1]!.t) throw new Error(`酒狐的姿势没按时间排：第 ${i} 个（${keys[i]!.t} 秒）`);
  const at = (p: FoxKey['pose'], sec: number): FoxPose => (typeof p === 'string' ? foxPoses[p] : typeof p === 'function' ? p(sec) : p);
  return (sec: number): FoxPose => {
    let i = 0;
    while (i + 1 < keys.length && keys[i + 1]!.t <= sec) i++;
    const a = keys[i]!, b = keys[i + 1];
    if (!b || sec <= a.t) return at(a.pose, sec);
    return mixPose(at(a.pose, sec), at(b.pose, sec), eases[b.ease ?? 'inOut'](clamp01((sec - a.t) / Math.max(1e-6, b.t - a.t))));
  };
};
