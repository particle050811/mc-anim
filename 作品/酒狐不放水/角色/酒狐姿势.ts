// 酒狐的打斗姿势（纯数据、纯函数）：关键姿态、姿态之间的插值、换成模型骨骼。画在 酒狐.tsx。
// 角度照九胡模型（基岩动画约定）：手臂、腿 x 负 = 往前抬；右臂 z 正 = 往外张，左臂 z 负 = 往外张；y 是绕大臂往身前拐，右臂正、左臂负；肘、膝都写弯多少（正）。身子的 pitch 负 = 往前倾，绕髋转。
// 刀往哪指直接写身体坐标里的方向（右手 +X、正面 +Y、上 +Z），手腕该转多少由 物品/双刀/握刀.tsx 反算，所以摆姿势不用管手腕。
// 踩着地的姿势用 foxStand 摆：写髋多高、脚放哪，腿自己解；脚踝不用管（酒狐腿.ts）。起步、落地、急停那些身子的反应由 酒狐惯性.ts 自动加，不用排进来。
// 裙子不用管：另算成一圈布搭在腿上（酒狐裙子.ts），裙底不会露。
import { clamp01, easeOutQuad, lerp, rad, smoothstep01 } from '@engine/core/数学.ts';
import type { Aim, Arm, FoxPose, Leg } from './酒狐关节.ts';
import { foxGait } from './酒狐步态.ts';
import { pixel, soleDepth, standingLegs, standOnToe } from './酒狐腿.ts';

export type { Aim, Arm, FoxPose, Leg };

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
/** 踩在地上的姿势：髋离地多高、两只脚各在髋前多远又往外多远（像素，站直时髋高 18.85），腿怎么弯自己解。换弓步、马步改这几个数就行 */
export const foxStand = (hip: number, R: readonly [forward: number, out: number], L: readonly [forward: number, out: number], p: Partial<FoxPose>): FoxPose => { const q = foxPose(p); return { ...q, ...standingLegs(q, hip, R, L) }; };
const stand = foxStand;
/** 单膝跪地：左膝点地、脚尖踮着，右脚踩在前头 */
const kneel = (p: Partial<FoxPose>): FoxPose => { const hip = 9.5, back = standOnToe(-12.1, hip, 90), q = stand(hip, [8.4, 1.2], [0, 0], p); return { ...q, legL: [back.thigh - q.pitch, back.knee, 5, back.foot, 1] }; };

