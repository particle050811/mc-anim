// 双刀这一段酒狐自己的姿势（纯数据、纯函数）：觉醒、平飞、两把刀的各种招。预备（Wind）和收势（End）成对写，出手那几帧从一个直接插到另一个。
// 角度的约定同 酒狐姿势.ts。刀尖、刃口往哪指在这里一律按「她面朝的水平方向」写（右 +X、前 +Y、上 +Z），身子前后倒多少由 posed 换算掉，不用自己心算。
// 人侧翻（roll）、自转（drill）、翻跟头的时候刀跟着人走，用 turned、flipped 换。
import type { V3 } from '@engine/core/坐标.ts';
import { rad } from '@engine/core/数学.ts';
import { foxPose, type Aim, type FoxPose } from '../../../角色/酒狐姿势.ts';

const eachVec = (a: Aim, f: (v: V3) => V3): Aim => [...f([a[0], a[1], a[2]]), ...f([a[3], a[4], a[5]])];
/** 摆一个姿势，刀的方向按水平朝向写 */
const posed = (p: Partial<FoxPose>): FoxPose => {
  const q = foxPose(p), c = Math.cos(rad(q.pitch)), s = Math.sin(rad(q.pitch)), level = (v: V3): V3 => [v[0], v[1] * c + v[2] * s, v[2] * c - v[1] * s];
  return { ...q, aimR: eachVec(q.aimR, level), aimL: eachVec(q.aimL, level) };
};
/** 整个人侧翻 roll 度（正 = 往左倒）、绕自己转 drill 度，两把刀跟着人一起转 */
export const turned = (p: FoxPose, roll: number, drill = 0): FoxPose => {
  const [c, s, cr, sr] = [Math.cos(rad(drill)), Math.sin(rad(drill)), Math.cos(rad(roll)), Math.sin(rad(roll))];
  const turn = (v: V3): V3 => { const x = v[0] * c + v[1] * s; return [x * cr - v[2] * sr, v[1] * c - v[0] * s, x * sr + v[2] * cr]; };
  return { ...p, roll, drill, aimR: eachVec(p.aimR, turn), aimL: eachVec(p.aimL, turn) };
};
/** 再往前翻 deg 度的跟头（负 = 往前），刀跟着人走 */
export const flipped = (p: FoxPose, deg: number): FoxPose => ({ ...p, pitch: p.pitch + deg });
/** 左右对调：右手的招换成左手来 */
export const mirrored = (p: FoxPose): FoxPose => {
  const flip = (a: Aim): Aim => [-a[0], a[1], a[2], -a[3], a[4], a[5]];
  return {
    ...p, roll: -p.roll, drill: -p.drill, twist: -p.twist, lean: -p.lean, head: [p.head[0], -p.head[1], -p.head[2]],
    armR: [p.armL[0], -p.armL[1], -p.armL[2], p.armL[3]], armL: [p.armR[0], -p.armR[1], -p.armR[2], p.armR[3]], legR: p.legL, legL: p.legR, aimR: flip(p.aimL), aimL: flip(p.aimR),
  };
};
/** 两只手对称着摆，只写右手 */
const both = (arm: FoxPose['armR'], aim: Aim): Pick<FoxPose, 'armR' | 'armL' | 'aimR' | 'aimL'> => ({ armR: arm, armL: [arm[0], -arm[1], -arm[2], arm[3]], aimR: aim, aimL: [-aim[0], aim[1], aim[2], -aim[3], aim[4], aim[5]] });
/** 平飞时的腿：前腿收着、后腿蹬直，照参考片追拍那几帧 */
const flying = { legR: [48, 78, 3], legL: [-20, 26, 3] } as const satisfies Pick<FoxPose, 'legR' | 'legL'>;

