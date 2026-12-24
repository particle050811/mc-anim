// 双刀拿在酒狐（库/角色/九胡.tsx）手上：挂点是模型的 RightHandLocator / LeftHandLocator（正好在手那个 3 像素方块的正中，原点 = 手心，单位模型像素，Y 朝上、正面 −Z）。
// <Jiuhu> 只开了右手（rightHand），两把一起拿时自己画 BedrockModelView，attach 给 foxAttach(…)，写法照 核对/双刀/画面.tsx 的 Fox。
// 刀在场景里的刀根、刀尖用 foxBladePoints 算，直接喂给刀光拖尾（库/特效/夜幕刀光 的 BladeTrail 要 { root, tip }）。
import React from 'react';
import * as THREE from 'three';
import type { BedrockBone, BonePose } from '@engine/model/基岩模型.tsx';
import { skeletonMatrix } from '@engine/model/基岩正解.ts';
import { rad } from '@engine/core/数学.ts';
import { JIUHU } from '@库/角色/九胡.tsx';
import foxModel from 'asset:模型/角色/九胡';
import { bladeAnchors, type DualBladeKey } from './刀位.ts';
import { DualBlade } from './双刀.tsx';

type Vec3 = readonly [number, number, number];
export type FoxHand = 'R' | 'L';
export const foxHandBone: Record<FoxHand, string> = { R: 'RightHandLocator', L: 'LeftHandLocator' };
/** 用户定的：右手泪之华，左手閻魔刀 */
export const foxHandBlade: Record<FoxHand, DualBladeKey> = { R: 'hundredCurses', L: 'vergil' };

/** 刀的 1 像素画成几个模型像素：刀长（镡到刀尖）约是她身高（不算耳朵）的 0.63 倍 */
export const foxBladeScale = 1.25;

/** 刀往哪指：tip 刀尖的方向，edge 刃口的方向，都是她身体的坐标（右手 +X、正面 +Y、上 +Z），她前后倾、侧翻、自转时跟着一起转。edge 会自动扳到和刀垂直 */
export type BladeAim = { tip: Vec3; edge: Vec3 };

const grip = new THREE.Matrix4().makeRotationY(Math.PI);
/**
 * 出鞘坐标 → 手的挂点。不给 aim 是自然握法：刀从拳头里往前穿出去、和前臂垂直，刃口朝下（手臂前平举时刀尖朝上、刃朝前）；
 * tilt 把刀尖往前臂那头（负）或手背那头（正）扳几度。给了 aim 就按这一刻的骨骼姿势反算手腕该转多少，刀正好指到要的方向
 */
export const foxBladeMount = (hand: FoxHand, o: { aim?: BladeAim; bones?: Readonly<Record<string, BonePose>>; tilt?: number } = {}): THREE.Matrix4 => {
  const m = new THREE.Matrix4();
  if (o.aim) {
    const z = new THREE.Vector3(...o.aim.tip).normalize();
    const y = new THREE.Vector3(...o.aim.edge).negate();
    y.addScaledVector(z, -y.dot(z)).normalize();
    const body = new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(y, z), y, z);
    // 整个身子的侧翻、自转挂在 AllBody 上：反算手腕时不算它，刀才跟着身子翻
    m.extractRotation(skeletonMatrix(foxModel as unknown as { bones: BedrockBone[] }, foxHandBone[hand], { ...o.bones, AllBody: {} }, JIUHU.scale)).invert().multiply(body);
  } else m.makeRotationX(rad(o.tilt ?? 0)).multiply(grip);
  return m.scale(new THREE.Vector3(foxBladeScale, foxBladeScale, foxBladeScale));
};

/** 给 BedrockModelView 的 attach：两只手各拿一把，mounts 是 foxBladeMount 算的。只给一只手就只拿一把 */
export const foxAttach = (mounts: Partial<Record<FoxHand, THREE.Matrix4>>, props: Omit<React.ComponentProps<typeof DualBlade>, 'which'> = {}): Record<string, React.ReactNode> =>
  Object.fromEntries(
    (['R', 'L'] as const).flatMap((hand) => {
      const mount = mounts[hand];
      if (!mount) return [];
      return [
        [
          foxHandBone[hand],
          <group key={hand} matrix={mount} matrixAutoUpdate={false}>
            <DualBlade which={foxHandBlade[hand]} {...props} />
          </group>,
        ],
      ];
    }),
  );

/** 她站在哪、朝哪（同 <Jiuhu> 的 pose：loc、yaw、pitch、squash） */
export type FoxStance = { loc: readonly number[]; yaw?: number; pitch?: number; squash?: number };

/** 她身上某根骨骼的坐标系（原点 = 关节，单位像素）→ 场景坐标 */
export const foxBoneMatrix = (stance: FoxStance, bones: Readonly<Record<string, BonePose>>, bone: string): THREE.Matrix4 =>
  new THREE.Matrix4()
    .makeTranslation(stance.loc[0]!, stance.loc[1]!, stance.loc[2]!)
    .multiply(new THREE.Matrix4().makeRotationZ(rad(stance.yaw ?? 0)))
    .multiply(new THREE.Matrix4().makeRotationX(rad(stance.pitch ?? 0)))
    .multiply(new THREE.Matrix4().makeScale(1, 1, stance.squash ?? 1))
    .multiply(skeletonMatrix(foxModel as unknown as { bones: BedrockBone[] }, bone, bones, JIUHU.scale));
/** 出鞘坐标 → 场景坐标 */
export const foxBladeMatrix = (stance: FoxStance, bones: Readonly<Record<string, BonePose>>, hand: FoxHand, mount: THREE.Matrix4): THREE.Matrix4 => foxBoneMatrix(stance, bones, foxHandBone[hand]).multiply(mount);

/** 这一刻刀上几个锚点在场景里的位置。root、tip 就是刀光拖尾要的刀根、刀尖；bladeRoot 是刀身出鎺的地方，grip 是手心 */
export const foxBladePoints = (stance: FoxStance, bones: Readonly<Record<string, BonePose>>, hand: FoxHand, mount: THREE.Matrix4, which: DualBladeKey = foxHandBlade[hand]) => {
  const m = foxBladeMatrix(stance, bones, hand, mount);
  const a = bladeAnchors(which);
  const put = (p: Vec3) => new THREE.Vector3(...p).applyMatrix4(m).toArray() as [number, number, number];
  return { root: put(a.trailRoot), tip: put(a.tip), bladeRoot: put(a.root), grip: put(a.grip) };
};
