// 动捕换算：真人动捕（BVH，以后别的格式也先换成 HumanJoints）→ 方块人的骨架姿势 FigurePose。纯模块，不碰 react、three。
// 做法是对方向，不搬欧拉角：各家 BVH 的零位、本地轴都不一样（LaFAN1 零位时骨头全顺着 X 排，算不上任何站姿），换成世界里的关节位置以后，
// 让方块人每一节骨头在世界里指的方向和真人一样，比例差（方块人腿短、身子和头大）不管。约定照 库/角色/骨架.tsx 文件头，各量这样取：
// - 躯干：方块人的身子是一整块（腰到肩，没有脊柱弯），竖轴取真人两髋中点 → 颈根的连线；髋的左右取两髋关节连线、胸的左右取两肩关节连线，
//   胸比髋绕竖轴多转的角就是 twist（正 = 胸口转向左）。整体朝向按 Rz(yaw)·Ry(−bank)·Rx(pitch) 拆：yaw 转身、pitch 前倾（负 = 往前）、
//   bank 侧倾（正 = 往左倒）。骨架没有 bank 这一转，画的时候包 库/角色/侧倾.tsx 的 Banked（转轴在髋，bankPivot）。
// - 腿在髋坐标里、臂在胸坐标里：大腿（上臂）的方向 + 小腿（前臂）往哪边折定出这一节的本地坐标，再拆成 Rz·Ry·Rx 三个角
//   （腿：leg、legRoll、legYaw；臂：arm、armRoll、armYaw；左边 roll、腿的 yaw 照骨架的镜像约定换号）。膝只能往后折、肘只能往前折：
//   折的那一边定出肢体自己绕长轴转了多少（大腿内外旋、上臂内外旋）。腿、臂快伸直时折向量不准：腿改看脚尖朝哪，臂取不绕竖轴转（yaw 0）的解。
// - 头：脸朝的方向（BVH 头关节的本地轴，按数据集登记在 BVH_PROFILES）在胸坐标里拆成 headPitch（正 = 抬头）、headYaw（正 = 往左）。
// - 脚：最低那只脚底离地不到腿长的 5% 算着地（ground 1，骨架自己让脚贴地）；腾空时 ground 0，髋高按「站直时真人髋高 = 方块人 12 像素」换算成 loc 的 z。
// 用法、拿它和全片姿势比出来的结论见 .agents/memory/画面/方块人姿势.md；核对段 核对-真人姿势 把换算结果和全片姿势并排画。
import { gameToScene, type V3 } from '../../engine/core/坐标.ts';
import { clamp, deg, rad, smoothstep } from '../../engine/core/数学.ts';
import { bvhJointIndex, bvhWorld, mulMat3Vec, type Bvh } from '../../engine/anim/BVH.ts';
import type { FigurePose } from './骨架姿势.ts';

/** 换算要用的真人身上的点（场景坐标，Z 朝上；单位随数据，换算只看方向和比例） */
export type HumanJoints = {
  hipL: V3;
  hipR: V3;
  kneeL: V3;
  kneeR: V3;
  ankleL: V3;
  ankleR: V3;
  toeL: V3;
  toeR: V3;
  shoulderL: V3;
  shoulderR: V3;
  elbowL: V3;
  elbowR: V3;
  wristL: V3;
  wristR: V3;
  /** 颈根：躯干线的上端 */
  neck: V3;
  /** 头顶（画真人骨架用，换算不看） */
  headTop: V3;
  /** 脸朝的方向（单位向量） */
  face: V3;
};
export type HumanPoint = Exclude<keyof HumanJoints, 'face'>;

/** 一家 BVH 的骨架：换算要的点各叫什么关节，头关节本地哪根轴朝脸前、哪根朝头顶 */
export type BvhProfile = {
  name: string;
  joints: Record<Exclude<HumanPoint, 'headTop'>, string> & { head: string };
  /** 认这一家还要有的关节（几家点名一样、头的轴不一样时用来分） */
  markers?: readonly string[];
  headFace: V3;
  headUp: V3;
  /**
   * 零旋转就是受试者自己站直的定标姿势（CMU：cgspeed 从 ASF 转的，零位是每个人定标时的站姿）。这一家的颈根在后颈，
   * 站直时「两髋中点 → 颈根」也往后仰 8～16°（12-05 量，各人不同），换算时按零位量出来的扣掉（trunkLeanOf）
   */
  restIsStance?: boolean;
  /** 头顶在头关节上方多少（腿长的倍数），画真人骨架用：按站直时身高 ≈ 髋高 ÷ 0.53 量（12-05 量 LaFAN1 0.19、Bandai Namco 0.30、CMU 0.36、SFU 0.28） */
  headTopOverLeg: number;
};