/** 关键姿态。预备（wind）和收势（end）成对写，出手那几帧从一个直接插到另一个 */
export const foxPoses = {
  /** 持刀站定：侧身，刀斜在身前 */
  guard: stand(17, [-4.6, 1.6], [4.6, 1.4], { bend: 7, twist: -22, head: [-1, 20, 0], armR: [-38, 10, 14, 42], armL: [10, 0, -20, 24], aimR: [-0.25, 0.82, 0.52, 0, -0.5, -0.85] }),
  /** 居合：压低，左手扶鞘，右手按柄，刀还在鞘里。两条手臂的角度是照鞘挂的位置用骨骼正解解出来的，手心离刀柄不到 0.1 像素 */
  iai: pose({ pitch: -16, bend: 16, twist: 34, head: [18, -30, 0], armR: [-26, 73, -2, 74], armL: [69, 17, 1, 93], legR: [48, 62, 12], legL: [-34, 34, 10], aimR: [0.62, -0.72, -0.3, 0.3, 0.1, -0.95] }),
  /** 横斩：从左腰拉到右外侧 */
  sweepWind: stand(15.6, [-6.4, 2.4], [6.6, 2], { pitch: -10, bend: 10, twist: 46, head: [8, -40, 0], armR: [-58, 40, -26, 40], armL: [24, 0, -34, 20], aimR: [-0.86, -0.3, 0.1, 0.3, -0.9, 0] }),
  sweepEnd: stand(14.4, [8.4, 2.4], [-10.6, 2.6], { pitch: -14, bend: 8, twist: -52, head: [8, 46, 0], armR: [-52, -20, 74, 4], armL: [34, 0, -58, 12], aimR: [0.95, -0.24, 0.1, 0.24, 0.95, 0] }),
  /** 上挑：从右下拉到左上 */
  riseWind: stand(12.8, [-9.6, 2.6], [7.4, 2.4], { pitch: -18, bend: 22, twist: -36, head: [22, 30, 0], armR: [34, 0, 34, 10], armL: [-20, 0, -36, 30], aimR: [0.4, -0.7, -0.6, 0, 0.6, -0.8] }),
  riseEnd: pose({ ground: 0, pitch: 6, bend: -14, twist: 26, head: [20, -20, 0], armR: [-158, 12, 6, 8], armL: [30, 0, -44, 14], legR: [22, 22, 8], legL: [-26, 10, 8], aimR: [-0.3, 0.35, 0.9, 0, 0.9, 0.35] }),
  /** 劈：举过头顶，砸到身前脚下 */
  chopWind: pose({ ground: 0, pitch: 12, bend: -18, twist: -10, head: [-6, 8, 0], armR: [-176, 0, 8, 58], armL: [-150, 0, -22, 40], legR: [34, 70, 8], legL: [-12, 46, 8], aimR: [0.1, -0.86, 0.3, 0, 0.3, 0.95] }),
  chopEnd: stand(12.6, [8.6, 2.2], [-11.6, 2.6], { pitch: -26, bend: 34, twist: 8, head: [28, 0, 0], armR: [-58, 0, -8, 6], armL: [-30, 0, -40, 20], aimR: [0.04, 0.98, 0.12, 0, 0.12, -0.98] }),
  /** 半空收腿 */
  tuck: pose({ ground: 0, pitch: -14, bend: 10, twist: -14, head: [16, 10, 0], armR: [10, 0, 46, 26], armL: [-30, 0, -60, 26], legR: [62, 84, 8], legL: [16, 70, 8], aimR: [0.6, -0.6, -0.2, 0, 0.3, -0.95] }),
  /** 从天上往下扎：刀在头顶后面拖着 */
  dive: pose({ ground: 0, pitch: -58, bend: 8, twist: 0, head: [48, 0, 0], armR: [-168, 0, 14, 40], armL: [20, 0, -60, 10], legR: [-8, 40, 6], legL: [-26, 60, 6], aimR: [0.12, -0.55, 0.83, 0, 0.83, 0.55] }),
  /** 滑铲 */
  slide: stand(6.6, [15.6, 1], [3.6, 2.6], { pitch: 40, bend: 18, twist: -24, head: [-12, 22, 0], armR: [-50, 10, 34, 24], armL: [62, 0, -44, 6], aimR: [0.66, 0.24, 0.7, 0.4, 0.5, 0.75], ears: 0.9 }),
  /** 挨打那一下：身子从肚子折起来，头、手、脚都甩在前头 */
  struck: pose({ ground: 0, lift: 0.05, pitch: 16, bend: 44, twist: 8, head: [-24, 6, 8], armR: [-88, 0, 26, 8], armL: [-98, 0, -28, 10], legR: [78, 26, 10], legL: [58, 40, 12], aimR: [0.5, 0.8, 0.3, 0, 0.3, -0.9], ears: 0.2 }),
  /** 挨了一下往后飞 */
  hurt: pose({ ground: 0, pitch: 30, bend: -22, twist: 14, head: [-24, 10, 10], armR: [-70, 0, 60, 12], armL: [-80, 0, -58, 14], legR: [44, 26, 10], legL: [28, 40, 10], aimR: [0.86, 0.4, -0.2, 0, 0.2, -0.95], ears: 0.6 }),
  /** 落地滑停：一手撑地 */
  skid: stand(10.6, [-11.6, 5], [4.6, 3.4], { pitch: -28, bend: 34, twist: -18, head: [54, 14, 0], armR: [38, 0, 66, 10], armL: [-66, 0, -10, 6], aimR: [0.72, -0.62, 0.3, 0, 0.3, -0.95], ears: 0.6 }),
  /** 急停：前腿顶出去、后腿坐下来，身子往后仰，刀拖在身后划着地 */
  brake: stand(11.4, [-3.4, 3], [13, 2.4], { pitch: 14, bend: 16, twist: -34, head: [-8, 30, 0], armR: [44, 0, 44, 10], armL: [-34, 0, -62, 16], aimR: [0.42, -0.78, -0.46, 0, 0.4, -0.9], ears: 0.6 }),
  /** 起跳前蹲：坐低，两手甩到身后 */
  crouch: stand(10.4, [2.4, 2], [-3.4, 2.2], { pitch: -32, bend: 28, twist: -10, head: [50, 8, 0], armR: [50, 0, 34, 16], armL: [54, 0, -38, 12], aimR: [0.42, -0.86, -0.28, 0, 0.3, -0.95], ears: 0.4 }),
  /** 蹬出去：后腿蹬直，前膝提到胸前，人拉成一条线 */
  leap: pose({ ground: 0, pitch: -14, bend: -8, twist: -22, head: [24, 18, 0], armR: [34, 0, 38, 12], armL: [-146, 0, -22, 18], legR: [92, 100, 8], legL: [-18, 6, 6], aimR: [0.4, -0.84, -0.34, 0, 0.34, -0.94], ears: 0.7 }),
  /** 落地：两腿屈到底，手往两边一撑 */
  land: stand(10, [3.6, 3.4], [-4.6, 3.6], { pitch: -26, bend: 30, twist: -14, head: [44, 12, 0], armR: [22, 0, 74, 14], armL: [-34, 0, -62, 18], aimR: [0.8, -0.5, 0.3, 0, 0.5, -0.85], ears: 0.3 }),
  /** 空翻：抱成一团，翻多少由 pitch 加 */
  tumble: pose({ ground: 0, pitch: -20, bend: 48, head: [-26, 0, 0], armR: [-34, 0, 40, 60], armL: [-62, 0, -26, 74], legR: [104, 122, 8], legL: [94, 118, 8], aimR: [0.62, -0.68, 0.4, 0, 0.5, 0.86], ears: 0.8 }),
  /** 双刀张开：两臂斜下摊开，刀尖朝外 */
  dualOpen: pose({ bend: -4, twist: 0, head: [-4, 0, 0], armR: [-14, 0, 30, 14], armL: [-14, 0, -30, 14], legR: [6, 10, 6], legL: [-10, 22, 6], aimR: [0.82, 0.3, -0.36, 0.2, 0.25, -1], aimL: [-0.82, 0.3, -0.36, -0.2, 0.25, -1] }),
  /** 双刀剪：两把在头顶交叉，劈开到两边 */
  crossWind: pose({ ground: 0, pitch: -4, bend: -12, head: [4, 0, 0], armR: [-140, 24, -30, 50], armL: [-140, -24, 30, 50], legR: [40, 62, 8], legL: [-18, 50, 8], aimR: [-0.66, -0.2, 0.72, -0.5, 0.8, 0], aimL: [0.66, -0.2, 0.72, 0.5, 0.8, 0] }),
  crossEnd: stand(13, [8, 2.6], [-11.2, 2.8], { pitch: -24, bend: 20, head: [22, 0, 0], armR: [-20, 0, 62, 6], armL: [-20, 0, -62, 6], aimR: [0.9, 0.1, -0.42, 0, -0.9, -0.4], aimL: [-0.9, 0.1, -0.42, 0, -0.9, -0.4] }),
  /** 双刀连转：两臂横开，身子转起来靠 yaw */
  spin: pose({ ground: 0, pitch: -18, bend: 10, head: [14, 0, 0], armR: [-70, 0, 76, 6], armL: [40, 0, -80, 6], legR: [24, 40, 10], legL: [-30, 52, 10], aimR: [0.96, 0.26, 0, 0.26, -0.96, 0], aimL: [-0.96, -0.26, 0, -0.26, 0.96, 0] }),
  /** 单膝钉住硬扛：两把刀插在身前的地上撑着，头埋下去。发抖套 foxShiver。手臂是照手和刀尖要在的位置反解的 */
  kneelBrace: kneel({ pitch: -12, bend: 30, head: [-4, 0, 0], armR: [-91, -16, -12, 88], armL: [-80, 17, 10, 96], aimR: [-0.06, 0.85, -0.52, 0, 0.52, 0.86], aimL: [0.04, 0.88, -0.47, 0, 0.47, 0.88], ears: 0.9 }),
  /** 从上面那个姿势接：右手的刀还插在原处，左手刀拔到左后方贴着地，再贴地划到身前（刀尖一直挨着地） */
  kneelWind: kneel({ pitch: -10, bend: 26, twist: 30, head: [2, -24, 0], armR: [-75, -61, -20, 85], armL: [4, -9, -31, 61], aimR: [-0.06, 0.84, -0.55, 0, 0.55, 0.84], aimL: [-0.72, -0.52, -0.47, -0.45, 0.86, -0.25], ears: 0.7 }),
  kneelCut: kneel({ pitch: -16, bend: 34, twist: -22, head: [6, 14, 0], armR: [-113, 9, 5, 80], armL: [-23, 24, -38, 45], aimR: [-0.06, 0.89, -0.46, 0, 0.46, 0.89], aimL: [0.22, 0.97, -0.05, 0.85, -0.22, -0.48], ears: 0.5 }),
  /** 从裂缝里半身探出来：趴着悬在半空，两把刀从前面那人脖子两边伸过去。站哪用 foxBehindNeck 算 */
  riftReach: pose({ ground: 0, pitch: -64, bend: -14, twist: -14, head: [56, 14, 0], armR: [-107, 1, 11, 52], armL: [-115, 35, 35, 54], legR: [-10, 24, 5], legL: [-24, 46, 5], aimR: [-0.15, 0.45, 0.88, -0.99, -0.07, -0.13], aimL: [0.15, 0.43, 0.89, 0.99, -0.06, -0.13], ears: 0.2 }),
  /** 两把刀在喉咙前面交叉架住，脸从那人右肩后面露出来 */
  riftLock: pose({ ground: 0, pitch: -64, bend: -14, twist: -14, head: [56, 20, 6], armR: [-110, 0, 10, 41], armL: [-121, 39, 32, 42], legR: [-10, 24, 5], legL: [-24, 46, 5], aimR: [-0.8, 0.29, 0.53, -0.61, -0.35, -0.71], aimL: [0.77, 0.28, 0.57, 0.63, -0.34, -0.7], ears: 0.3 }),
  /** 一绞：两手往外、往后一拽 */
  riftCut: pose({ ground: 0, pitch: -58, bend: -26, twist: -14, head: [60, 16, 4], armR: [-68, -11, 20, 54], armL: [-83, 61, -1, 28], legR: [-10, 24, 5], legL: [-24, 46, 5], aimR: [-0.98, 0.15, 0.11, -0.17, -0.53, -0.83], aimL: [0.97, 0.17, 0.17, 0.23, -0.52, -0.82], ears: 0.6 }),
  /** 停下来喘 */
  pant: stand(16.4, [2.6, 3], [-3.6, 3], { pitch: -4, bend: 30, twist: -6, head: [-6, 4, 0], armR: [-26, 0, 14, 8], armL: [-30, 0, -14, 8], aimR: [0.3, 0.5, -0.82, 0, -0.85, -0.5], aimL: [-0.3, 0.5, -0.82, 0, -0.85, -0.5], ears: 1 }),
  /** 停下来抬头看 */
  stare: pose({ bend: 8, head: [10, 0, 0], armR: [-6, 0, 16, 10], armL: [-6, 0, -16, 10], legR: [6, 6, 6], legL: [-6, 6, 6], aimR: [0.35, 0.45, -0.82, 0, -0.85, -0.5], aimL: [-0.35, 0.45, -0.82, 0, -0.85, -0.5], ears: 0.5 }),
  /** 左手举着终端看，右手点 */
  tablet: stand(17.9, [-2.4, 1.6], [3.6, 1.4], { bend: 6, twist: -8, head: [-14, 6, 0], armR: [-74, 24, -10, 52], armL: [-66, 0, -4, 50], }),
  /** 往后空翻躲 */
  hopBack: pose({ ground: 0, pitch: 22, bend: 4, twist: -10, head: [-16, 10, 0], armR: [-58, 0, 26, 30], armL: [-64, 0, -6, 48], legR: [50, 60, 8], legL: [30, 76, 8] }),
  /** 伸手抓刀 */
  reach: pose({ ground: 0, pitch: -6, bend: -6, twist: 24, head: [16, -10, 0], armR: [-128, 8, 4, 10], armL: [22, 0, -44, 18], legR: [28, 34, 8], legL: [-30, 20, 8], aimR: [0, 0.3, 0.95, 0, 0.95, -0.3] }),
  /** 世界斩的收势：刀从头顶一路劈到脚前 */
  worldEnd: stand(12, [9.6, 2.4], [-12.4, 2.8], { pitch: -22, bend: 30, twist: 14, head: [30, -6, 0], armR: [-46, 0, -6, 4], armL: [30, 0, -46, 16], aimR: [0.03, 0.98, 0.06, 0, 0.06, -0.98] }),
  /** 收刀：左手扶鞘，右手把刀往回送 */
  noto: pose({ bend: 4, twist: 26, head: [-12, -22, 0], armR: [-29, 73, 1, 75], armL: [68, 17, 1, 93], legR: [8, 8, 6], legL: [-10, 8, 6], aimR: [-0.3, -0.92, -0.2, 0.2, 0.2, -0.95] }),
} as const satisfies Record<string, FoxPose>;
export type FoxPoseName = keyof typeof foxPoses;
/** rift 那三个姿势：前面那人的脖子在她身前哪里（往右、往前、往上，格，从 loc 算起） */
const neckAhead = [-0.2, 0.9, 1.02] as const;
/** 前面那人的脖子在 neck（场景坐标），酒狐脸朝 yaw 从背后探出来：她的 loc 放哪 */
export const foxBehindNeck = (neck: readonly [number, number, number], yaw: number): [number, number, number] => { const c = Math.cos(rad(yaw)), s = Math.sin(rad(yaw)), [x, y, z] = neckAhead; return [neck[0] - (x * c - y * s), neck[1] - (x * s + y * c), neck[2] - z]; };
/** 咬牙硬扛着抖：肩膀、两条手臂、头各抖各的，一阵紧一阵松。size 多厉害，1 正好看得出来。给 foxTrack 当一个一直在动的姿势用 */
export const foxShiver = (name: FoxPoseName | FoxPose, size = 1) => (sec: number): FoxPose => {
  const p = typeof name === 'string' ? foxPoses[name] : name, w = (hz: number, phase: number) => Math.sin(sec * hz * 2 * Math.PI + phase), k = size * (0.75 + 0.25 * w(1.7, 0.4)), arm = (a: Arm, side: 1 | -1): Arm => [a[0] + k * 0.9 * w(11.3, side), a[1], a[2] + k * side * 1.6 * w(13.1, side * 2), a[3] + k * 1.8 * w(12.2, side * 0.7)];
  return { ...p, bend: p.bend + k * 0.8 * w(11.7, 0), twist: p.twist + k * 0.7 * w(9.6, 1.9), lean: p.lean + k * 0.6 * w(12.7, 0.8), head: [p.head[0] + k * 0.9 * w(10.4, 2.6), p.head[1] + k * 0.6 * w(8.9, 0.3), p.head[2]], armR: arm(p.armR, 1), armL: arm(p.armL, -1) };
};

