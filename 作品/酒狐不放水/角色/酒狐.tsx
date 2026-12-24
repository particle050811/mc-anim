// 打斗里的酒狐：库里的九胡模型，照 酒狐姿势.ts 摆，两只手都能拿刀，腰左挂鞘。坐标同九胡：脚底中心、朝向 yaw（0 朝 +Y，正 = 往左转）。
// 身子前后倒绕髋转（九胡.tsx 的 <Jiuhu> 绕脚底，跳起来、扑出去会甩出去一大截）。刀根、刀尖用 foxBlades 算，喂给刀光。
import React, { useMemo } from 'react';
import * as THREE from 'three';
import { rad } from '@engine/core/数学.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { type BedrockModel, BedrockModelView, type BonePose } from '@engine/model/基岩模型.tsx';
import { png } from '@engine/model/贴图.ts';
import { JIUHU } from '@库/角色/九胡.tsx';
import foxModel from 'asset:模型/角色/九胡';
import foxSkin from 'asset:贴图/角色/九胡';
import { DualSheath } from '../物品/双刀/双刀.tsx';
import type { DualBladeKey } from '../物品/双刀/刀位.ts';
import { InfinityBlade, infinityBlade } from '../物品/无尽拔刀剑.tsx';
import { CutAway, planeOf, type CutPlane } from '../特效/切齐.tsx';
import { foxAttach, foxBladeMatrix, foxBladeMount, foxBladePoints, foxBladeScale, foxHandBlade, foxHandBone, type BladeAim, type FoxHand } from '../物品/双刀/握刀.tsx';
import { faceBones, type FoxFace } from './酒狐表情.ts';
import { FoxFaceMesh } from './酒狐脸.tsx';
import type { Aim, FoxPose } from './酒狐姿势.ts';
import { foxFlow, skirtKey } from './酒狐飘动.ts';
import { foxDance, foxDanceFlow } from './酒狐舞.ts';
import { foxBones, foxStance, sleevePivot } from './酒狐骨骼.ts';
import { FoxSkirt } from './酒狐裙面.tsx';
import { skirtBones } from './酒狐裙子.ts';