// 头关节本地哪根轴朝脸前：拿走路、跑的片子量脸相对胸的平均方向（12-05 量，平均左右偏不到 10°，就是往前看）。
// LaFAN1（walk1、run1、sprint1）、Bandai Namco（walk）是 +Y 朝前、+X 朝头顶；CMU（cgspeed 转的 BVH，09_01）、SFU（0008_Walking001）是 +Z 朝前、+Y 朝头顶；
// ACCAD（Male2_B3_Walk）点名同 CMU，+Z 朝前、+X 朝头顶，靠它独有的 ToSpine 关节分开。认的时候按这里的顺序，先认点名更特别的
const CMU_JOINTS = {
  hipL: 'LeftUpLeg', hipR: 'RightUpLeg', kneeL: 'LeftLeg', kneeR: 'RightLeg', ankleL: 'LeftFoot', ankleR: 'RightFoot', toeL: 'LeftToeBase', toeR: 'RightToeBase',
  shoulderL: 'LeftArm', shoulderR: 'RightArm', elbowL: 'LeftForeArm', elbowR: 'RightForeArm', wristL: 'LeftHand', wristR: 'RightHand', neck: 'Neck', head: 'Head',
};
export const BVH_PROFILES: Record<'LaFAN1' | 'BandaiNamco' | 'ACCAD' | 'CMU', BvhProfile> = {
  LaFAN1: {
    name: 'LaFAN1',
    joints: {
      hipL: 'LeftUpLeg', hipR: 'RightUpLeg', kneeL: 'LeftLeg', kneeR: 'RightLeg', ankleL: 'LeftFoot', ankleR: 'RightFoot', toeL: 'LeftToe', toeR: 'RightToe',
      shoulderL: 'LeftArm', shoulderR: 'RightArm', elbowL: 'LeftForeArm', elbowR: 'RightForeArm', wristL: 'LeftHand', wristR: 'RightHand', neck: 'Neck', head: 'Head',
    },
    headFace: [0, 1, 0],
    headUp: [1, 0, 0],
    headTopOverLeg: 0.2,
  },
  BandaiNamco: {
    name: 'BandaiNamco',
    joints: {
      hipL: 'UpperLeg_L', hipR: 'UpperLeg_R', kneeL: 'LowerLeg_L', kneeR: 'LowerLeg_R', ankleL: 'Foot_L', ankleR: 'Foot_R', toeL: 'Toes_L', toeR: 'Toes_R',
      shoulderL: 'UpperArm_L', shoulderR: 'UpperArm_R', elbowL: 'LowerArm_L', elbowR: 'LowerArm_R', wristL: 'Hand_L', wristR: 'Hand_R', neck: 'Neck', head: 'Head',
    },
    headFace: [0, 1, 0],
    headUp: [1, 0, 0],
    headTopOverLeg: 0.3,
  },
  ACCAD: { name: 'ACCAD', joints: CMU_JOINTS, markers: ['ToSpine'], headFace: [0, 0, 1], headUp: [1, 0, 0], headTopOverLeg: 0.3 },
  CMU: { name: 'CMU', joints: CMU_JOINTS, headFace: [0, 0, 1], headUp: [0, 1, 0], headTopOverLeg: 0.32, restIsStance: true },
};

/** 按关节名认是哪一家（登记的点全找得到的第一家），认不出报错 */
export const detectProfile = (bvh: Bvh): BvhProfile => {
  const hit = Object.values(BVH_PROFILES).find((p) => [...Object.values(p.joints), ...(p.markers ?? [])].every((name) => bvhJointIndex(bvh, name) >= 0));
  if (!hit) throw new Error(`动捕换算：认不出这份 BVH 的骨架（关节 ${bvh.joints.map((j) => j.name).join('、')}），在 BVH_PROFILES 里登记一家`);
  return hit;
};

