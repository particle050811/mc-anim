// 追兵：黄叛（Speed•Bow，弓箭手）、刘心忠（Villager•Magic，法师打扮、用唤魔法术），第六章 6-3、6-4 追李樱的两人。
// 骨架和李樱同一套（骨架.tsx，32 像素高）；外观是 Minecraft 皮肤式贴图方盒（lib/贴图方盒.tsx 的 `TexBox`，1 像素 = 模型 1 像素），里层 + 凸出 0.25～0.5 像素的外层。
// 贴图由 npm run 取材 -- 追兵皮肤（工具/游戏取材/追兵皮肤.py）生成，依据写在脚本开头：
// - 黄叛：玩家体型（宽手臂，1.875 格），贴图 追兵.贴图/黄叛.png 是 64×64 皮肤，按 设定/角色/黄叛/黄叛三视图.png 取色；背箭袋（黄叛箭袋.png，插三支 模型/物品/箭.tsx），左手握 模型/物品/弓.tsx。
// - 刘心忠：村民体型（头 8×10×8、长鼻子，身高约 1.95 格）。头和鼻子照抄原版村民贴图，兜帽长袍等按 设定/角色/刘心忠/刘心忠三视图.png 取色；法杖用铁魔法的匠师之杖（模型/物品/匠师之杖.tsx，用户 10-12 定）。
// 坐标和李樱一样：原点在脚底，面朝 +Y，右手在 +X。插槽里 1 = 1 像素。
import React, { useContext, useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { rad } from '@engine/core/数学.ts';
import { Ghost, type V3 } from '@engine/model/parts.tsx';
import { TexBox } from '@engine/model/贴图方盒.tsx';
import { png, type Png } from '@engine/model/贴图.ts';
import { Arrow } from '@库/物品/箭.tsx';
import { HeldBow, type BowTexture } from '@库/物品/弓.tsx';
import { ArtificerCane, ARTIFICER_CANE_GRIP_Y } from '@库/物品/匠师之杖.tsx';
import { bladeInHand, Figure, type FigurePose, handMatrix } from '@库/角色/骨架.tsx';
import huangPanPng from 'asset:贴图/角色/追兵/黄叛';
import quiverPng from 'asset:贴图/角色/追兵/黄叛箭袋';
import liuXinzhongPng from 'asset:贴图/角色/追兵/刘心忠';
import { liuHeight, liuHoldStaff, liuStaffLean } from './追兵姿势.ts';
import { elbowBend, figureJoints, kneeBend, SkinBendLimb, type SkinBox } from '@库/角色/皮肤弯肢.tsx';

export { drawBowPose, liuStaffLean, liuHoldStaff, liuHeight, walkPose, ridePose } from './追兵姿势.ts';

const HP_TEX = png(huangPanPng);
const QUIVER_TEX = png(quiverPng);
const LX_TEX = png(liuXinzhongPng);

// 皮肤方盒：`TexBox` 的正面朝 -Y、右手在 -X，骨架插槽里正面朝 +Y、右手在 +X，绕 Z 转 180° 对上。
// px = [宽, 高, 深]（像素），uv = 展开图左上角，grow = 外层每边凸出多少像素（原版帽子层 0.5、其余外层 0.25）
// 受伤变红（7-3-3 刘心忠被音波打中用）：外面包一层 `HurtContext` = true，里面的皮肤方盒照原版变红（`TexBox` 的 hurt）
export const HurtContext = React.createContext(false);
const Skin: React.FC<{ tex: Png; px: [number, number, number]; uv: [number, number]; p: V3; grow?: number; emissive?: number }> = ({ tex, px, uv, p: pos, grow = 0, emissive }) => {
  const hurt = React.useContext(HurtContext);
  return (
    <group position={pos} rotation={[0, 0, Math.PI]}>
      <TexBox tex={tex} px={px} uv={uv} s={[px[0] + 2 * grow, px[2] + 2 * grow, px[1] + 2 * grow]} alphaTest={grow > 0 ? 0.5 : 0} emissive={emissive} hurt={hurt} />
    </group>
  );
};

// ---------- 黄叛 ----------
// 原版 64×64 皮肤的展开图位置（里层、外层）
const HP_UV = {
  head: [0, 0], hat: [32, 0], body: [16, 16], jacket: [16, 32],
  armR: [40, 16], sleeveR: [40, 32], armL: [32, 48], sleeveL: [48, 48],
  legR: [0, 16], pantsR: [0, 32], legL: [16, 48], pantsL: [0, 48],
} as const satisfies Record<string, [number, number]>;
const hp = (k: keyof typeof HP_UV, px: [number, number, number], p: V3, grow = 0) => <Skin tex={HP_TEX} px={px} uv={HP_UV[k]} p={p} grow={grow} />;

// 箭袋：斜挎在背上（3×12×2 像素），袋口插三支原版箭（缩到 0.6 倍才放得进袋口）
const ARROW_DOWN: V3 = [0, 0, -1];
const Quiver: React.FC = () => (
  <group position={[1.5, -2.6, 18]} rotation={[0, 0.5, 0]}>
    <Skin tex={QUIVER_TEX} px={[3, 12, 2]} uv={[0, 0]} p={[0, 0, 0]} />
    <group scale={16 * 0.6}>
      {([[-0.03, 0.02, 0.06], [0.03, -0.02, 0.09], [0.0, 0.0, 0.12]] as V3[]).map((q, i) => (
        <Arrow key={i} p={[q[0], q[1], 6 / (16 * 0.6) - 0.675 + q[2]]} dir={ARROW_DOWN} />
      ))}
    </group>
  </group>
);

// ---------- 脖子：头仰俯时头底和身子顶之间张开楔形缝，低机位、侧面透得到背景（用户 12-05 看李樱报的同一种缝，追兵骨架一样） ----------
// 做法同 库/角色/李樱.tsx 的 Neck（两份是同一个算法，下回动 李樱.tsx 时合到一处）：底面四角跟着身子（躯干插槽，插进身子顶 0.25），顶面四角跟着头（插进头底 1.5），
// 头一仰一转脖子跟着斜拉。只在 headPitch 不为 0 时画（不仰俯时头底贴着身子顶，没有缝）；残影不画（半透明不写深度，藏在头和身子里的脖子会透出来）。
type NeckSpec = { halfWidth: number; front: number; back: number; color: string };
const NECK_INTO_TORSO = 0.25;
const NECK_INTO_HEAD = 1.5;
const neckGeometry = (spec: NeckSpec, headPitch: number, headYaw: number) => {
  // 头的转法同 骨架.tsx 头那组：颈点 (0, 0, 24)，rotation [headPitch, 0, headYaw, 'ZXY']
  const head = new THREE.Matrix4().makeTranslation(0, 0, 24).multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rad(headPitch), 0, rad(headYaw), 'ZXY')));
  const ring = [
    [-spec.halfWidth, -spec.back],
    [spec.halfWidth, -spec.back],
    [spec.halfWidth, spec.front],
    [-spec.halfWidth, spec.front],
  ] as const;
  const bottom = ring.map(([x, y]) => new THREE.Vector3(x, y, 24 - NECK_INTO_TORSO));
  const top = ring.map(([x, y]) => new THREE.Vector3(x, y, NECK_INTO_HEAD).applyMatrix4(head));
  const positions: number[] = [];
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    for (const v of [bottom[i]!, bottom[j]!, top[j]!, bottom[i]!, top[j]!, top[i]!]) positions.push(v.x, v.y, v.z);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(positions), 3));
  geo.computeVertexNormals();
  return geo;
};
const SkinNeck: React.FC<{ spec: NeckSpec; pose: FigurePose }> = ({ spec, pose }) => {
  const ghost = useContext(Ghost);
  const geo = useMemo(() => neckGeometry(spec, pose.headPitch, pose.headYaw), [spec, pose.headPitch, pose.headYaw]);
  useEffect(() => () => geo.dispose(), [geo]);
  if (ghost || !pose.headPitch) return null;
  return (
    <mesh geometry={geo} castShadow receiveShadow>
      <meshStandardMaterial color={spec.color} roughness={0.9} />
    </mesh>
  );
};
// 黄叛：身子 8×4、头 8×8，截面同李樱（宽 5、前后 3.3）；颜色取贴图头正面最下一行（深色头盔下沿）
const HP_NECK: NeckSpec = { halfWidth: 2.5, front: 1.6, back: 1.7, color: '#272422' };
// 刘心忠：长袍身子 8×6、村民头 8 宽 8 深，脖子前后放到 ±2.6（只转头 ±45° 时还在身子、头里面）；颜色取村民脸最下一行
const LX_NECK: NeckSpec = { halfWidth: 2.5, front: 2.6, back: 2.6, color: '#AA745A' };

