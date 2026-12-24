// 打斗里的酒狐：库里的九胡模型，照 酒狐姿势.ts 摆，两只手都能拿刀。腰上只有右手那把的鞘，挂左胯：左手那把是从裂缝里抽出来的，没有鞘。坐标同九胡：脚底中心、朝向 yaw（0 朝 +Y，正 = 往左转）。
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
import { InfinityBlade, infinityBlade } from '../物品/无尽拔刀剑.tsx';
import { CutAway, planeOf, type CutPlane } from '../特效/切齐.tsx';
import { foxAttach, foxBladeMatrix, foxBladeMount, foxBladePoints, foxBladeScale, foxHandBlade, foxHandBone, type BladeAim, type FoxHand } from '../物品/双刀/握刀.tsx';
import { faceBones, type FoxFace } from './酒狐表情.ts';
import { FoxFaceMesh } from './酒狐脸.tsx';
import type { Aim, FoxPose } from './酒狐姿势.ts';
import { earFold, foxStance, foxTrunk } from './酒狐骨骼.ts';
import { foxLegs } from './酒狐腿.ts';

/** 九胡的模型带贴图，跳舞那段直接按骨骼摆也用它 */
export const foxModelData = { ...(foxModel as unknown as object), texture: png(foxSkin) } as unknown as BedrockModel;
/** 姿势 → 模型骨骼。tail 是尾巴轻摆的相位 */
export const foxBones = (p: FoxPose, tail = 0): Record<string, BonePose> => {
  const { R, L } = foxLegs(p), legs = { ...standPose([0, 0, 0]), legR: R.thigh, legL: L.thigh, headPitch: p.head[0], headYaw: p.head[1] };
  const bones = jiuhuStandBones(legs, tail, Math.max(0, p.bend), 0, 0);
  return {
    ...bones,
    ...foxTrunk(p),
    RightArm: { rot: [p.armR[0], -p.armR[1], p.armR[2]] },
    RightForeArm: { rot: [-p.armR[3], 0, 0] },
    LeftArm: { rot: [p.armL[0], -p.armL[1], p.armL[2]] },
    LeftForeArm: { rot: [-p.armL[3], 0, 0] },
    RightLeg: { rot: [-R.thigh, 0, R.out] },
    RightLowerLeg: { rot: [R.knee, 0, 0] },
    RightFoot: { rot: [...R.foot] },
    LeftLeg: { rot: [-L.thigh, 0, -L.out] },
    LeftLowerLeg: { rot: [L.knee, 0, 0] },
    LeftFoot: { rot: [...L.foot] },
    Left_ear: { rot: earFold(p, 'L') },
    Right_ear: { rot: earFold(p, 'R') },
  };
};

export { foxStance };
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

/** 双刀的鞘挂在左胯：鞘口朝前上、鞘尾往后下；模型正面是 −Z */
const dualSheath = (drawn: boolean, glow: number) => (
  <group position={[-4.3, -2.7, -1.6]} rotation={[0, rad(-14), 0]}>
    <group rotation={[rad(28), 0, 0]} scale={foxBladeScale * 0.92}>
      <DualSheath which={foxHandBlade.R} blade={!drawn} glow={glow} charm={false} />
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

export type FightingFoxProps = {
  loc: V3; yaw: number; pose: FoxPose; hold?: FoxHold; weapon?: FoxWeapon;
  /** 无尽拔刀剑的符文环：亮多少、转到几弧度 */
  runes?: readonly [number, number];
  tail?: number; glow?: number;
  /** 腰上的鞘画不画 */
  sheaths?: boolean;
  /** 头侧的狐狸面具戴不戴 */
  mask?: boolean;
  /** 整个人齐着这个面切掉过去的那半截：钻裂缝用 */
  cut?: CutPlane;
  /** 只切左手那把刀：从裂缝里往外抽用 */
  cutL?: CutPlane;
  /** 表情；不给就是平常那张脸 */
  face?: FoxFace;
  /** 头发、尾巴这些跟着动的骨骼（酒狐飘动.ts 的 foxFlow），盖在姿势上面 */
  flow?: Record<string, BonePose>;
  /** 另外挂的东西 */
  attach?: Record<string, React.ReactNode>;
};
export const FightingFox: React.FC<FightingFoxProps> = ({ loc, yaw, pose, hold = 'R', weapon = 'dual', runes = [1, 0], tail = 0, glow = 1, sheaths = true, mask = false, cut, cutL, face, flow, attach }) => {
  // 模型里面具那根骨骼平时缩成 0，戴上就是不缩
  const bones = foxBones(pose, tail), worn = { ...bones, ...flow, ...(face ? faceBones(face) : {}), ...(mask ? { Mask: {} } : {}) }, stance = foxStance(loc, yaw, pose), mounts = mountsOf(hold, pose, bones);
  const [lit, turn] = runes;
  const waist = useMemo(
    () => (sheaths ? { UpperBody: weapon === 'infinity' ? infinitySheath(hold !== 'none', lit, turn) : dualSheath(hold !== 'none', glow) } : {}),
    [sheaths, hold, glow, weapon, lit, turn],
  );
  const inHand = weapon === 'dual' ? { ...foxAttach({ R: mounts.R }, { glow }), ...foxAttach({ L: mounts.L }, { glow, clip: cutL && planeOf(cutL) }) } : mounts.R ? { [foxHandBone.R]: <group matrix={mounts.R} matrixAutoUpdate={false}><InfinityBlade runes={lit} runeTurn={turn} /></group> } : {};
  return (
    <CutAway by={cut}>
      <group position={[stance.loc[0]!, stance.loc[1]!, stance.loc[2]!]} rotation={[0, 0, rad(yaw)]}>
        <group rotation={[rad(pose.pitch), 0, 0]}>
          <BedrockModelView model={foxModelData} scale={JIUHU.scale} pose={worn} attach={{ ...waist, ...inHand, ...(face ? { Head: <FoxFaceMesh face={face} /> } : {}), ...attach }} />
        </group>
      </group>
    </CutAway>
  );
};