// ---------- 小向量 ----------
const add = (a: readonly number[], b: readonly number[]): V3 => [a[0]! + b[0]!, a[1]! + b[1]!, a[2]! + b[2]!];
const sub = (a: readonly number[], b: readonly number[]): V3 => [a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!];
const scale = (a: readonly number[], k: number): V3 => [a[0]! * k, a[1]! * k, a[2]! * k];
const dot = (a: readonly number[], b: readonly number[]) => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;
const cross = (a: readonly number[], b: readonly number[]): V3 => [a[1]! * b[2]! - a[2]! * b[1]!, a[2]! * b[0]! - a[0]! * b[2]!, a[0]! * b[1]! - a[1]! * b[0]!];
const length = (a: readonly number[]) => Math.hypot(a[0]!, a[1]!, a[2]!);
const unit = (a: readonly number[]): V3 => {
  const n = length(a);
  return n > 1e-12 ? scale(a, 1 / n) : [0, 0, 0];
};
/** a 去掉沿单位向量 n 的分量 */
const reject = (a: readonly number[], n: readonly number[]): V3 => sub(a, scale(n, dot(a, n)));
const mid = (a: readonly number[], b: readonly number[]): V3 => scale(add(a, b), 0.5);

/** 一个坐标系：三根轴（本地 x、y、z 在世界里的单位向量），本地 → 世界 = [x y z]·v */
type Frame = { x: V3; y: V3; z: V3 };
const toLocal = (f: Frame, v: readonly number[]): V3 => [dot(f.x, v), dot(f.y, v), dot(f.z, v)];

/** 一个坐标系拆成 Rz(ψ)·Ry(φ)·Rx(θ)（度）：φ 取 [−90, 90]；φ 到 ±90 时 θ、ψ 只定得出和（差），取 ψ = 0 */
const eulerZYX = (f: Frame): { x: number; y: number; z: number } => {
  // 矩阵 R 的列是 x、y、z：R[行][列]
  const r20 = f.x[2], r21 = f.y[2], r22 = f.z[2], r10 = f.x[1], r00 = f.x[0], r01 = f.y[0], r11 = f.y[1];
  const phi = Math.asin(clamp(-r20, -1, 1));
  if (Math.cos(phi) > 1e-6) return { x: deg(Math.atan2(r21, r22)), y: deg(phi), z: deg(Math.atan2(r10, r00)) };
  return { x: deg(phi < 0 ? Math.atan2(-r01, r11) : Math.atan2(r01, r11)), y: deg(phi), z: 0 };
};

/** 方向 d（本地，单位向量）用不绕 z 转（ψ = 0）的 Ry(φ)·Rx(θ) 摆出来时，这一节本地 +Y 在哪（肢体伸直、看不出绕长轴转多少时用） */
const noYawForward = (d: V3): V3 => {
  const h = Math.hypot(d[0], d[2]);
  if (h < 1e-9) return [0, 0, d[1] > 0 ? 1 : -1];
  // 往下的（dz ≤ 0，正水平也算）cosθ 取正，往上的取负，φ 都落在 ±90 里（同 eulerZYX 的取法）
  const cosT = d[2] <= 1e-9 ? h : -h;
  const theta = Math.atan2(d[1], cosT);
  const phi = Math.atan2(-d[0] / cosT, -d[2] / cosT);
  // Ry(φ)·Rx(θ)·(0,1,0)
  const [ct, st, cp, sp] = [Math.cos(theta), Math.sin(theta), Math.cos(phi), Math.sin(phi)];
  return [sp * st, ct, cp * st];
};

/**
 * 一节肢体（沿本地 −Z）：上节方向 upper、下节方向 lower（都在父坐标里），下节往本地 bendSign·Y 折（膝 −1 往后、肘 +1 往前）；
 * hint：快伸直时本地 +Y 该朝哪（腿给脚尖，臂不给 = 不绕竖轴转）。返回三个角和折了多少度（只算落在折面里的那部分，带号）
 */