export const dualPoses = {
  // ── 起手 ──
  /** 猛一回头：重心还在上一刀里，头和肩膀先拧过来 */
  whip: posed({ pitch: -8, bend: 12, twist: 40, head: [4, 44, 0], armR: [-20, -20, 62, 18], armL: [24, 0, -40, 20], legR: [30, 40, 14], legL: [-30, 28, 12], aimR: [0.75, 0.3, -0.5, 0.2, -0.7, -0.6] }),
  /** 被结界的火掀飞：身子对折，手脚往前甩 */
  blown: posed({ ground: 0, pitch: 34, bend: 30, twist: -16, head: [-30, -14, 8], armR: [-96, 0, 34, 14], armL: [-110, 0, -40, 18], legR: [74, 30, 12], legL: [58, 54, 14], aimR: [0.5, 0.6, 0.6, 0, 0.6, -0.6], ears: 0.8 }),
  // ── 觉醒 ──
  /** 压低身子，右手拖着刀，左手扣住腰上第二把的柄 */
  grip: posed({ pitch: -12, bend: 18, twist: 10, head: [18, -8, 0], armR: [30, 0, 58, 14], armL: [26, 0, -34, 78], legR: [50, 68, 14], legL: [-34, 46, 12], aimR: [0.72, -0.5, -0.48, 0, 0.4, -0.9], aimL: [-0.35, 0.72, 0.6, 0, 0.6, -0.72], ears: 0.7 }),
  /** 拔出来那一下：两条手臂从腰间往斜上方甩开，胸口挺出去 */
  rip: posed({ ground: 0, pitch: 6, bend: -20, head: [2, 0, 0], ...both([-40, 0, 116, 6], [0.72, 0.12, 0.68, -0.68, 0, 0.72]), legR: [30, 56, 8], legL: [-22, 30, 8], ears: 0.2 }),
  /** 托在旋风里：两臂斜下摊开，刀尖朝外朝下，一膝提着（参考片 26.2 秒） */
  aloft: posed({ ground: 0, pitch: 2, bend: -9, head: [-3, 0, 0], ...both([-12, 0, 42, 8], [0.82, 0.16, -0.55, 0.1, 0.25, -0.95]), legR: [40, 62, 4], legL: [-6, 14, 4] }),
  /** 张着刀转一圈 */
  flare: posed({ ground: 0, pitch: -6, bend: 2, head: [4, 0, 0], armR: [-66, 0, 82, 4], armL: [36, 0, -84, 4], legR: [36, 66, 6], legL: [-24, 40, 6], aimR: [0.95, 0.3, -0.06, -0.3, 0.95, 0], aimL: [-0.95, -0.3, -0.06, 0.3, -0.95, 0] }),
  /** 往前扑出去之前往下一沉 */
  coil: posed({ pitch: -34, bend: 22, twist: -12, head: [44, 6, 0], ...both([46, 0, 40, 10], [0.44, -0.86, -0.22, 0.1, 0.2, -1]), legR: [66, 92, 12], legL: [-44, 40, 12], ears: 0.6 }),
  // ── 平飞 ──
  /** 平着飞：两把刀拖在身后 */
  glide: posed({ ground: 0, pitch: -58, bend: 4, head: [46, 0, 0], ...flying, ...both([16, 0, 40, 4], [0.34, -0.93, -0.12, 0, 0.1, -1]), ears: 0.9 }),
  // ── 招 ──
  /** 左右剪：两臂张到最开，两把刀从两边往中间合 */
  scissorWind: posed({ ground: 0, pitch: -24, bend: -8, head: [22, 0, 0], ...both([-52, 0, 96, 8], [0.9, -0.42, 0.08, 0.42, 0.9, 0]), ...flying }),
  scissorEnd: posed({ ground: 0, pitch: -40, bend: 18, head: [34, 0, 0], armR: [-84, 34, -34, 16], armL: [-70, -34, 30, 22], legR: [30, 60, 8], legL: [-34, 34, 8], aimR: [-0.8, 0.6, 0.12, -0.6, -0.8, 0], aimL: [0.8, 0.6, -0.1, 0.6, -0.8, 0] }),
  /** 十字劈：两把刀举过头顶交叉，一齐劈开到两胯外 */
  crossWind: posed({ ground: 0, pitch: 10, bend: -22, head: [-4, 0, 0], ...both([-172, 12, -22, 44], [-0.42, -0.6, 0.68, -0.4, 0.6, 0.65]), legR: [46, 92, 8], legL: [-4, 76, 8] }),
  crossEnd: posed({ ground: 0, pitch: -42, bend: 28, head: [40, 0, 0], ...both([-26, 0, 48, 4], [0.78, 0.36, -0.5, 0.2, -0.6, -0.8]), legR: [44, 52, 12], legL: [-42, 30, 12] }),
  /** 陀螺：蹲低，一把刀在前一把在后，横着扫；人转靠 spin */
  top: posed({ pitch: -14, bend: 14, head: [14, 0, 0], armR: [-64, 0, 80, 4], armL: [48, 0, -84, 4], legR: [66, 104, 14], legL: [6, 34, 34], aimR: [0.93, 0.34, -0.1, -0.34, 0.93, 0], aimL: [-0.93, -0.34, -0.1, 0.34, -0.93, 0] }),
  /** 风车：人摊成大字侧着转，两把刀接在手臂外头画一个竖着的大圆；转用 turned */
  wheel: posed({ ground: 0, bend: 0, head: [6, 0, 0], armR: [-6, 0, 90, 2], armL: [-6, 0, -90, 2], legR: [16, 24, 22], legL: [-16, 24, 22], aimR: [1, 0.05, 0, 0, 0, 1], aimL: [-1, 0.05, 0, 0, 0, -1] }),
  /** 钻：两把刀并在头顶，人和刀拧成一根锥子；转用 turned，所以刀按身体写（头顶 = 上） */
  lance: foxPose({ ground: 0, pitch: -88, bend: 0, head: [16, 0, 0], ...both([-174, 0, 8, 6], [-0.1, 0.02, 1, 1, 0, 0.1]), legR: [-2, 8, 2], legL: [-8, 14, 2], ears: 1 }),
  /** 天上砸下来：两把刀并着举到背后，整个人弓成一张弓 */
  axeWind: posed({ ground: 0, pitch: 16, bend: -30, head: [-20, 0, 0], ...both([-178, 0, 10, 52], [0.1, -0.9, 0.36, 0, 0.36, 0.9]), legR: [20, 104, 8], legL: [2, 92, 8] }),
  axeEnd: posed({ pitch: -30, bend: 34, head: [46, 0, 0], ...both([-66, 0, 2, 4], [0.1, 0.97, -0.2, 0, -0.2, -0.97]), legR: [74, 98, 22], legL: [-6, 84, 20], ears: 0.6 }),
  /** 双刀上撩：从身后贴着地拉到头顶 */
  riseWind: posed({ ground: 0, pitch: -40, bend: 24, twist: 0, head: [40, 0, 0], ...both([30, 0, 30, 6], [0.36, -0.7, -0.62, 0, 0.65, -0.75]), legR: [30, 76, 6], legL: [-26, 50, 6] }),
  riseEnd: posed({ ground: 0, pitch: 12, bend: -26, head: [18, 0, 0], ...both([-164, 0, 34, 4], [0.42, 0.1, 0.9, 0, 1, -0.1]), legR: [-6, 34, 6], legL: [-26, 30, 6] }),
  /** 双刀并着平扫：两把都甩到右后，压低了抡到左边，扫脚下 */
  lowWind: posed({ pitch: -30, bend: 24, twist: -48, head: [30, 40, 0], armR: [18, 0, 66, 12], armL: [-66, -46, 34, 30], legR: [-20, 70, 24], legL: [64, 92, 18], aimR: [0.86, -0.5, -0.1, 0.5, 0.86, 0], aimL: [0.95, -0.28, -0.12, 0.28, 0.95, 0] }),
  lowEnd: posed({ pitch: -34, bend: 26, twist: 52, head: [34, -44, 0], armR: [-68, 46, -30, 12], armL: [14, 0, -70, 8], legR: [62, 88, 20], legL: [-28, 58, 26], aimR: [-0.94, 0.32, -0.1, -0.32, -0.94, 0], aimL: [-0.88, -0.46, -0.1, 0.46, -0.88, 0] }),
  /** 双刀突刺：收在腰两边，整个人并着往前捅 */
  thrustWind: posed({ ground: 0, pitch: -44, bend: 12, head: [40, 0, 0], ...both([44, 0, 34, 84], [0.1, 0.99, -0.04, 0, -0.04, -1]), legR: [56, 84, 6], legL: [-16, 44, 6] }),
  thrustEnd: posed({ ground: 0, pitch: -60, bend: 0, head: [50, 0, 0], ...both([-148, 6, 12, 4], [-0.06, 1, 0.02, 0, 0.02, -1]), legR: [2, 22, 4], legL: [-16, 30, 4], ears: 1 }),
  /** 甩出左手那把 */
  throwWind: posed({ ground: 0, pitch: -36, bend: 0, twist: 38, head: [36, -34, 0], armR: [10, 0, 44, 8], armL: [-128, 0, -52, 58], ...flying, aimR: [0.4, -0.9, -0.1, 0, 0.1, -1], aimL: [-0.5, -0.7, 0.5, -0.5, 0.5, 0.2] }),
  throwEnd: posed({ ground: 0, pitch: -52, bend: 10, twist: -34, head: [44, 30, 0], armR: [22, 0, 52, 6], armL: [-128, -14, 10, 4], ...flying, aimR: [0.5, -0.85, 0, 0, 0.1, -1], aimL: [0, 1, 0.1, 0, 0.1, -1] }),
  /** 从背后剪住脖子：两把刀从她肩膀两边伸过去，在她喉咙前面叉住 */
  collar: posed({ pitch: -10, bend: 6, head: [4, 0, 12], ...both([-104, 0, 22, 14], [-0.52, 0.85, 0.06, -0.85, -0.52, 0]), legR: [30, 40, 12], legL: [-24, 22, 12] }),
  /** 单手横拉，左手护着；mirrored 就是另一只手 */
  pullWind: posed({ pitch: -12, bend: 8, twist: -50, head: [10, 44, 0], armR: [-34, -30, 90, 24], armL: [-54, 0, -20, 60], legR: [-22, 34, 12], legL: [38, 46, 12], aimR: [0.42, -0.9, 0.12, 0.9, 0.42, 0], aimL: [0.5, 0.5, 0.7, 0, 0.7, -0.7] }),
  pullEnd: posed({ pitch: -20, bend: 14, twist: 48, head: [14, -42, 0], armR: [-82, 44, -22, 8], armL: [30, 0, -62, 14], legR: [44, 48, 12], legL: [-36, 24, 12], aimR: [-0.9, 0.42, 0, -0.42, -0.9, 0], aimL: [-0.6, -0.75, 0.1, -0.75, 0.6, 0] }),
  /** 左手的刀钉死在她身上，右手举起来往下剁 */
  pinWind: posed({ pitch: -10, bend: 2, twist: 16, head: [14, -10, 0], armR: [-176, 0, 14, 62], armL: [-88, 0, -4, 8], legR: [40, 52, 12], legL: [-30, 26, 12], aimR: [0.12, -0.8, 0.58, 0, 0.58, 0.8], aimL: [0.12, 0.99, 0.12, 0, 0.1, -1] }),
  pinEnd: posed({ pitch: -26, bend: 22, twist: -14, head: [32, 10, 0], armR: [-72, 6, -8, 4], armL: [-92, 0, -2, 34], legR: [50, 62, 12], legL: [-38, 30, 12], aimR: [-0.04, 0.96, -0.26, 0, -0.26, -0.96], aimL: [0.12, 0.99, 0.12, 0, 0.1, -1] }),
  /** 反握，从背后往里扎 */
  stabWind: posed({ pitch: 8, bend: -16, head: [-2, 0, 0], ...both([-150, 0, 34, 74], [0.1, 0.86, -0.5, 0, -0.5, -0.86]), legR: [34, 46, 10], legL: [-24, 26, 10] }),
  stabEnd: posed({ pitch: -22, bend: 22, head: [26, 0, 0], ...both([-88, 0, 2, 12], [-0.12, 0.99, -0.08, 0, -0.08, -1]), legR: [54, 64, 12], legL: [-42, 26, 12] }),
  /** 背对着她，两把刀往身后一齐抹 */
  backWind: posed({ pitch: -16, bend: 18, twist: 30, head: [6, 40, 0], armR: [-78, 60, -20, 30], armL: [-78, -60, 20, 30], legR: [42, 54, 12], legL: [-30, 30, 12], aimR: [-0.86, 0.45, 0.2, 0.45, 0.86, 0], aimL: [0.86, 0.45, 0.2, -0.45, 0.86, 0] }),
  backEnd: posed({ pitch: -30, bend: 20, twist: 0, head: [20, 30, 0], ...both([24, 0, 80, 4], [0.72, -0.69, 0.06, 0.69, 0.72, 0]), legR: [50, 60, 12], legL: [-46, 24, 12] }),
  // ── 收尾 ──
  /** 最后那一下的预备：两把刀交叉收在肩后 */
  lastWind: posed({ pitch: -38, bend: 26, twist: 0, head: [46, 0, 0], armR: [-58, 78, -30, 74], armL: [-58, -78, 30, 74], legR: [70, 84, 14], legL: [-52, 34, 14], aimR: [-0.7, -0.6, 0.4, -0.6, 0.7, 0], aimL: [0.7, -0.6, 0.4, 0.6, 0.7, 0], ears: 0.8 }),
  lastEnd: posed({ pitch: -34, bend: 14, head: [36, 0, 0], ...both([10, 0, 92, 2], [0.94, -0.32, -0.02, -0.3, -0.9, 0.2]), legR: [62, 60, 16], legL: [-54, 14, 16], ears: 0.7 }),
  /** 贴地滑出去：一膝深蹲，两把刀尖划着地 */
  brake: posed({ pitch: -18, bend: 30, twist: -10, head: [30, 8, 0], ...both([22, 0, 60, 8], [0.76, -0.42, -0.48, 0.2, 0.4, -0.9]), legR: [70, 96, 20], legL: [-20, 60, 26], ears: 0.7 }),
} as const satisfies Record<string, FoxPose>;
export type DualPoseName = keyof typeof dualPoses;
