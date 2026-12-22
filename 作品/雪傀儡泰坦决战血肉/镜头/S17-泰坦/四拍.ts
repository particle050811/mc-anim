// S17 泰坦的四拍戏：炸开双臂 → 举高往下一按 → 一只手把画面右边的雪浪扫走 → 低头盯住镜头。一拍一个姿势，拍前往反方向收，正拍打到位（用户 12-22「每个生物都有各自的动作，不只是跟随音乐单纯摇摆」）。
// playKeys、armAt 是泰坦按拍换姿势的写法，决战别的镜头也用。手的位置写泰坦自己的坐标：+x 左手边、−y 正前方、+z 上。
import type { V3 } from '@engine/core/坐标.ts';
import { smoothstep } from '@engine/core/数学.ts';
import { fromTitan, mixTitan, slamTo, titanIdle, turnToScene, type Stand, type TitanArm, type TitanPose } from '../../角色/姿势.ts';
import { beatAt, hitPulse } from '../../手书/节拍.ts';

export type TitanKey = { /** 哪一刻到位（全片秒） */ at: number; pose: TitanPose; /** 提前几秒起手、冲过头多少、拍前往反方向收多少，照 slamTo */ windup?: number; over?: number; back?: number };
/** 从 first 起，一个接一个换到 keys 里的姿势 */
export const playKeys = (film: number, stand: Stand, first: TitanPose, keys: readonly TitanKey[]): TitanPose =>
  keys.reduce((pose, { at, pose: next, windup, over, back }) => mixTitan(pose, next, slamTo(film, at, windup, over, back), stand), first);

/** 泰坦自己坐标里的一条胳膊 */
export const armAt = ({ stand, hand, elbow, point, palm, spread = 0.9, curl = 0.2 }: { stand: Stand; hand: V3; elbow: V3; point: V3; palm: V3; spread?: number; curl?: number }): TitanArm => ({
  hand: fromTitan(stand, hand), elbow: turnToScene(stand.yaw, elbow), point: turnToScene(stand.yaw, point), palm: turnToScene(stand.yaw, palm), spread, curl,
});
/** 两条胳膊左右对称：给左手的，右手照镜子来 */
const both = (stand: Stand, a: { hand: V3; elbow: V3; point: V3; palm: V3; spread?: number; curl?: number }) => {
  const flip = ([x, y, z]: V3): V3 => [-x, y, z];
  return { left: armAt({ stand, ...a }), right: armAt({ stand, ...a, hand: flip(a.hand), elbow: flip(a.elbow), point: flip(a.point), palm: flip(a.palm) }) };
};

/** 四拍各落在哪一刻。第 1 拍等黑白冲击帧过半才撑到头，剪影里正在炸开 */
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
  const cross: TitanPose = {
    ...base,
    pitch: [2, 3, 5],
    twist: -24,
    headYaw: 4,
    left: armAt({ stand, hand: [-9, -16, 27], elbow: [0.3, -1, -0.2], point: [-0.75, -0.55, 0.35], palm: [-0.2, -0.7, -0.5], spread: 0.6, curl: 0.4 }),
    right: armAt({ stand, hand: [-19, 2, 16], elbow: [-1, 0.6, 0.2], point: [-0.3, -0.5, -0.8], palm: [0.6, -0.6, 0], spread: 0.5, curl: 0.5 }),
  };
  const sweep: TitanPose = {
    ...base,
    roll: [r0 + 4, r1 + 4, r2 - 3],
    pitch: [3, 4, 4],
    twist: 24,
    headYaw: 10,
    left: armAt({ stand, hand: [30, -7, 27], elbow: [0.1, 0.8, -0.6], point: [0.45, -0.35, 0.85], palm: [1, -0.25, -0.2], spread: 1, curl: 0.08 }),
    right: armAt({ stand, hand: [-20, 7, 19], elbow: [-0.8, 0.8, 0.2], point: [-0.7, 0.2, -0.6], palm: [0.5, -0.7, 0], spread: 0.6, curl: 0.45 }),
  };
  const breathe: TitanPose = { ...base, pitch: [-3, -4, -7], squash: base.squash + 0.04, ...both(stand, { hand: [19, -4, 25], elbow: [1, 0.5, 0], point: [0.35, -0.5, -0.7], palm: [-0.6, -0.6, 0], spread: 0.6, curl: 0.45 }) };
  const stare: TitanPose = { ...base, pitch: [7, 9, 18], headYaw: 6, squash: base.squash - 0.04, ...both(stand, { hand: [21, -13, 16], elbow: [1, 0.5, 0.35], point: [0.25, -0.85, -0.3], palm: [-0.55, -0.35, -0.6], spread: 1, curl: 0.42 }) };
  return playKeys(film, stand, gather, [
    { at: actBeats.burst, pose: burst, windup: 0.2, over: 0.18 },
    { at: beatAt(17, 1.62), pose: hoist, windup: 0.24, over: 0 },
    { at: actBeats.press, pose: press, windup: 0.2, over: 0.14, back: 0.06 },
    { at: beatAt(17, 2.62), pose: cross, windup: 0.24, over: 0 },
    { at: actBeats.sweep, pose: sweep, windup: 0.32, over: 0.18, back: 0.08 },
    { at: beatAt(17, 3.6), pose: breathe, windup: 0.24, over: 0 },
    { at: actBeats.stare, pose: stare, windup: 0.2, over: 0.12, back: 0.08 },
  ]);
};
/** 眼里的光：第 4 拍前先暗下去，拍点上猛一亮，之后比平常亮一截 */
export const stareGlow = (film: number, calm: number) => {
  const lit = actBeats.stare - 0.03, dim = smoothstep(lit - 0.26, lit - 0.05, film);
  return film < lit ? calm * (1 - 0.8 * dim) : calm + 0.6 + 1.3 * hitPulse(film, lit, 0.18);
};