/** 九胡的模型带贴图，跳舞那段直接按骨骼摆也用它 */
export const foxModelData = { ...(foxModel as unknown as object), texture: png(foxSkin) } as unknown as BedrockModel;
export { foxBones, foxStance };
/** 小臂那根骨骼上，袖子垂下来的是第几块（手臂外侧的花边、手不算） */
const cuff = new Set([2, 3, 5, 6, 8, 9, 10, 11, 12]);
/** 会飘的身子：裙子的硬片拿掉，换成一整圈布（酒狐裙面.tsx）；袖子垂下来的那片单独成一根骨骼，绕着小臂甩 */
export const flowingModel: BedrockModel = {
  ...foxModelData,
  bones: foxModelData.bones.flatMap((b) => {
    if (skirtBones.includes(b.name)) return [{ ...b, cubes: [] }];
    if (b.name !== 'RightForeArm' && b.name !== 'LeftForeArm') return [b];
    const [x, y, z] = sleevePivot, right = b.name === 'RightForeArm';
    return [{ ...b, cubes: b.cubes!.filter((_, i) => !cuff.has(i)) }, { name: right ? 'RightSleeve' : 'LeftSleeve', parent: b.name, pivot: [right ? x : -x, y, z], cubes: b.cubes!.filter((_, i) => cuff.has(i)) }];
  }),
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

/** 鞘在腰上怎么挂：鞘口在上身骨骼的哪儿（模型像素，正面是 −Z）、鞘尾往外撇几度、鞘口往上抬几度 */
export type SheathSeat = { at: V3; turn: number; tilt: number };
/** 双刀的一把鞘。side 1 右胯、−1 左胯；slip 刀顶出来几像素；seat 不给就是平常的挂法：鞘口朝前上、鞘尾往后下 */
const sheathAt = (which: DualBladeKey, side: 1 | -1, drawn: boolean, glow: number, slip = 0, seat: SheathSeat = { at: [side * 4.3, -1.6 - (side > 0 ? 0 : 1.1), -1.6], turn: 14, tilt: 28 }) => (
  <group key={which} position={seat.at} rotation={[0, rad(side * seat.turn), 0]}>
    <group rotation={[rad(seat.tilt), 0, 0]} scale={foxBladeScale * 0.92}>
      <DualSheath which={which} blade={!drawn && (slip || true)} glow={glow} charm={false} />
    </group>
  </group>
);
/** 腰上的双刀鞘：平时左右各一把；lone 是第二把刀还在裂缝里的时候，只有右手那把的，挂左胯（右手从左胯拔刀） */
const dualSheaths = (hold: FoxHold, lone: boolean, glow: number, slip: number, sling?: SheathSeat) => (lone
  ? sheathAt(foxHandBlade.R, -1, hold !== 'none', glow, slip, sling)
  : <>{sheathAt(foxHandBlade.R, 1, hold !== 'none', glow)}{sheathAt(foxHandBlade.L, -1, hold === 'both', glow)}</>);

/** 无尽拔刀剑的鞘挂在左腰哪儿：上身骨骼的坐标（模型像素）、绕竖轴转几度、鞘口往上抬几度 */
export const infinitySheathSeat = { at: [-4.6, -1.2, -2.6], turn: -10, tilt: 24 } as const;
/** 无尽拔刀剑带鞘挂在左腰（居合、收刀）：鞘口朝前上 */
const infinitySheath = (drawn: boolean, runes: number, turn: number) => (
  <group position={infinitySheathSeat.at} rotation={[0, rad(infinitySheathSeat.turn), 0]}>
    <group rotation={[rad(infinitySheathSeat.tilt), 0, 0]} scale={foxBladeScale}>
      <InfinityBlade sheath blade={!drawn} runes={drawn ? 0 : runes} runeTurn={turn} />
    </group>
  </group>
);

export type FightingFoxProps = {
  loc: V3; yaw: number; pose: FoxPose; hold?: FoxHold; weapon?: FoxWeapon;
  /** 无尽拔刀剑的符文环：亮多少、转到几弧度 */
  runes?: readonly [number, number];
  tail?: number; glow?: number;
  /** 腰上的鞘画不画；双刀的鞘只留右手那把 */
  sheaths?: boolean; loneSheath?: boolean;
  /** 只有一把鞘时，拇指把刀顶出来几像素；鞘换个挂法（写死一份传进来，别每帧现造） */
  slip?: number; sling?: SheathSeat;
  /** 头侧的狐狸面具戴不戴 */
  mask?: boolean;
  /** 整个人齐着这个面切掉过去的那半截：钻裂缝用 */
  cut?: CutPlane;
  /** 只切左手那把刀：从裂缝里往外抽用 */
  cutL?: CutPlane;
  /** 表情；不给就是平常那张脸 */
  face?: FoxFace;
  /** 头发、尾巴、袖子、裙子这些跟着动的（酒狐飘动.ts 的 foxFlow），盖在姿势上面；不给就是没风、站定了垂着的样子 */
  flow?: Record<string, BonePose>;
  /** 另外挂的东西 */
  attach?: Record<string, React.ReactNode>;
};
export const FightingFox: React.FC<FightingFoxProps> = ({ loc, yaw, pose, hold = 'R', weapon = 'dual', runes = [1, 0], tail = 0, glow = 1, sheaths = true, loneSheath = false, slip = 0, sling, mask = false, cut, cutL, face, flow, attach }) => {
  const loose = useMemo(() => flow ?? foxFlow(() => ({ loc, yaw, pose }), 0), [flow, loc, yaw, pose]);
  // 模型里面具那根骨骼平时缩成 0，戴上就是不缩
  const bones = foxBones(pose, tail), worn = { ...bones, ...loose, ...(face ? faceBones(face) : {}), ...(mask ? { Mask: {} } : {}) }, stance = foxStance(loc, yaw, pose), mounts = mountsOf(hold, pose, bones);
  const [lit, turn] = runes;
  const waist = useMemo(
    () => (sheaths ? { UpperBody: weapon === 'infinity' ? infinitySheath(hold !== 'none', lit, turn) : dualSheaths(hold, loneSheath, glow, slip, sling) } : {}),
    [sheaths, loneSheath, slip, sling, hold, glow, weapon, lit, turn],
  );
  const inHand = weapon === 'dual' ? { ...foxAttach({ R: mounts.R }, { glow }), ...foxAttach({ L: mounts.L }, { glow, clip: cutL && planeOf(cutL) }) } : mounts.R ? { [foxHandBone.R]: <group matrix={mounts.R} matrixAutoUpdate={false}><InfinityBlade runes={lit} runeTurn={turn} /></group> } : {};
  return (
    <CutAway by={cut}>
      <group position={[stance.loc[0]!, stance.loc[1]!, stance.loc[2]!]} rotation={[0, 0, rad(yaw)]}>
        <group rotation={[rad(pose.pitch), 0, 0]}>
          <BedrockModelView model={flowingModel} scale={JIUHU.scale} pose={worn} attach={{ UpBody: <FoxSkirt nodes={loose[skirtKey]!.pos!} />, ...waist, ...inHand, ...(face ? { Head: <FoxFaceMesh face={face} /> } : {}), ...attach }} />
        </group>
      </group>
    </CutAway>
  );
};

/** 跳结算那支舞的她（酒狐舞.ts）：站在原点、朝 0 度，位置和朝向外面自己套。sec 是舞的第几秒 */
export const DancingFox: React.FC<{ sec: number; face: FoxFace }> = ({ sec, face }) => {
  const flow = useMemo(() => foxDanceFlow(sec), [sec]);
  return <BedrockModelView model={flowingModel} scale={JIUHU.scale} pose={{ ...foxDance(sec), ...flow, ...faceBones(face) }} attach={{ UpBody: <FoxSkirt nodes={flow[skirtKey]!.pos!} />, Head: <FoxFaceMesh face={face} /> }} />;
};
