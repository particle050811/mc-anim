// S17 泰坦的一套动作：炸开双臂 → 往下一按 → 一只手把画面右边的雪浪扫走 → 低头盯住镜头。一个接一个连着走，中间不停（用户 12-22「稍微流畅连续一点」）。
// armAt 决战别的镜头也用。手的位置写泰坦自己的坐标：+x 左手边、−y 正前方、+z 上。
import type { V3 } from '@engine/core/坐标.ts';
import { lerp, smoothstep } from '@engine/core/数学.ts';
import { fromTitan, titanChain, titanIdle, turnToScene, type Stand, type TitanArm, type TitanPose } from '../../角色/姿势.ts';
import { beatAt, hitPulse } from '../../手书/节拍.ts';

/** 泰坦自己坐标里的一条胳膊 */
export const armAt = ({ stand, hand, elbow, point, palm, spread = 0.9, curl = 0.2 }: { stand: Stand; hand: V3; elbow: V3; point: V3; palm: V3; spread?: number; curl?: number }): TitanArm => ({
  hand: fromTitan(stand, hand), elbow: turnToScene(stand.yaw, elbow), point: turnToScene(stand.yaw, point), palm: turnToScene(stand.yaw, palm), spread, curl,
});
/** 两条胳膊左右对称：给左手的，右手照镜子来 */
const both = (stand: Stand, a: { hand: V3; elbow: V3; point: V3; palm: V3; spread?: number; curl?: number }) => {
  const flip = ([x, y, z]: V3): V3 => [-x, y, z];
  return { left: armAt({ stand, ...a }), right: armAt({ stand, ...a, hand: flip(a.hand), elbow: flip(a.elbow), point: flip(a.point), palm: flip(a.palm) }) };
};

/** 每个动作哪一刻到位。切进来时双臂正炸到一半，冲击帧的剪影里就在动 */
export const actBeats = { burst: beatAt(17) + 0.28, press: beatAt(17, 2) + 0.04, sweep: beatAt(17, 3) + 0.08, stare: beatAt(17, 4) + 0.06 };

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
  const stare: TitanPose = { ...base, pitch: [7, 9, 18], headYaw: 6, squash: base.squash - 0.04, ...both(stand, { hand: [21, -13, 16], elbow: [1, 0.5, 0.35], point: [0.25, -0.85, -0.3], palm: [-0.55, -0.35, -0.6], spread: 1, curl: 0.42 }) };
  return titanChain(film, stand, gather, [
    { at: actBeats.burst, pose: burst },
    { at: actBeats.press, pose: press },
    { at: beatAt(17, 2.6), pose: cross },
    { at: actBeats.sweep, pose: sweep },
    { at: actBeats.stare, pose: stare },
  ]);
};
/** 眼里的光：盯过来之前先暗下去，到位时亮起来，之后比平常亮一截 */
export const stareGlow = (film: number, calm: number) => {
  const lit = actBeats.stare, dim = smoothstep(lit - 0.5, lit - 0.14, film);
  return lerp(calm * (1 - 0.6 * dim), calm + 0.6 + 1.3 * hitPulse(film, lit, 0.35), smoothstep(lit - 0.14, lit + 0.04, film));
};