const limbAngles = (upper: V3, lower: V3, bendSign: 1 | -1, hint?: V3) => {
  const z = scale(unit(upper), -1);
  const d = scale(z, -1);
  const l = unit(lower);
  const bentDeg = deg(Math.acos(clamp(dot(d, l), -1, 1)));
  const bendY = scale(unit(reject(l, d)), bendSign);
  const straightY = hint && length(reject(hint, d)) > 0.2 ? unit(reject(hint, d)) : noYawForward(d);
  // 膝反张：站着的腿（大腿大致朝下）小腿往前拐，折面朝后。方块人的膝不能反着折，当伸直（CMU 79_86 拉弓时右膝反张近 20°）
  const hyperextended = bendSign === -1 && bentDeg < 30 && d[2] < -0.7 && dot(bendY, unit(reject([0, 1, 0], d))) < -0.3;
  const w = hyperextended ? 0 : smoothstep(5, 25, bentDeg);
  let y = unit(reject(add(scale(bendY, w), scale(straightY, 1 - w)), z));
  if (length(y) < 0.5) y = unit(reject(noYawForward(d), z));
  const frame: Frame = { x: cross(y, z), y, z };
  const e = eulerZYX(frame);
  // 折角：下节在本地 Y–Z 面里离开 −Z 往 bendSign·Y 转了多少
  const bend = deg(Math.atan2(bendSign * dot(l, y), -dot(l, z)));
  return { swing: e.x, roll: e.y, yaw: e.z, bend: hyperextended ? Math.max(0, bend) : bend };
};

/** 角落进 [lo, lo + 360) */
const wrapFrom = (a: number, lo: number) => {
  let v = a;
  while (v < lo) v += 360;
  while (v >= lo + 360) v -= 360;
  return v;
};
const round1 = (v: number) => Math.round(v * 10) / 10 + 0; // + 0 把 −0 变 0

export type RetargetOptions = {
  /** 方块人身高（格）：李樱、黄叛 1.875，刘心忠 1.95 */
  height?: number;
  /** 地面高（同 HumanJoints 的坐标、单位），不给 0 */
  floor?: number;
  /** 给了就把整个人转到这个朝向（度，正 = 往左转）；不给照数据里的 */
  yaw?: number;
  /** loc 的 x、y（格），不给 0 */
  at?: readonly [number, number];
  /** 这份数据站直时躯干线（两髋中点 → 颈根）往后仰多少度（trunkLeanOf 量），换算时先把躯干线往前扳回这么多；不给 0 */
  trunkLean?: number;
};

export type RetargetResult = {
  pose: FigurePose;
  /** 侧倾（度，正 = 往左倒）：骨架没有这一转，画的时候包 Banked */
  bank: number;
  /** Banked 的转轴离 loc 多高（格）：髋 */
  bankPivot: number;
  /** 量出来的数：腿长、脚离地（数据单位）、离地占腿长几成、数据里的朝向 */
  info: { legLength: number; footLift: number; liftRatio: number; dataYaw: number };
};

// 骨架.tsx 的髋高（像素）：ground 1 时伸得更低的那条腿的脚底贴地
const hipHeightPx = (pose: FigurePose) => {
  const reach = (a: number, knee: number) => 6 * Math.cos(rad(a + pose.pitch)) + 6 * Math.cos(rad(a + pose.pitch - knee));
  const grounded = Math.max(3, reach(pose.legR, pose.kneeR ?? 0), reach(pose.legL, pose.kneeL ?? 0));
  return 12 + (pose.ground ?? 1) * (grounded - 12);
};

