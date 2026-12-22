// S17 泰坦的四拍戏：炸开双臂 → 举高往下一按 → 一只手把画面右边的雪浪扫走 → 低头盯住镜头。反拍上提起来，正拍上砸到位、停住，一步带起一圈雪浪。
// 全片只有这一镜一拍一停：用户 12-22「那个雪傀儡泰坦走一步冒出一步雪浪，卡点停顿感还是拉到和上个版本一样的程度」。所以这里按真实时间写，不走演戏的钟。
// armAt 决战别的镜头也用。手的位置写泰坦自己的坐标：+x 左手边、−y 正前方、+z 上。
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, easeInOutSine, lerp, smoothstep } from '@engine/core/数学.ts';
import { fromTitan, mixTitan, titanIdle, turnToScene, type Stand, type TitanArm, type TitanPose } from '../../角色/姿势.ts';
import { beatAt, realSec } from '../../演出/节拍.ts';

/** 砸一下，0 → 1（真实时间）：先往反方向收 back，再在最后几帧里猛地砸到位，冲过头 over 晃两下收住 */
export const strike = (sec: number, hit: number, windup: number, over: number, back = 0) => {
  const t = sec - hit;
  if (t >= 0) return 1 + over * Math.exp(-7 * t) * Math.sin(t * 19);
  const u = clamp01(1 + t / windup);
  if (back <= 0) return u ** 1.8;
  return u < 0.6 ? -back * easeInOutSine(u / 0.6) : lerp(-back, 1, ((u - 0.6) / 0.4) ** 1.7);
};

/** 泰坦自己坐标里的一条胳膊 */
export const armAt = ({ stand, hand, elbow, point, palm, spread = 0.9, curl = 0.2 }: { stand: Stand; hand: V3; elbow: V3; point: V3; palm: V3; spread?: number; curl?: number }): TitanArm => ({
  hand: fromTitan(stand, hand), elbow: turnToScene(stand.yaw, elbow), point: turnToScene(stand.yaw, point), palm: turnToScene(stand.yaw, palm), spread, curl,
});
/** 两条胳膊左右对称：给左手的，右手照镜子来 */
const both = (stand: Stand, a: { hand: V3; elbow: V3; point: V3; palm: V3; spread?: number; curl?: number }) => {
  const flip = ([x, y, z]: V3): V3 => [-x, y, z];
  return { left: armAt({ stand, ...a }), right: armAt({ stand, ...a, hand: flip(a.hand), elbow: flip(a.elbow), point: flip(a.point), palm: flip(a.palm) }) };
};

/** 四拍各落在哪一刻。第 1 拍等雪团炸开一点才撑到头，露出来时正在炸开 */
export const actBeats = { burst: beatAt(17) + 0.1, press: beatAt(17, 2), sweep: beatAt(17, 3), stare: beatAt(17, 4) };