// 头、身子（两种四肢共用）
const hpHead = () => (
  <>
    {hp('head', [8, 8, 8], [0, 0, 4])}
    {hp('hat', [8, 8, 8], [0, 0, 4], 0.5)}
  </>
);
const hpTorso = (pose: FigurePose) => (
  <>
    {hp('body', [8, 12, 4], [0, 0, 18])}
    {hp('jacket', [8, 12, 4], [0, 0, 18], 0.25)}
    <Quiver />
    <SkinNeck spec={HP_NECK} pose={pose} />
  </>
);

// 弓：用哪张弓的贴图（拉弓的三档自带搭着的箭，见 弓.tsx 的 弓态）
// jointed：四肢在肘、膝处连续地弯（库/角色/皮肤弯肢.tsx），疾跑、出招用（用户 12-02 嫌跑得像竞走）；不给 = 整根方盒，肘、膝的角只挪手里的弓（以前各段看过的样子）
export const HuangPan: React.FC<{ pose: FigurePose; bow?: BowTexture; jointed?: boolean }> = ({ pose, bow: bowTex = '弓', jointed }) =>
  jointed ? (
    <HuangPanJointed pose={pose} bow={bowTex} />
  ) : (
    <Figure
      pose={pose}
      height={1.875}
      head={hpHead()}
      torso={hpTorso(pose)}
      armR={
        <>
          {hp('armR', [4, 12, 4], [0, 0, -4])}
          {hp('sleeveR', [4, 12, 4], [0, 0, -4], 0.25)}
        </>
      }
      armL={
        <>
          {hp('armL', [4, 12, 4], [0, 0, -4])}
          {hp('sleeveL', [4, 12, 4], [0, 0, -4], 0.25)}
        </>
      }
      legR={
        <>
          {hp('legR', [4, 12, 4], [0, 0, -6])}
          {hp('pantsR', [4, 12, 4], [0, 0, -6], 0.25)}
        </>
      }
      legL={
        <>
          {hp('legL', [4, 12, 4], [0, 0, -6])}
          {hp('pantsL', [4, 12, 4], [0, 0, -6], 0.25)}
        </>
      }
      // 左手握弓：照原版第三人称左手拿物品（ItemInHandLayer + bow.json 的 thirdperson_lefthand），弓身怎么摆全由手臂姿势定
      handL={<HeldBow texture={bowTex} />}
    />
  );

