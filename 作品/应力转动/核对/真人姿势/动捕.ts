// 核对-真人姿势 读的真人动捕：数据根 game/缓存/人体动作/ 下原样的 BVH（public 链接 humanMotion/，见 pipeline/资产/public链接.ts），
// 按「数据集/片名」和原文件帧号取一帧，换成方块人的骨架姿势（库/角色/动捕换算.ts）、真人骨架的关节点（画对照用）。
// 只给 画面.tsx 和单测用：段.ts、视图.ts 不引它。页面里同步取原文件（fetchTextSync），单测、Node 脚本用 setMocapReader 换成读盘。
import { parseBvh, type Bvh } from '@engine/anim/BVH.ts';
import { canFetchSync, fetchTextSync } from '@engine/core/数据源.ts';
import { detectProfile, estimateFloor, humanFromBvh, retargetHuman, trunkLeanOf, type BvhProfile, type HumanJoints, type RetargetResult } from '@库/角色/动捕换算.ts';
import { MOCAP_SETS, mocapSetOf, type MocapRef } from './类型.ts';

/** 按 public 目录的相对路径取文本，取不到给 null */
type Reader = (rel: string) => string | null;
let read: Reader = (rel) => (canFetchSync ? fetchTextSync(rel) : null);
type Clip = { bvh: Bvh; profile: BvhProfile; floor: number; trunkLean: number; fps: number };
const clips = new Map<string, Clip>();
/** 单测、Node 脚本换成读盘（页面里不用调） */
export const setMocapReader = (r: Reader) => {
  read = r;
  clips.clear();
};
/** 片子在 public 目录里的路径 */
export const mocapPath = (ref: MocapRef) => `humanMotion/${MOCAP_SETS[mocapSetOf(ref)].dir}/${ref.clip.slice(ref.clip.indexOf('/') + 1)}.bvh`;

const clipOf = (ref: MocapRef): Clip => {
  let c = clips.get(ref.clip);
  if (!c) {
    const rel = mocapPath(ref);
    const text = read(rel);
    if (text === null) throw new Error(`核对-真人姿势：取不到 ${rel}（数据根 game/缓存/人体动作/，清单见那里的 00-清单.md）`);
    const bvh = parseBvh(text);
    const profile = detectProfile(bvh);
    c = { bvh, profile, floor: estimateFloor(bvh, profile), trunkLean: trunkLeanOf(bvh, profile), fps: Math.round(1 / bvh.frameTime) };
    clips.set(ref.clip, c);
  }
  if (ref.frame < 0 || ref.frame >= c.bvh.frameCount) throw new Error(`核对-真人姿势：${ref.clip} 只有 ${c.bvh.frameCount} 帧，没有第 ${ref.frame} 帧`);
  return c;
};

/** 真人这一帧的关节点（场景坐标，BVH 单位）、地面高、站直时躯干线后仰多少（trunkLeanOf）、帧率 */
export const mocapHuman = (ref: MocapRef): { human: HumanJoints; floor: number; trunkLean: number; fps: number } => {
  const c = clipOf(ref);
  return { human: humanFromBvh(c.bvh, ref.frame, c.profile), floor: c.floor, trunkLean: c.trunkLean, fps: c.fps };
};

/** 真人这一帧换成方块人：身高 height 格，转到 yaw（不给照数据），脚底放在 at */
export const mocapPose = (ref: MocapRef, o: { height?: number; yaw?: number; at?: readonly [number, number] } = {}): RetargetResult => {
  const { human, floor, trunkLean } = mocapHuman(ref);
  return retargetHuman(human, { floor, trunkLean, ...o });
};

/**
 * 双手握刀时刀的方向（bladeInHand 的 angle、side）：刀顺着左手 → 右手那条线往右手外伸（右手在护手、左手在柄尾）。
 * 两手腕离得比前臂长还远就不算双手握，给 undefined（单手拿刀的朝向从关节点看不出来）。
 */
export const mocapGripBlade = (ref: MocapRef): { angle: number; side: number } | undefined => {
  const { human: h } = mocapHuman(ref);
  const grip = [h.wristR[0] - h.wristL[0], h.wristR[1] - h.wristL[1], h.wristR[2] - h.wristL[2]] as const;
  const forearm = Math.hypot(h.wristR[0] - h.elbowR[0], h.wristR[1] - h.elbowR[1], h.wristR[2] - h.elbowR[2]);
  const n = Math.hypot(...grip);
  if (n > forearm || n < 1e-9) return undefined;
  const r = mocapPose(ref);
  // 数据里的方向 → 方块人身体坐标（前倾后、拧胸前）：Rx(−pitch)·Ry(bank)·Rz(−dataYaw)，和 Banked、骨架的 Rz(yaw)·Ry(−bank)·Rx(pitch) 反着来
  const rz = (-r.info.dataYaw * Math.PI) / 180;
  const ry = (r.bank * Math.PI) / 180;
  const rx = (-r.pose.pitch * Math.PI) / 180;
  const [x0, y0, z0] = [grip[0] / n, grip[1] / n, grip[2] / n];
  const [x1, y1] = [x0 * Math.cos(rz) - y0 * Math.sin(rz), x0 * Math.sin(rz) + y0 * Math.cos(rz)];
  const [x2, z2] = [x1 * Math.cos(ry) + z0 * Math.sin(ry), -x1 * Math.sin(ry) + z0 * Math.cos(ry)];
  const [y3, z3] = [y1 * Math.cos(rx) - z2 * Math.sin(rx), y1 * Math.sin(rx) + z2 * Math.cos(rx)];
  const side = (Math.asin(Math.max(-1, Math.min(1, x2))) * 180) / Math.PI;
  const angle = (((Math.atan2(-y3, z3) * 180) / Math.PI) + 360) % 360;
  return { angle: Math.round(angle), side: Math.round(side) };
};
