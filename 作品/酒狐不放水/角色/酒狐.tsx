// 打斗里的酒狐：库里的九胡模型，照 酒狐姿势.ts 摆，两只手都能拿刀，腰左挂鞘。坐标同九胡：脚底中心、朝向 yaw（0 朝 +Y，正 = 往左转）。
// 身子前后倒绕髋转（九胡.tsx 的 <Jiuhu> 绕脚底，跳起来、扑出去会甩出去一大截）。刀根、刀尖用 foxBlades 算，喂给刀光。
import React, { useMemo } from 'react';
import * as THREE from 'three';
import { rad } from '@engine/core/数学.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { type BedrockModel, BedrockModelView, type BonePose } from '@engine/model/基岩模型.tsx';
import { png } from '@engine/model/贴图.ts';
import { JIUHU, jiuhuStandBones } from '@库/角色/九胡.tsx';
import { standPose } from '@库/角色/骨架姿势.ts';
import foxModel from 'asset:模型/角色/九胡';
import foxSkin from 'asset:贴图/角色/九胡';
import { DualSheath } from '../物品/双刀/双刀.tsx';
import type { DualBladeKey } from '../物品/双刀/刀位.ts';
import { InfinityBlade, infinityBlade } from '../物品/无尽拔刀剑.tsx';
import { foxAttach, foxBladeMatrix, foxBladeMount, foxBladePoints, foxBladeScale, foxHandBlade, foxHandBone, type BladeAim, type FoxHand, type FoxStance } from '../物品/双刀/握刀.tsx';
import { faceBones, type FoxFace } from './酒狐表情.ts';
import type { Aim, FoxPose, Leg } from './酒狐姿势.ts';

/** 九胡的模型带贴图，跳舞那段直接按骨骼摆也用它 */
export const foxModelData = { ...(foxModel as unknown as object), texture: png(foxSkin) } as unknown as BedrockModel;
/** 髋离脚底多高（格）：两腿骨骼的 pivot */
const hipHeight = 18.9 * JIUHU.scale;
/** 大腿、小腿各占一半：腿这么弯着，髋离脚底多高 */
const reach = (leg: Leg, pitch: number) => (hipHeight / 2) * (Math.cos(rad(leg[0] + pitch)) + Math.cos(rad(leg[0] + pitch - leg[1])));

/** 姿势 → 模型骨骼。tail 是尾巴轻摆的相位 */
export const foxBones = (p: FoxPose, tail = 0): Record<string, BonePose> => {
  const legs = { ...standPose([0, 0, 0]), legR: p.legR[0], legL: p.legL[0], headPitch: p.head[0], headYaw: p.head[1] };
  const bones = jiuhuStandBones(legs, tail, Math.max(0, p.bend), 0, 0);
  const ear = p.ears * 46;
  return {
    ...bones,
    Head: { rot: [-p.head[0], -p.head[1], p.head[2]] },
    AllBody: { rot: [0, p.drill, p.roll] },
    UpBody: { rot: [p.bend, -p.twist, p.lean] },
    RightArm: { rot: [p.armR[0], -p.armR[1], p.armR[2]] },
    RightForeArm: { rot: [-p.armR[3], 0, 0] },
    LeftArm: { rot: [p.armL[0], -p.armL[1], p.armL[2]] },
    LeftForeArm: { rot: [-p.armL[3], 0, 0] },
    RightLeg: { rot: [-p.legR[0], 0, p.legR[2]] },
    RightLowerLeg: { rot: [p.legR[1], 0, 0] },
    LeftLeg: { rot: [-p.legL[0], 0, -p.legL[2]] },
    LeftLowerLeg: { rot: [p.legL[1], 0, 0] },
    Left_ear: { rot: [-ear * 0.7, 0, ear] },
    Right_ear: { rot: [-ear * 0.7, 0, -ear] },
  };
};

/** 她在哪、朝哪、什么姿势 → 握刀.tsx 要的站位（把绕髋的倾斜折成绕脚底的） */
export const foxStance = (loc: V3, yaw: number, p: FoxPose): FoxStance => {
  const a = rad(p.pitch), y = rad(yaw), forward = Math.sin(a) * hipHeight;
  return { loc: [loc[0] - Math.sin(y) * forward, loc[1] + Math.cos(y) * forward, loc[2] + p.lift + p.ground * (Math.max(reach(p.legR, p.pitch), reach(p.legL, p.pitch)) - hipHeight) + hipHeight * (1 - Math.cos(a))], yaw, pitch: p.pitch };
};
const bladeAim = (a: Aim): BladeAim => ({ tip: [a[0], a[1], a[2]], edge: [a[3], a[4], a[5]] });

