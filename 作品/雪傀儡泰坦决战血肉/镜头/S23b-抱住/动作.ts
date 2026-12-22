// S23b 的动作：整个身子倒在獠牙冠上，脸贴着眼睛。胳膊从身前兜过去箍紧，往里挪半掌再箍得更紧，三根手指一根接一根扣进眼皮。南瓜里的光一路暗下去。
import { lerp, smoothstep } from '@engine/core/数学.ts';
import { slamTo, strain, titanChain, type Stand, type TitanPose } from '../../角色/姿势.ts';
import { battleMountain } from '../../地点/巨山.ts';
import { beatAt, hitPulse } from '../../手书/节拍.ts';

const [cx, , cz] = battleMountain.crown;
export const crownYaw = -56;
export const stand: Stand = { at: [cx - 43, 2, cz - 40], yaw: 58 };
const firstGrip = beatAt(23, 3) + 0.24, secondGrip = beatAt(23, 4) + 0.04;
/** 手指扣进去的那三下 */
export const digAt = [secondGrip + 0.04, secondGrip + 0.18, secondGrip + 0.32] as const;
/** 箍紧的劲：冠被勒得一缩 */
export const squeezeAt = (film: number) => 0.7 * hitPulse(film, firstGrip, 0.45, 0.18) + hitPulse(film, secondGrip, 0.5, 0.2);

export const titanAt = (film: number): TitanPose => {
  const shake = strain(film);
  const lying: TitanPose = { tilt: [27, 0], pitch: [1, 3, -26], roll: [0, 0, 7], twist: -14, headYaw: 6, left: { hand: [cx - 13, -25, cz - 6], elbow: [-0.1, -0.7, -0.8], point: [0.75, 0.1, 0.65], palm: [-0.2, 0.95, 0.1], spread: 1, curl: 0.1 } };
  const clasped: TitanPose = { ...lying, tilt: [30 + 0.25 * shake, 0], pitch: [1, 3, -30], roll: [0, 0, 4], twist: -24, headYaw: 10, left: { ...lying.left!, hand: [cx - 11.5, -19.5, cz - 10], elbow: [0.1, -0.5, -0.9], point: [0.5, 0.1, 0.85], spread: 0.95, curl: 0.36 } };
  const crushed: TitanPose = { ...clasped, tilt: [33 + 0.35 * shake, 0], pitch: [1, 4, -33], roll: [0, 0, 8], twist: -30, headYaw: 13, left: { ...clasped.left!, hand: [cx - 9, -20, cz - 7.5], point: [0.35, 0.15, 0.95], curl: 0.3 } };
  const pose = titanChain(film, stand, lying, [
    { at: firstGrip, pose: clasped, windup: 0.3 },
    { at: secondGrip, pose: crushed, windup: 0.4, over: 0.1 },
  ]);
  const dig = digAt.map((at) => 0.42 * slamTo(film, at, 0.22, 0.1, 0)) as unknown as readonly [number, number, number];
  return { ...pose, left: { ...pose.left!, dig } };
};
/** 南瓜里剩多少光：一路暗下去，像快灭的火一样微微地抖 */
export const lightLeft = (film: number) => lerp(1, 0.16, smoothstep(beatAt(23, 3) + 0.1, beatAt(24) - 0.05, film)) * (1 + 0.07 * strain(film, 5));