// 会弯的四肢：本体 + 外层两个方盒（同上面整根的那几个），肘、膝的角取 pose
const hpLimb = (inner: keyof typeof HP_UV, outer: keyof typeof HP_UV, center: V3): SkinBox[] => [
  { px: [4, 12, 4], uv: HP_UV[inner], p: center },
  { px: [4, 12, 4], uv: HP_UV[outer], p: center, grow: 0.25 },
];
const HP_LIMBS = { armR: hpLimb('armR', 'sleeveR', [0, 0, -4]), armL: hpLimb('armL', 'sleeveL', [0, 0, -4]), legR: hpLimb('legR', 'pantsR', [0, 0, -6]), legL: hpLimb('legL', 'pantsL', [0, 0, -6]) };
const HuangPanJointed: React.FC<{ pose: FigurePose; bow: BowTexture }> = ({ pose, bow }) => {
  const hurt = React.useContext(HurtContext);
  return (
    <Figure
      pose={pose}
      height={1.875}
      head={hpHead()}
      torso={hpTorso(pose)}
      armR={<SkinBendLimb tex={HP_TEX} boxes={HP_LIMBS.armR} joint={figureJoints.elbow} angle={elbowBend(pose.elbowR ?? 0)} hurt={hurt} />}
      armL={<SkinBendLimb tex={HP_TEX} boxes={HP_LIMBS.armL} joint={figureJoints.elbow} angle={elbowBend(pose.elbowL ?? 0)} hurt={hurt} />}
      legR={<SkinBendLimb tex={HP_TEX} boxes={HP_LIMBS.legR} joint={figureJoints.knee} angle={kneeBend(pose.kneeR ?? 0)} hurt={hurt} />}
      legL={<SkinBendLimb tex={HP_TEX} boxes={HP_LIMBS.legL} joint={figureJoints.knee} angle={kneeBend(pose.kneeL ?? 0)} hurt={hurt} />}
      handL={<HeldBow texture={bow} />}
    />
  );
};

// ---------- 刘心忠 ----------
// 贴图布局（128×64），和 工具/游戏取材/追兵皮肤.py 的 LX_UV 一致。头、鼻子在原版 VillagerModel 的位置（0,0、24,0）
const LX_UV = {
  head: [0, 0], nose: [24, 0], hood: [32, 0], body: [64, 0], skirt: [92, 0], staff: [124, 0],
  armR: [0, 20], armL: [16, 20], legR: [32, 20], legL: [48, 20], sleeveR: [64, 20], sleeveL: [80, 20], belt: [96, 20],
  gem: [0, 40], collar: [8, 40], prong: [24, 40],
} as const satisfies Record<string, [number, number]>;
const lx = (k: keyof typeof LX_UV, px: [number, number, number], p: V3, grow = 0, emissive?: number) => (
  <Skin tex={LX_TEX} px={px} uv={LX_UV[k]} p={p} grow={grow} emissive={emissive} />
);