/** 真人一帧 → 方块人的骨架姿势（见文件头） */
export const retargetHuman = (h: HumanJoints, o: RetargetOptions = {}): RetargetResult => {
  const height = o.height ?? 1.875;
  const floor = o.floor ?? 0;
  const midHip = mid(h.hipL, h.hipR);
  const measuredUp = unit(sub(h.neck, midHip));
  // 躯干线扳回站直：绕髋的左右轴往前转 trunkLean（前 = 竖轴 × 右）
  const lean = rad(o.trunkLean ?? 0);
  const hipAxis = unit(reject(sub(h.hipR, h.hipL), measuredUp));
  const up = unit(add(scale(measuredUp, Math.cos(lean)), scale(cross(measuredUp, hipAxis), Math.sin(lean))));
  const pelvisRight = unit(reject(sub(h.hipR, h.hipL), up));
  const pelvis: Frame = { x: pelvisRight, y: cross(up, pelvisRight), z: up };
  const root = eulerZYX(pelvis);
  const chestRight = unit(reject(sub(h.shoulderR, h.shoulderL), up));
  const chest: Frame = { x: chestRight, y: cross(up, chestRight), z: up };
  const twist = deg(Math.atan2(dot(cross(pelvis.y, chest.y), up), dot(pelvis.y, chest.y)));

  const legIn = (hip: V3, knee: V3, ankle: V3, toe: V3) =>
    limbAngles(toLocal(pelvis, sub(knee, hip)), toLocal(pelvis, sub(ankle, knee)), -1, toLocal(pelvis, sub(toe, ankle)));
  const armIn = (shoulder: V3, elbow: V3, wrist: V3) => limbAngles(toLocal(chest, sub(elbow, shoulder)), toLocal(chest, sub(wrist, elbow)), 1);
  const legR = legIn(h.hipR, h.kneeR, h.ankleR, h.toeR);
  const legL = legIn(h.hipL, h.kneeL, h.ankleL, h.toeL);
  const armR = armIn(h.shoulderR, h.elbowR, h.wristR);
  const armL = armIn(h.shoulderL, h.elbowL, h.wristL);
  const faceLocal = toLocal(chest, h.face);
  const headPitch = deg(Math.asin(clamp(faceLocal[2], -1, 1)));
  const headYaw = deg(Math.atan2(-faceLocal[0], faceLocal[1]));

  // 着地：脚底 = 踝往下 9% 腿长、脚尖往下 3% 腿长（LaFAN1 站着踝离地 8 厘米、脚尖 2 厘米上下，腿长 86 厘米）
  const legLength = (length(sub(h.kneeR, h.hipR)) + length(sub(h.ankleR, h.kneeR)) + length(sub(h.kneeL, h.hipL)) + length(sub(h.ankleL, h.kneeL))) / 2;
  const sole = (ankle: V3, toe: V3) => Math.min(ankle[2] - 0.09 * legLength, toe[2] - 0.03 * legLength) - floor;
  const footLift = Math.min(sole(h.ankleR, h.toeR), sole(h.ankleL, h.toeL));
  const liftRatio = footLift / legLength;
  const ground = 1 - smoothstep(0.03, 0.08, liftRatio);

  const pose: FigurePose = {
    loc: [o.at?.[0] ?? 0, o.at?.[1] ?? 0, 0],
    pitch: round1(root.x),
    squash: 1,
    headPitch: round1(headPitch),
    headYaw: round1(headYaw),
    yaw: round1(o.yaw ?? root.z),
    twist: round1(twist),
    legR: round1(wrapFrom(legR.swing, -180)),
    legRRoll: round1(legR.roll),
    legRYaw: round1(-legR.yaw),
    kneeR: round1(legR.bend),
    legL: round1(wrapFrom(legL.swing, -180)),
    legLRoll: round1(-legL.roll),
    legLYaw: round1(legL.yaw),
    kneeL: round1(legL.bend),
    armR: round1(wrapFrom(armR.swing, -135)),
    armRRoll: round1(armR.roll),
    armRYaw: round1(armR.yaw),
    elbowR: round1(armR.bend),
    armL: round1(wrapFrom(armL.swing, -135)),
    armLRoll: round1(-armL.roll),
    armLYaw: round1(armL.yaw),
    elbowL: round1(armL.bend),
    ground: Math.round(ground * 100) / 100,
  };
  // 腾空：方块人的髋（站直时离脚底 12 像素）放到真人髋高按「站直的真人髋高（腿长 + 踝高）= 12 像素」换算的高度
  const px = height / 32;
  const hipFigure = ((12 * px) / (legLength * 1.09)) * (midHip[2] - floor);
  pose.loc[2] = Math.round((1 - ground) * (hipFigure - 12 * px) * 1000) / 1000 + 0;
  const bank = round1(-root.y);
  return { pose, bank, bankPivot: hipHeightPx(pose) * px, info: { legLength, footLift, liftRatio, dataYaw: root.z } };
};