/** 哪只手拿着刀 */
export type FoxHold = 'none' | 'R' | 'both';
const handsOf = (hold: FoxHold): readonly FoxHand[] => (hold === 'both' ? ['R', 'L'] : hold === 'R' ? ['R'] : []);
const mountsOf = (hold: FoxHold, p: FoxPose, bones: Record<string, BonePose>) =>
  Object.fromEntries(handsOf(hold).map((h) => [h, foxBladeMount(h, { aim: bladeAim(h === 'R' ? p.aimR : p.aimL), bones })])) as Partial<Record<FoxHand, THREE.Matrix4>>;
/** 用的是双刀还是无尽拔刀剑 */
export type FoxWeapon = 'dual' | 'infinity';
/** 这一刻刀根、刀尖在场景里的位置 */
export const foxBladeAt = (loc: V3, yaw: number, p: FoxPose, hand: FoxHand, weapon: FoxWeapon = 'dual'): { root: V3; tip: V3 } => {
  const bones = foxBones(p), mount = foxBladeMount(hand, { aim: bladeAim(hand === 'R' ? p.aimR : p.aimL), bones }), stance = foxStance(loc, yaw, p);
  if (weapon === 'infinity') {
    const m = foxBladeMatrix(stance, bones, hand, mount), put = (z: number) => new THREE.Vector3(0, 0, z).applyMatrix4(m).toArray() as V3;
    return { root: put(infinityBlade.root + 4), tip: put(infinityBlade.tip) };
  }
  const { root, tip } = foxBladePoints(stance, bones, hand, mount);
  return { root, tip };
};

const sheathAt = (which: DualBladeKey, side: 1 | -1, drawn: boolean, glow: number) => (
  // 挂在上身骨骼上：腰侧，鞘口朝前上、鞘尾往后下；模型正面是 −Z
  <group key={which} position={[side * 4.3, -1.6 - (side > 0 ? 0 : 1.1), -1.6]} rotation={[0, rad(side * 14), 0]}>
    <group rotation={[rad(28), 0, 0]} scale={foxBladeScale * 0.92}>
      <DualSheath which={which} blade={!drawn} glow={glow} charm={false} />
    </group>
  </group>
);

/** 无尽拔刀剑带鞘挂在左腰（居合、收刀）：鞘口朝前上 */
const infinitySheath = (drawn: boolean, runes: number, turn: number) => (
  <group position={[-4.6, -1.2, -2.6]} rotation={[0, rad(-10), 0]}>
    <group rotation={[rad(24), 0, 0]} scale={foxBladeScale}>
      <InfinityBlade sheath blade={!drawn} runes={drawn ? 0 : runes} runeTurn={turn} />
    </group>
  </group>
);

export type FightingFoxProps = { loc: V3; yaw: number; pose: FoxPose; hold?: FoxHold; weapon?: FoxWeapon; /** 无尽拔刀剑的符文环：亮多少、转到几弧度 */ runes?: readonly [number, number]; tail?: number; glow?: number; /** 腰上的鞘画不画 */ sheaths?: boolean; /** 表情；不给就是平常那张脸 */ face?: FoxFace; /** 头发、尾巴这些跟着动的骨骼（酒狐飘动.ts 的 foxFlow），盖在姿势上面 */ flow?: Record<string, BonePose>; /** 另外挂的东西 */ attach?: Record<string, React.ReactNode> };
export const FightingFox: React.FC<FightingFoxProps> = ({ loc, yaw, pose, hold = 'R', weapon = 'dual', runes = [1, 0], tail = 0, glow = 1, sheaths = true, face, flow, attach }) => {
  const bones = foxBones(pose, tail), worn = { ...bones, ...flow, ...(face ? faceBones(face) : {}) }, stance = foxStance(loc, yaw, pose), mounts = mountsOf(hold, pose, bones);
  const [lit, turn] = runes;
  const waist = useMemo(
    () => (weapon === 'infinity' ? (sheaths ? { UpperBody: infinitySheath(hold !== 'none', lit, turn) } : {}) : sheaths ? { UpperBody: <>{sheathAt(foxHandBlade.R, 1, hold !== 'none', glow)}{sheathAt(foxHandBlade.L, -1, hold === 'both', glow)}</> } : {}),
    [sheaths, hold, glow, weapon, lit, turn],
  );
  const inHand = weapon === 'dual' ? foxAttach(mounts, { glow }) : mounts.R ? { [foxHandBone.R]: <group matrix={mounts.R} matrixAutoUpdate={false}><InfinityBlade runes={lit} runeTurn={turn} /></group> } : {};
  return (
    <group position={[stance.loc[0]!, stance.loc[1]!, stance.loc[2]!]} rotation={[0, 0, rad(yaw)]}>
      <group rotation={[rad(pose.pitch), 0, 0]}>
        <BedrockModelView model={foxModelData} scale={JIUHU.scale} pose={worn} attach={{ ...waist, ...inHand, ...attach }} />
      </group>
    </group>
  );
};