const mixAll = <T,>(a: T, b: T, k: number): T => {
  if (typeof a === 'number') return lerp(a, b as number, k) as T;
  if (Array.isArray(a)) return Array.from({ length: Math.max(a.length, (b as number[]).length) }, (_, i) => lerp((a[i] as number | undefined) ?? 0, (b as number[])[i] ?? 0, k)) as T;
  const out = {} as Record<string, unknown>;
  for (const key of Object.keys(a as object)) out[key] = mixAll((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key], k);
  return out as T;
};
export const mixPose = (a: FoxPose, b: FoxPose, k: number): FoxPose => (k <= 0 ? a : k >= 1 ? b : mixAll(a, b, k));

/** 跑：压低了往前倾，肩膀和腿反着拧，空着的左手前后甩、拿刀的手往后拖。cycles 每加 1 左右各一步，按 foxCadence 积；v 格/秒 */
export const foxRun = (cycles: number, v: number, hands: Pick<FoxPose, 'armR' | 'armL' | 'aimR' | 'aimL'> = { armR: [46, 0, 34, 14], armL: [-22, 0, -18, 72], aimR: [0.35, -0.9, 0.05, 0, 0.05, -1], aimL: downL }): FoxPose => {
  const g = foxGait(cycles, v), pitch = -lerp(12, 40, g.effort), bend = lerp(5, 9, g.effort) + 5 * g.press, twist = -lerp(8, 17, g.effort) * g.swing;
  const leg = (j: typeof g.R): Leg => [j.thigh - pitch, j.knee, 3, j.foot, 1];
  // 手臂前后甩：往后拖着的只跟着肩膀晃一点
  const arm = (a: Arm, forward: number): Arm => { const free = a[0] < 0 ? lerp(18, 44, g.effort) : 5; return [a[0] - free * forward, a[1], a[2], a[3] + (a[0] < 0 ? 16 * forward : 0)]; };
  const p: FoxPose = {
    pitch, roll: 0, drill: 0, ground: 1, lift: 0, bend, twist, lean: 2.5 * g.swing, head: [Math.min(40, bend - pitch - 8), -twist * 0.8, 0],
    armR: arm(hands.armR, -g.swing), armL: arm(hands.armL, g.swing), legR: leg(g.R), legL: leg(g.L), aimR: hands.aimR, aimL: hands.aimL, ears: lerp(0.15, 0.5, g.effort),
  };
  return { ...p, lift: Math.max(0, g.hip * pixel - soleDepth(p)) };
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