/** BVH 的一帧 → 真人身上的点（场景坐标，单位同 BVH）。BVH 是 Y 朝上的右手系，换到场景（Z 朝上）和游戏坐标是同一个转动 */
export const humanFromBvh = (bvh: Bvh, frame: number, profile: BvhProfile = detectProfile(bvh)): HumanJoints => {
  const world = bvhWorld(bvh, frame);
  const at = (name: string): V3 => {
    const k = bvhJointIndex(bvh, name);
    if (k < 0) throw new Error(`动捕换算：${profile.name} 的骨架里没有关节「${name}」`);
    return gameToScene(world.position[k]!);
  };
  const j = profile.joints;
  const headIndex = bvhJointIndex(bvh, j.head);
  const face = unit(gameToScene(mulMat3Vec(world.rotation[headIndex]!, profile.headFace)));
  const headUp = unit(gameToScene(mulMat3Vec(world.rotation[headIndex]!, profile.headUp)));
  const points = Object.fromEntries(Object.entries(j).filter(([key]) => key !== 'head').map(([key, name]) => [key, at(name)])) as Record<Exclude<HumanPoint, 'headTop'>, V3>;
  const legLength = (length(sub(points.kneeR, points.hipR)) + length(sub(points.ankleR, points.kneeR)) + length(sub(points.kneeL, points.hipL)) + length(sub(points.ankleL, points.kneeL))) / 2;
  return { ...points, headTop: add(at(j.head), scale(headUp, profile.headTopOverLeg * legLength)), face };
};

/**
 * 估地面高（BVH 单位、场景 z）：每隔 step 帧取两脚脚底（同 retargetHuman 的算法）低的那只，取第 2 百分位（零星穿地、踩空的帧不算）。
 * 只看身子立着（髋 → 颈和竖直差不到 30°）的帧：躺在地上、滚的时候脚踝贴地、脚底那一截估到地下去，会把地面估低
 */
export const estimateFloor = (bvh: Bvh, profile: BvhProfile = detectProfile(bvh), step = 4): number => {
  const upright: number[] = [];
  const all: number[] = [];
  for (let f = 0; f < bvh.frameCount; f += step) {
    const h = humanFromBvh(bvh, f, profile);
    const legLength = (length(sub(h.kneeR, h.hipR)) + length(sub(h.ankleR, h.kneeR)) + length(sub(h.kneeL, h.hipL)) + length(sub(h.ankleL, h.kneeL))) / 2;
    const sole = Math.min(h.ankleR[2] - 0.09 * legLength, h.toeR[2] - 0.03 * legLength, h.ankleL[2] - 0.09 * legLength, h.toeL[2] - 0.03 * legLength);
    all.push(sole);
    if (unit(sub(h.neck, mid(h.hipL, h.hipR)))[2] > Math.cos(rad(30))) upright.push(sole);
  }
  const soles = upright.length >= 10 ? upright : all;
  soles.sort((a, b) => a - b);
  return soles[Math.floor(soles.length * 0.02)]!;
};

/** 这份 BVH 站直时躯干线往后仰多少度（retargetHuman 的 trunkLean）：零位是站姿的（restIsStance）按零位量，别的给 0 */
export const trunkLeanOf = (bvh: Bvh, profile: BvhProfile = detectProfile(bvh)): number => {
  if (!profile.restIsStance) return 0;
  const rest: Bvh = { ...bvh, frameCount: 1, motion: new Float64Array(bvh.channelCount) };
  return retargetHuman(humanFromBvh(rest, 0, profile)).pose.pitch;
};

/** BVH 的一帧直接换成骨架姿势（trunkLean 不给按 trunkLeanOf 量） */
export const retargetBvhFrame = (bvh: Bvh, frame: number, o: RetargetOptions & { profile?: BvhProfile } = {}): RetargetResult => {
  const profile = o.profile ?? detectProfile(bvh);
  return retargetHuman(humanFromBvh(bvh, frame, profile), { trunkLean: trunkLeanOf(bvh, profile), ...o });
};

