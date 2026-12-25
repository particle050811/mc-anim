// 两条枝条都是直杆，支雪时不伸长、不缩短。先定两只手在雪上的支点，再算肩膀能走的弧线。
// 第三拍先伸右手，左手晚一点才撑上。第四拍抬脸，切镜时仍靠右手支撑，左手去够双果。
import type { V3 } from '@engine/core/坐标.ts';
import { deg, easeOutCubic, lerp, lerpV, linearstep, rad, smoothstep } from '@engine/core/数学.ts';
import { addV, crossV, dotV, lengthV, scaleV, spinV, subV, unitV } from '../../角色/手臂反解.ts';
import type { GolemPose, StickArm } from '../../角色/姿势.ts';
import { beatAt, hitPulse } from '../../演出/节拍.ts';

export const ground = 0.25;
export const yaw = -7;
const up: V3 = [0, 0, 1], back: V3 = [0, 1, 0], right: V3 = [1, 0, 0];
// 对应角色/雪傀儡的肩关节和枝条最远端，长度以米计。
const halfShoulder = 4.4 / 16, armLength = 10.5 / 16;
const waist = 11.4 / 16, shoulderHeight = 7.8 / 16;
// 两手连线斜向双果，枝尖压进粉雪约两厘米，避免撑起时露出空隙。
const center: V3 = [0.158, -0.445, ground - 0.023];
const span = spinV([0.685, 0, 0], up, rad(14));
export const anchor = (side: number) => addV(center, scaleV(span, side));
export const pressBeat = (side: number) => side < 0 ? 3.06 : 3.26;

/** 两个支点各向内平移半个肩宽，肩心到两点都恰好一根枝条长，在交圆上从后往前撑。 */
const support = (pitch: number, roll: number, facing: number, arc: number) => {
  const rotate = (v: V3) => spinV(spinV(spinV(v, back, rad(roll)), right, rad(pitch)), up, rad(facing));
  const x = rotate(right), y = rotate(back), z = rotate(up);
  const axis = subV(span, scaleV(x, halfShoulder));
  const normal = unitV(axis), rear = unitV(crossV(up, normal));
  const radius = Math.sqrt(armLength ** 2 - lengthV(axis) ** 2);
  const offset = scaleV(spinV(rear, normal, rad(arc)), radius);
  const at = subV(subV(addV(center, offset), scaleV(z, shoulderHeight)), scaleV(up, waist));
  const arm = (side: number): StickArm => {
    const dir = subV(scaleV(axis, side), offset);
    return { raise: deg(Math.asin(dotV(dir, z) / armLength)), swing: deg(Math.atan2(-dotV(dir, y), side * dotV(dir, x))) };
  };
  return { at, arm };
};

const ease = (film: number, begin: number, end: number) => smoothstep(beatAt(13, begin), beatAt(13, end), film);

export const riseAt = (film: number) => ({
  brace: ease(film, 2.79, 3.08),
  push: ease(film, 3.18, 4.18),
  pull: ease(film, 4.02, 5.14),
});

export const emerge = (film: number, since: number) => {
  // 入雪后沉住 27 帧。支撑时先朝一边歪，把另一只手从雪里抽出来，随后换肩发力。
  const { brace, push, pull } = riseAt(film);
  const sink = smoothstep(0, 0.085, since) * (1 - brace);
  // 只爬出上身就接摘果，给受力和转头留足时间，切镜时左手还在伸（用户 2026-12-25）。
  const reach = ease(film, 2.93, 3.65), transfer = ease(film, 3.16, 3.94);
  const glance = ease(film, 4.05, 4.78);
  const strain = hitPulse(film, beatAt(13, 3.28), 0.22, 0.19);
  const heave = hitPulse(film, beatAt(13, 4), 0.28, 0.28);
  const pitch = 5 * brace + 11 * strain + 10 * push - 6 * pull;
  const roll = 12 * brace - 22 * transfer + 15 * pull;
  const facing = yaw + 8 * brace + 15 * reach + 11 * push + 15 * pull;
  const arc = 17 - 8 * strain + 46 * push + 13 * pull;
  const planted = support(pitch, roll, facing, arc);
  // 20.5 像素是直立时南瓜底面离脚底的距离，交接时保持同一张脸。
  const buried: V3 = [0, 0, ground - 20.5 / 16 - 0.105 * easeOutCubic(since / 0.085)];
  const at = lerpV(buried, planted.at, brace);
  const arm = (side: number): StickArm => {
    const first = side < 0;
    const plant = planted.arm(side);
    // 枝条从雪里划出一段弧线，触地前收速。两手的落点和溅雪共用时刻。
    const path = linearstep(beatAt(13, first ? 2.69 : 2.815), beatAt(13, pressBeat(side)), film);
    const press = smoothstep(0, 1, path);
    const sweep = lerp(first ? 3 : -6, plant.raise, press) + (first ? 25 : 36) * Math.sin(Math.PI * path) ** 2;
    const aim = first ? ease(film, 2.69, 3.04) : ease(film, 2.97, 3.24);
    const swing = lerp(first ? 32 : 25, plant.swing, aim);
    if (first) return { raise: sweep, swing };
    return { raise: lerp(sweep, -6, pull), swing: lerp(swing, 48, pull) };
  };
  const pose: GolemPose = {
    roll: [0, roll, 13 * sink - 5 * strain + 6 * heave - 3 * pull],
    pitch: [0, pitch, 10 * sink - 9 * brace + 7 * strain - 20 * heave + 17 * glance],
    headYaw: -10 * strain - 10 * heave + 29 * glance,
    left: arm(1), right: arm(-1),
  };
  return { at, pose, yaw: facing, armGrowth: lerp(0.02, 1, ease(film, 2.64, 2.94)) };
};