// 右手拿匠师之杖（模型/物品/匠师之杖.tsx，握持点在原点、杖头沿插槽 +Z）。杖头一直朝上、不倒拿：骨架.tsx 的 `bladeInHand` 按每帧的肩、肘、扭转倒算手腕，杖在身体坐标系的方向由这里定（6-3、6-4 所有镜头共用）。
//   用户 10-12 两次指出杖拿法不对（倒拿；杖身竖直时贴右臂，走路手后摆整根杖穿过胳膊、肩膀从兜帽后冒出来），所以改成 `liuHoldStaff` + `liuStaffQuat`：
//   右臂不往后甩、手不往身前收、杖身往前倾 30°（杖头在前上方离开胳膊和身子；举过头顶时反过来往后仰）。
//   倾角（`liuStaffLean`）和右臂怎么压（`liuHoldStaff`）是纯数，在 追兵姿势.ts。
// 杖尖在握点下面多少像素（匠师之杖 y −15 是杖尖）
const staffTailPx = ARTIFICER_CANE_GRIP_Y + 15;
// 杖尖最低到哪（格，相对脚底）：0 = 刚好点地；低于 `tipTolerance`（半厘米内算点地）才再往前倾
const tipMargin = 0;
const tipTolerance = -0.005;
// 右手插槽里杖的朝向（四元数），pose 是过了 `liuHoldStaff` 的：先按 `liuStaffLean` 摆（杖侧 = 杖头往右手外侧偏出前后竖直面多少度，负 = 往头顶收）；杖尖扎进地里（跑步前倾、手比垂手低）就再往前倾到刚好点地。脚底按 pose.loc 高度算
export const liuStaffQuat = (pose: FigurePose, staffSide = 0): THREE.Quaternion => {
  const handMat = handMatrix(pose, liuHeight, 'R');
  const tipWorld = (q: THREE.Quaternion) => new THREE.Vector3(0, 0, -staffTailPx).applyQuaternion(q).applyMatrix4(handMat);
  // bladeInHand 的角：0 = 朝上、270 = 朝前，往前倾是负的
  const staffQuatAt = (lean: number) => bladeInHand(pose, -lean, staffSide, 'R');
  const baseLean = liuStaffLean(pose.armR, pose.pitch);
  const q0 = staffQuatAt(baseLean);
  const tipHeight = (q: THREE.Quaternion) => tipWorld(q).z - pose.loc[2];
  if (tipHeight(q0) >= tipTolerance) return q0;
  let lo = baseLean;
  let hi = 90;
  for (let i = 0; i < 14; i++) {
    const mid = (lo + hi) / 2;
    if (tipHeight(staffQuatAt(mid)) >= tipMargin) hi = mid;
    else lo = mid;
  }
  return staffQuatAt(hi);
};
// 疾跑时单手拎杖（staffCarry 'trail'）：右臂照编排摆（不过 `liuHoldStaff`，摆幅由编排压），杖横着拎在身侧、杖头朝前偏上（世界里离竖直 TRAIL_LEAN），
//   跟着手前后走。端着杖跑（杖立在胸前、右臂往前抬平）读成「杖横在胸前不动」（6-追进竖井，第三版三看甲 严重 1）
const TRAIL_LEAN = 72;
export const liuTrailStaffQuat = (pose: FigurePose): THREE.Quaternion => bladeInHand(pose, -(TRAIL_LEAN + pose.pitch), 0, 'R');
// 左手：左手插槽里拿的东西（6-3-10 的铁链，模型/物品/铁链.tsx 的 `HeldChain`），不给就空着。
// pose 是编排给的原姿势，右臂先过 `liuHoldStaff`；右手给了别的东西（7-4-3 写报告时拿羽毛笔、成书）就不拿杖，右臂照编排原样。受伤：true = 原版受伤变红
// jointed：四肢在肘、膝处连续地弯（库/角色/皮肤弯肢.tsx），疾跑、出招用；这时拿杖的手也照编排弯肘（`liuHoldStaff` 不弯肘是因为整根方盒弯肘握点会跑到胳膊外）
type LiuXinzhongProps = { pose: FigurePose; leftHand?: React.ReactNode; rightHand?: React.ReactNode; staffSide?: number; staffCarry?: 'trail'; hurt?: boolean; jointed?: boolean };
const holdStaff = (p: LiuXinzhongProps) => (p.rightHand || p.staffCarry === 'trail' ? p.pose : p.jointed ? { ...liuHoldStaff(p.pose), elbowR: p.pose.elbowR } : liuHoldStaff(p.pose));
export const LiuXinzhong: React.FC<LiuXinzhongProps> = (p) =>
  p.hurt ? (
    <HurtContext.Provider value>
      <LiuXinzhongBody {...p} pose={holdStaff(p)} />
    </HurtContext.Provider>
  ) : (
    <LiuXinzhongBody {...p} pose={holdStaff(p)} />
  );