// ---------- 方块人自己的关节位置（照 骨架.tsx 那串变换，不含侧倾），单测做往返、画对照用 ----------
type Rot = (v: V3) => V3;
const rotX = (a: number): Rot => ([x, y, z]) => [x, y * Math.cos(rad(a)) - z * Math.sin(rad(a)), y * Math.sin(rad(a)) + z * Math.cos(rad(a))];
const rotY = (a: number): Rot => ([x, y, z]) => [x * Math.cos(rad(a)) + z * Math.sin(rad(a)), y, -x * Math.sin(rad(a)) + z * Math.cos(rad(a))];
const rotZ = (a: number): Rot => ([x, y, z]) => [x * Math.cos(rad(a)) - y * Math.sin(rad(a)), x * Math.sin(rad(a)) + y * Math.cos(rad(a)), z];
const chain = (...rs: Rot[]): Rot => (v) => rs.reduceRight((acc, r) => r(acc), v);

/**
 * 方块人这一姿势下的关节（世界坐标，格）：髋、膝、脚底（当踝）、脚尖（脚底往小腿前方 2 像素）、肩、肘、握持点（当腕）、颈根、头顶、脸朝向。
 * 同 骨架.tsx 的 Figure（以髋为轴前倾、胸扭转、肩肘、髋膝、髋高按 ground），侧倾不算
 */
export const figureJoints = (pose: FigurePose, height = 1.875): HumanJoints => {
  const px = height / 32;
  const body = chain(rotZ(pose.yaw ?? 0), rotX(pose.pitch));
  const hipZ = hipHeightPx(pose) * pose.squash;
  // 身体坐标（髋为原点、像素，还没前倾）→ 世界（格）
  const world = (p: V3): V3 => {
    const q = body([p[0], p[1], p[2] * pose.squash]);
    return [pose.loc[0]! + q[0] * px, pose.loc[1]! + q[1] * px, pose.loc[2]! + (hipZ + q[2]) * px];
  };
  const leg = (side: 1 | -1) => {
    const [a, roll, yaw, knee] = side === 1 ? [pose.legR, pose.legRRoll ?? 0, -(pose.legRYaw ?? 0), pose.kneeR ?? 0] : [pose.legL, -(pose.legLRoll ?? 0), pose.legLYaw ?? 0, pose.kneeL ?? 0];
    const r = chain(rotZ(yaw), rotY(roll), rotX(a));
    const hip: V3 = [2 * side, 0, 0];
    const kneeP = add(hip, r([0, 0, -6]));
    const shin = chain(r, rotX(-knee));
    return { hip, knee: kneeP, ankle: add(kneeP, shin([0, 0, -6])), toe: add(kneeP, shin([0, 2, -6])) };
  };
  const twist = rotZ(pose.twist ?? 0);
  const arm = (side: 1 | -1) => {
    const [a, roll, yaw, elbow] = side === 1 ? [pose.armR, pose.armRRoll, pose.armRYaw ?? 0, pose.elbowR ?? 0] : [pose.armL, -pose.armLRoll, pose.armLYaw ?? 0, pose.elbowL ?? 0];
    const r = chain(rotZ(yaw), rotY(roll), rotX(a));
    const shoulder = twist([6 * side, 0, 10]);
    const elbowP = add(shoulder, twist(r([0, 0, -4])));
    return { shoulder, elbow: elbowP, wrist: add(elbowP, twist(chain(r, rotX(elbow))([0, 0, -5]))) };
  };
  const [lr, ll, ar, al] = [leg(1), leg(-1), arm(1), arm(-1)];
  const headRot = chain(twist, rotZ(pose.headYaw), rotX(pose.headPitch));
  return {
    hipL: world(ll.hip), hipR: world(lr.hip), kneeL: world(ll.knee), kneeR: world(lr.knee),
    ankleL: world(ll.ankle), ankleR: world(lr.ankle), toeL: world(ll.toe), toeR: world(lr.toe),
    shoulderL: world(al.shoulder), shoulderR: world(ar.shoulder), elbowL: world(al.elbow), elbowR: world(ar.elbow),
    wristL: world(al.wrist), wristR: world(ar.wrist),
    neck: world(twist([0, 0, 12])),
    headTop: world(add(twist([0, 0, 12]), headRot([0, 0, 8]))),
    face: unit(body(headRot([0, 1, 0]))),
  };
};