export const titanAct = (film: number, stand: Stand): TitanPose => {
  // 摇摆退到底下，只留四成
  const idle = titanIdle(film, stand, { amount: 0.4 }), base = { roll: idle.roll!, squash: idle.squash! };
  const [r0, r1, r2] = base.roll;
  const gather: TitanPose = { ...base, pitch: [4, 7, 12], squash: base.squash - 0.05, ...both(stand, { hand: [5, -14, 22], elbow: [1, -0.3, -0.5], point: [-0.8, -0.5, 0.4], palm: [-0.3, 0.9, 0], spread: 0.3, curl: 0.7 }) };
  const burst: TitanPose = {
    ...base,
    pitch: [-2, -3, 4],
    squash: base.squash + 0.03,
    left: armAt({ stand, hand: [25, -8, 39], elbow: [0.35, 0.5, -1], point: [0.75, -0.4, 0.8], palm: [-0.25, -1, -0.1], spread: 1, curl: 0.12 }),
    right: armAt({ stand, hand: [-25.5, -8, 31], elbow: [-0.35, 0.5, -1], point: [-0.85, -0.4, 0.55], palm: [0.25, -1, -0.1], spread: 1, curl: 0.12 }),
  };
  const hoist: TitanPose = { ...base, pitch: [-3, -4, -9], squash: base.squash + 0.05, ...both(stand, { hand: [21, -7, 41], elbow: [0.6, 0.6, -0.7], point: [0.35, -0.8, 0.25], palm: [0.1, -0.35, -1], spread: 0.9, curl: 0.3 }) };
  // 手停在浪背上面：再往下按就埋进雪里，只剩几截指头戳在外面
  const press: TitanPose = { ...base, pitch: [6, 9, 10], squash: base.squash - 0.07, ...both(stand, { hand: [21, -11, 22.5], elbow: [0.9, 0.4, 0.5], point: [0.75, -0.75, -0.1], palm: [0, -0.15, -1], spread: 1, curl: 0.05 }) };
  // 手压在腰的高度横过来：抬高了，从下往上看正好扫过脸
  const cross: TitanPose = {
    ...base,
    pitch: [2, 3, 5],
    twist: -24,
    headYaw: 4,
    left: armAt({ stand, hand: [-7, -15, 15], elbow: [0.7, -0.6, -0.4], point: [-0.8, -0.55, -0.1], palm: [-0.3, -0.4, -0.85], spread: 0.7, curl: 0.35 }),
    right: armAt({ stand, hand: [-19, 2, 16], elbow: [-1, 0.6, 0.2], point: [-0.3, -0.5, -0.8], palm: [0.6, -0.6, 0], spread: 0.5, curl: 0.5 }),
  };
  const sweep: TitanPose = {
    ...base,
    roll: [r0 + 4, r1 + 4, r2 - 3],
    pitch: [3, 4, 4],
    twist: 24,
    headYaw: 10,
    left: armAt({ stand, hand: [29, -8, 20], elbow: [0.3, 0.8, -0.5], point: [0.7, -0.45, 0.45], palm: [0.9, -0.3, -0.35], spread: 1, curl: 0.1 }),
    right: armAt({ stand, hand: [-20, 7, 19], elbow: [-0.8, 0.8, 0.2], point: [-0.7, 0.2, -0.6], palm: [0.5, -0.7, 0], spread: 0.6, curl: 0.45 }),
  };
  const breathe: TitanPose = { ...base, pitch: [-3, -4, -7], squash: base.squash + 0.04, ...both(stand, { hand: [19, -4, 25], elbow: [1, 0.5, 0], point: [0.35, -0.5, -0.7], palm: [-0.6, -0.6, 0], spread: 0.6, curl: 0.45 }) };
  const stare: TitanPose = { ...base, pitch: [7, 9, 18], headYaw: 6, squash: base.squash - 0.04, ...both(stand, { hand: [21, -13, 16], elbow: [1, 0.5, 0.35], point: [0.25, -0.85, -0.3], palm: [-0.55, -0.35, -0.6], spread: 1, curl: 0.42 }) };
  const sec = realSec(film), keys: readonly [at: number, pose: TitanPose, windup: number, over: number, back?: number][] = [
    [actBeats.burst, burst, 0.2, 0.18],
    [beatAt(17, 1.62), hoist, 0.24, 0],
    [actBeats.press, press, 0.2, 0.14, 0.06],
    [beatAt(17, 2.62), cross, 0.24, 0],
    [actBeats.sweep, sweep, 0.32, 0.18, 0.08],
    [beatAt(17, 3.6), breathe, 0.24, 0],
    [actBeats.stare, stare, 0.2, 0.12, 0.08],
  ];
  return keys.reduce((pose, [at, next, windup, over, back]) => mixTitan(pose, next, strike(sec, at, windup, over, back), stand), gather);
};
/** 眼里的光：第 4 拍前先暗下去，拍点上猛一亮，之后比平常亮一截 */
export const stareGlow = (film: number, calm: number) => {
  const t = realSec(film) - actBeats.stare + 0.03, dim = smoothstep(-0.26, -0.05, t);
  return lerp(calm * (1 - 0.8 * dim), calm + 0.6 + 1.3 * Math.exp(-Math.max(0, t) / 0.18), smoothstep(-0.035, 0, t));
};