const LX_LIMBS: Record<'armR' | 'armL' | 'legR' | 'legL', SkinBox[]> = {
  armR: [{ px: [4, 12, 4], uv: LX_UV.armR, p: [0, 0, -4] }, { px: [4, 12, 4], uv: LX_UV.sleeveR, p: [0, 0, -4], grow: 0.3 }],
  armL: [{ px: [4, 12, 4], uv: LX_UV.armL, p: [0, 0, -4] }, { px: [4, 12, 4], uv: LX_UV.sleeveL, p: [0, 0, -4], grow: 0.3 }],
  legR: [{ px: [4, 12, 4], uv: LX_UV.legR, p: [0, 0, -6] }],
  legL: [{ px: [4, 12, 4], uv: LX_UV.legL, p: [0, 0, -6] }],
};
const LiuBentLimb: React.FC<{ limb: keyof typeof LX_LIMBS; pose: FigurePose }> = ({ limb, pose }) => {
  const hurt = React.useContext(HurtContext);
  const isArm = limb === 'armR' || limb === 'armL';
  const deg = { armR: pose.elbowR, armL: pose.elbowL, legR: pose.kneeR, legL: pose.kneeL }[limb] ?? 0;
  return <SkinBendLimb tex={LX_TEX} boxes={LX_LIMBS[limb]} joint={isArm ? figureJoints.elbow : figureJoints.knee} angle={isArm ? elbowBend(deg) : kneeBend(deg)} hurt={hurt} />;
};
const LiuXinzhongBody: React.FC<LiuXinzhongProps> = ({ pose, leftHand, rightHand: rightHand, staffSide, staffCarry, jointed }) => (
  <Figure
    pose={pose}
    height={liuHeight}
    head={
      <>
        {/* 村民的头 8 宽、10 高，鼻子 2×4×2 往前伸 2 像素（下沿和下巴齐，照设定图）；外面套一圈兜帽（凸出 0.5，正面开口露出脸） */}
        {lx('head', [8, 10, 8], [0, 0, 5])}
        {lx('nose', [2, 4, 2], [0, 5, 2])}
        {lx('hood', [8, 10, 8], [0, 0, 5], 0.5)}
      </>
    }
    torso={
      <>
        {/* 长袍：身子 8×12×6，腰带在腰上一圈，下摆 8×8×6 罩住大腿（底边金边） */}
        {lx('body', [8, 12, 6], [0, 0, 18])}
        {lx('belt', [8, 1, 6], [0, 0, 12.5], 0.3)}
        {lx('skirt', [8, 8, 6], [0, 0, 8], 0.25)}
        <SkinNeck spec={LX_NECK} pose={pose} />
      </>
    }
    armR={
      jointed ? (
        <LiuBentLimb limb="armR" pose={pose} />
      ) : (
        <>
          {lx('armR', [4, 12, 4], [0, 0, -4])}
          {lx('sleeveR', [4, 12, 4], [0, 0, -4], 0.3)}
        </>
      )
    }
    armL={
      jointed ? (
        <LiuBentLimb limb="armL" pose={pose} />
      ) : (
        <>
          {lx('armL', [4, 12, 4], [0, 0, -4])}
          {lx('sleeveL', [4, 12, 4], [0, 0, -4], 0.3)}
        </>
      )
    }
    legR={jointed ? <LiuBentLimb limb="legR" pose={pose} /> : lx('legR', [4, 12, 4], [0, 0, -6])}
    legL={jointed ? <LiuBentLimb limb="legL" pose={pose} /> : lx('legL', [4, 12, 4], [0, 0, -6])}
    handR={
      rightHand ?? (
        <group quaternion={staffCarry === 'trail' ? liuTrailStaffQuat(pose) : liuStaffQuat(pose, staffSide)}>
          <ArtificerCane />
        </group>
      )
    }
    handL={leftHand}
  />
);

