// 监守者的骨架（纯模块，不引 react、three、资产；戏要算落脚点、砸点、胸口、碰撞箱就用这里）：
// - 静止时各部件的位置和方盒，照原版 WardenModel.createBodyLayer（和 监守者.模型.json 逐项相同，监守者骨架.test.ts 对）；
// - 原版 setupAnim 里不靠关键帧的那几步（头看向、走路摆、待机晃、触须摆），库/生物/监守者.tsx 的 wardenPose 也用这一份，再在后面叠原版关键帧动画；
// - 姿势层 WardenLayer：叠在最上面的部件增量（新做的动作都是它，见 监守者动作.ts），不给就和原版一模一样；
// - 不用 three 的正向运动学：部件矩阵、脚底、拳头、胸口、碰撞箱、包围盒。不含原版关键帧动画（数据在资产里，纯模块读不到），
//   带 钻出、吼叫 这类原版动作的那几帧要准，用 监守者.tsx 的 wardenBodyPinAt / wardenBoundsFull。
// 坐标：部件是模型空间像素、y 朝下、正面 −z、按 ZYX 转（同 engine/model/实体模型.tsx）；世界是场景坐标（Z 朝上，格），
// 实体原点在脚底中心，正面朝 −Y，再绕 Z 转 entityYaw 度（同 监守者.tsx 的 WardenFrame）。
import type { V3 } from '../../engine/core/坐标.ts';
import { mthCos, mthSin, type MutablePose } from '../../engine/anim/关键帧动画.ts';

export type WardenPartName =
  | 'root' | 'bone' | 'body' | 'right_ribcage' | 'left_ribcage' | 'head' | 'right_tendril' | 'left_tendril' | 'right_arm' | 'left_arm' | 'right_leg' | 'left_leg';
type RestCube = { from: V3; size: V3 };
type RestPart = { offset: V3; cubes: readonly RestCube[]; children: readonly WardenPartName[] };

/** 静止姿态（PartPose 的 offset，像素）和方盒（from、size，像素；监守者的方盒都不膨胀、ribcage 和触须是厚 0 的片） */
export const WARDEN_REST: Readonly<Record<WardenPartName, RestPart>> = {
  root: { offset: [0, 0, 0], cubes: [], children: ['bone'] },
  bone: { offset: [0, 24, 0], cubes: [], children: ['body', 'right_leg', 'left_leg'] },
  body: { offset: [0, -21, 0], cubes: [{ from: [-9, -13, -4], size: [18, 21, 11] }], children: ['right_ribcage', 'left_ribcage', 'head', 'right_arm', 'left_arm'] },
  right_ribcage: { offset: [-7, -2, -4], cubes: [{ from: [-2, -11, -0.1], size: [9, 21, 0] }], children: [] },
  left_ribcage: { offset: [7, -2, -4], cubes: [{ from: [-7, -11, -0.1], size: [9, 21, 0] }], children: [] },
  head: { offset: [0, -13, 0], cubes: [{ from: [-8, -16, -5], size: [16, 16, 10] }], children: ['right_tendril', 'left_tendril'] },
  right_tendril: { offset: [-8, -12, 0], cubes: [{ from: [-16, -13, 0], size: [16, 16, 0] }], children: [] },
  left_tendril: { offset: [8, -12, 0], cubes: [{ from: [0, -13, 0], size: [16, 16, 0] }], children: [] },
  right_arm: { offset: [-13, -13, 1], cubes: [{ from: [-4, 0, -4], size: [8, 28, 8] }], children: [] },
  left_arm: { offset: [13, -13, 1], cubes: [{ from: [-4, 0, -4], size: [8, 28, 8] }], children: [] },
  right_leg: { offset: [-5.9, -13, 0], cubes: [{ from: [-3.1, 0, -3], size: [6, 13, 6] }], children: [] },
  left_leg: { offset: [5.9, -13, 0], cubes: [{ from: [-2.9, 0, -3], size: [6, 13, 6] }], children: [] },
};
export const WARDEN_PART_NAMES = Object.keys(WARDEN_REST) as WardenPartName[];
/** 腿长：髋（腿的转轴）到脚底，格 */
export const WARDEN_LEG = 13 / 16;
/** 手臂长：肩（转轴）到拳面，格 */
export const WARDEN_ARM = 28 / 16;
/**
 * 方块脚（脚底 6×6 像素）。硬腿踩地时是方块的一条棱压在地上：腿往前斜时脚跟那条棱、竖直时脚底放平、往后斜时脚尖那条棱，像轮子一样滚过去。
 * lift：静止时脚底比实体原点高 1 毫米（模型原点在脚底上 1.501、bone 在原点下 1.5）；side：脚底中心离中线；half：脚底半长；
 * rr、alpha：髋（腿轴）到脚底前后两条棱的距离和它跟腿的夹角。
 */
export const WARDEN_FOOT = { lift: 1.501 - 1.5, side: 6 / 16, half: 3 / 16, rr: Math.hypot(13, 3) / 16, alpha: Math.atan2(3, 13) } as const;
/** 着地脚的腿角（弧度，+ 往后）：根走到 x、脚跟棱在 d（同一条前后轴上的距离，格）时。x 在脚跟棱后面 → 腿往前斜、脚跟棱压地；过了脚底中心 → 脚尖棱压地 */
export const stanceAngle = (x: number, d: number) => {
  const { half, rr, alpha } = WARDEN_FOOT;
  const k = (v: number) => Math.asin(Math.min(1, Math.max(-1, v / rr)));
  return x <= d + half ? -(alpha + k(d - x)) : alpha + k(x - d - 2 * half);
};
/** 腿角 phi、腿缩成 sy 倍（scale y）时，髋到最低那条棱的竖直距离（格） */
export const legDepth = (phi: number, sy = 1) => (13 * sy * Math.cos(phi) + 3 * Math.abs(Math.sin(phi))) / 16;
/** 髋离地 pivotHeight 格时，腿角 phi 要缩到几倍最低那条棱才正好贴地（> 1 = 够不着地） */
export const legScaleToReach = (phi: number, pivotHeight: number) => (pivotHeight * 16 - 3 * Math.abs(Math.sin(phi))) / (13 * Math.cos(phi));

// ---------- 姿势层 ----------
/**
 * 一个部件的增量：rot 度（加在弧度上之前换算）、pos 像素（模型空间，y 朝下、−z 朝前）、scale 倍数（乘）。
 * rot 的方向（MC 模型空间，ZYX）：
 * - body、head（往上长的）：x+ 往前弯（低头）；y+ 往自己右手边转；z+ 往自己左手边歪。
 * - 手臂、腿（往下垂的）：x+ 往后摆、x− 往前抬；z+ 末端往自己右边（右臂外展、左臂内收）；y 绕自身转。
 * - bone（脚底那一层，腿和身子都挂在它下面）：x+ 整只以脚底为轴往前栽。
 * - 触须（左右两片竖着的片）：右触须 z+ 往上翘、左触须 z− 往上翘；右触须 y+ 往后掠、左触须 y− 往后掠；x 前后扇。
 * - ribcage（胸前两扇肋骨）：右 y+、左 y− 往外打开（原版音爆打开到 125°）。
 */
export type PartDelta = { rot?: readonly [number, number, number]; pos?: readonly [number, number, number]; scale?: readonly [number, number, number] };
export type WardenLayer = Partial<Record<WardenPartName, PartDelta>>;

const RAD = Math.PI / 180;
/** 把姿势层叠到姿态上（就地改）：rot、pos 相加，scale 相乘 */
export const applyWardenLayer = (pose: MutablePose, layer: WardenLayer) => {
  for (const name of Object.keys(layer) as WardenPartName[]) {
    const d = layer[name];
    const pp = pose[name];
    if (!d || !pp) continue;
    if (d.rot) for (let i = 0; i < 3; i++) pp.rot[i]! += d.rot[i]! * RAD;
    if (d.pos) for (let i = 0; i < 3; i++) pp.offset[i]! += d.pos[i]!;
    if (d.scale) for (let i = 0; i < 3; i++) pp.scale[i]! *= d.scale[i]!;
  }
};

type Triple = [number, number, number];
const field = (d: PartDelta | undefined, f: 'rot' | 'pos' | 'scale'): Triple | undefined => (d?.[f] ? [d[f]![0], d[f]![1], d[f]![2]] : undefined);
/** 几层相加（rot、pos 加，scale 乘） */
export const sumLayers = (...layers: readonly (WardenLayer | undefined)[]): WardenLayer => {
  const out: Record<string, { rot?: Triple; pos?: Triple; scale?: Triple }> = {};
  for (const layer of layers) {
    if (!layer) continue;
    for (const name of Object.keys(layer) as WardenPartName[]) {
      const d = layer[name];
      if (!d) continue;
      const o = (out[name] ??= {});
      for (const f of ['rot', 'pos'] as const) {
        const v = field(d, f);
        if (v) o[f] = o[f] ? [o[f]![0] + v[0], o[f]![1] + v[1], o[f]![2] + v[2]] : v;
      }
      const s = field(d, 'scale');
      if (s) o.scale = o.scale ? [o.scale[0] * s[0], o.scale[1] * s[1], o.scale[2] * s[2]] : s;
    }
  }
  return out as WardenLayer;
};
/** 两层按 k 插值（0 = a，1 = b）：一边没写的部件、字段按 0（scale 按 1） */
export const lerpLayers = (a: WardenLayer, b: WardenLayer, k: number): WardenLayer => {
  const out: Record<string, { rot?: Triple; pos?: Triple; scale?: Triple }> = {};
  const names = new Set([...Object.keys(a), ...Object.keys(b)]) as Set<WardenPartName>;
  for (const name of names) {
    const p = a[name];
    const q = b[name];
    const o: { rot?: Triple; pos?: Triple; scale?: Triple } = {};
    for (const f of ['rot', 'pos', 'scale'] as const) {
      const u = field(p, f);
      const v = field(q, f);
      if (!u && !v) continue;
      const z = f === 'scale' ? 1 : 0;
      const uu = u ?? [z, z, z];
      const vv = v ?? [z, z, z];
      o[f] = [uu[0] + (vv[0] - uu[0]) * k, uu[1] + (vv[1] - uu[1]) * k, uu[2] + (vv[2] - uu[2]) * k];
    }
    out[name] = o;
  }
  return out as WardenLayer;
};
/** 一层乘权重（淡入淡出）：rot、pos 乘 k，scale 往 1 收 */
export const scaleLayer = (layer: WardenLayer, k: number): WardenLayer => lerpLayers({}, layer, k);

// ---------- 原版 setupAnim 不靠关键帧的部分 ----------
/** 画姿态要的输入（WardenProps 的纯数据部分；原版关键帧动画在 监守者.tsx 里另叠） */
export type WardenPoseInput = {
  sec: number; // 游戏时间（秒）：待机晃动；ageInTicks = 秒×20
  walkCycle?: { legPhase: number; amplitude: number };
  headYaw?: number;
  headPitch?: number;
  tendril?: number;
  /** 叠在最上面的姿势层（新做的动作），不给 = 原版 */
  layer?: WardenLayer;
};

const restPose = (): MutablePose => {
  const out: MutablePose = {};
  for (const name of WARDEN_PART_NAMES) out[name] = { offset: [...WARDEN_REST[name].offset], rot: [0, 0, 0], scale: [1, 1, 1] };
  return out;
};
const DEG = Math.fround(0.017453292);
/** WardenModel.setupAnim 里关键帧动画之前的几步（resetPose → 头看向 → animateWalk → 待机 → 触须），从 监守者.tsx 搬来、逐位不变 */
export const wardenBasePose = (props: WardenPoseInput): MutablePose => {
  const age = props.sec * 20;
  const pose = restPose();
  const { head, body, left_arm, right_arm, left_leg, right_leg, left_tendril, right_tendril } = pose as Record<WardenPartName, MutablePose[string]>;
  head.rot[0] = Math.fround((props.headPitch ?? 0) * DEG);
  head.rot[1] = Math.fround((props.headYaw ?? 0) * DEG);
  const ls = props.walkCycle?.legPhase ?? 0;
  const la = props.walkCycle?.amplitude ?? 0;
  const swingAmp = Math.min(0.5, 3 * la);
  const f1 = ls * 0.8662;
  const f2 = mthCos(f1);
  const f3 = mthSin(f1);
  const f4 = Math.min(0.35, swingAmp);
  head.rot[2] += 0.3 * f3 * swingAmp;
  head.rot[0] += 1.2 * mthCos(f1 + 1.5707964) * f4;
  body.rot[2] = 0.1 * f3 * swingAmp;
  body.rot[0] = 1 * f2 * f4;
  left_leg.rot[0] = 1 * f2 * swingAmp;
  right_leg.rot[0] = 1 * mthCos(f1 + 3.1415927) * swingAmp;
  left_arm.rot[0] = -(0.8 * f2 * swingAmp);
  left_arm.rot[2] = 0;
  right_arm.rot[0] = -(0.8 * f3 * swingAmp);
  right_arm.rot[2] = 0;
  left_arm.rot[1] = 0;
  left_arm.offset = [13, -13, 1];
  right_arm.rot[1] = 0;
  right_arm.offset = [-13, -13, 1];
  const idlePhase = age * 0.1;
  const gc = mthCos(idlePhase);
  const gs = mthSin(idlePhase);
  head.rot[2] += 0.06 * gc;
  head.rot[0] += 0.06 * gs;
  body.rot[2] += 0.025 * gs;
  body.rot[0] += 0.025 * gc;
  const tf = (props.tendril ?? 0) * Math.fround(Math.cos(age * 2.25) * Math.PI * 0.10000000149011612);
  left_tendril.rot[0] = tf;
  right_tendril.rot[0] = -tf;
  return pose;
};

// ---------- 正向运动学（不用 three） ----------
/** 监守者在世界里：脚底、实体朝向（度）、外面再套的前栽（度，老写法；新动作用 bone 栽），和画姿态的输入（WardenFrame 也能直接传） */
export type WardenPlacement = { p: readonly number[]; entityYaw: number; forwardLean?: number; props: WardenPoseInput };
/** 仿射矩阵：前 9 个是 3×3（行优先），后 3 个是平移 */
type Affine = readonly number[];
const mul = (a: Affine, b: Affine): Affine => [
  a[0]! * b[0]! + a[1]! * b[3]! + a[2]! * b[6]!, a[0]! * b[1]! + a[1]! * b[4]! + a[2]! * b[7]!, a[0]! * b[2]! + a[1]! * b[5]! + a[2]! * b[8]!,
  a[3]! * b[0]! + a[4]! * b[3]! + a[5]! * b[6]!, a[3]! * b[1]! + a[4]! * b[4]! + a[5]! * b[7]!, a[3]! * b[2]! + a[4]! * b[5]! + a[5]! * b[8]!,
  a[6]! * b[0]! + a[7]! * b[3]! + a[8]! * b[6]!, a[6]! * b[1]! + a[7]! * b[4]! + a[8]! * b[7]!, a[6]! * b[2]! + a[7]! * b[5]! + a[8]! * b[8]!,
  a[0]! * b[9]! + a[1]! * b[10]! + a[2]! * b[11]! + a[9]!, a[3]! * b[9]! + a[4]! * b[10]! + a[5]! * b[11]! + a[10]!, a[6]! * b[9]! + a[7]! * b[10]! + a[8]! * b[11]! + a[11]!,
];
const apply = (m: Affine, v: readonly number[]): V3 => [
  m[0]! * v[0]! + m[1]! * v[1]! + m[2]! * v[2]! + m[9]!,
  m[3]! * v[0]! + m[4]! * v[1]! + m[5]! * v[2]! + m[10]!,
  m[6]! * v[0]! + m[7]! * v[1]! + m[8]! * v[2]! + m[11]!,
];
const applyDir = (m: Affine, v: readonly number[]): V3 => [m[0]! * v[0]! + m[1]! * v[1]! + m[2]! * v[2]!, m[3]! * v[0]! + m[4]! * v[1]! + m[5]! * v[2]!, m[6]! * v[0]! + m[7]! * v[1]! + m[8]! * v[2]!];
const translate = (x: number, y: number, z: number): Affine => [1, 0, 0, 0, 1, 0, 0, 0, 1, x, y, z];
const rotZ = (r: number): Affine => [Math.cos(r), -Math.sin(r), 0, Math.sin(r), Math.cos(r), 0, 0, 0, 1, 0, 0, 0];
const rotX = (r: number): Affine => [1, 0, 0, 0, Math.cos(r), -Math.sin(r), 0, Math.sin(r), Math.cos(r), 0, 0, 0];
// T(offset) · Rz·Ry·Rx · S（three 的 Euler 'ZYX' 和 ModelPart.translateAndRotate 一样是 Rz·Ry·Rx）
const partLocal = (pp: MutablePose[string]): Affine => {
  const [x, y, z] = pp.rot as Triple;
  const [sx, sy, sz] = pp.scale as Triple;
  const a = Math.cos(x), b = Math.sin(x), c = Math.cos(y), d = Math.sin(y), e = Math.cos(z), f = Math.sin(z);
  const ae = a * e, af = a * f, be = b * e, bf = b * f;
  return [
    c * e * sx, (be * d - af) * sy, (ae * d + bf) * sz,
    c * f * sx, (bf * d + ae) * sy, (af * d - be) * sz,
    -d * sx, b * c * sy, a * c * sz,
    pp.offset[0]!, pp.offset[1]!, pp.offset[2]!,
  ];
};
// 模型空间（像素，y 朝下，正面 −z）→ 实体（格，Z 朝上，正面 −Y）：x → X，z → Y，y → −Z，再抬到脚底上方 1.501 格（LivingEntityRenderer）
const MODEL_TO_ENTITY: Affine = [1 / 16, 0, 0, 0, 0, 1 / 16, 0, -1 / 16, 0, 0, 0, 1.501];
const entityMatrix = (f: WardenPlacement): Affine =>
  mul(mul(mul(translate(f.p[0]!, f.p[1]!, f.p[2]!), rotZ(f.entityYaw * RAD)), rotX((f.forwardLean ?? 0) * RAD)), MODEL_TO_ENTITY);

/** 姿态（含姿势层）：基础姿势 + 姿势层；原版关键帧动画不在里面 */
export const wardenPurePose = (props: WardenPoseInput): MutablePose => {
  const pose = wardenBasePose(props);
  if (props.layer) applyWardenLayer(pose, props.layer);
  return pose;
};
/** 各部件的矩阵：部件自己的坐标（像素）→ 世界（场景坐标）。pose 不给就按 props 现算（不含原版关键帧动画） */
export const wardenPartMatrices = (f: WardenPlacement, pose: MutablePose = wardenPurePose(f.props)): Record<WardenPartName, Affine> => {
  const out = {} as Record<WardenPartName, Affine>;
  const walk = (name: WardenPartName, parent: Affine) => {
    const m = mul(parent, partLocal(pose[name]!));
    out[name] = m;
    for (const c of WARDEN_REST[name].children) walk(c, m);
  };
  walk('root', entityMatrix(f));
  return out;
};
/** 某个部件坐标里的一点（像素）在世界里的位置 */
export const wardenPointOn = (mats: Record<WardenPartName, Affine>, part: WardenPartName, local: readonly number[]): V3 => apply(mats[part], local);
export const wardenDirOn = (mats: Record<WardenPartName, Affine>, part: WardenPartName, local: readonly number[]): V3 => applyDir(mats[part], local);

/** 常用的点（部件坐标，像素）：脚底中心、拳面中心、胸口（同 监守者音爆过程.tsx 的 wardenChest，身子方盒正面 z=−4、往上 3 像素）、头心、嘴（头正面中心）、身子方盒中心 */
export const WARDEN_POINTS = {
  soleR: { part: 'right_leg', p: [-0.1, 13, 0] },
  soleL: { part: 'left_leg', p: [0.1, 13, 0] },
  fistR: { part: 'right_arm', p: [0, 28, 0] },
  fistL: { part: 'left_arm', p: [0, 28, 0] },
  chest: { part: 'body', p: [0, -3, -4] },
  head: { part: 'head', p: [0, -8, 0] },
  mouth: { part: 'head', p: [0, -5, -5] },
  torso: { part: 'body', p: [0, -2.5, 1.5] },
} as const satisfies Record<string, { part: WardenPartName; p: readonly number[] }>;
export type WardenPointName = keyof typeof WARDEN_POINTS;
export const wardenPoint = (f: WardenPlacement, name: WardenPointName, mats = wardenPartMatrices(f)): V3 => wardenPointOn(mats, WARDEN_POINTS[name].part, WARDEN_POINTS[name].p);
/** 胸口前方 forward 格（同 wardenChest 的算法：身子坐标里沿 −z 往前），音爆的光、往里收的能量对准这里 */
export const wardenChestPoint = (f: WardenPlacement, forward = 0.5, mats = wardenPartMatrices(f)): V3 => wardenPointOn(mats, 'body', [0, -3, -4 - forward * 16]);

// ---------- 碰撞箱、包围盒 ----------
export type Aabb = { min: V3; max: V3 };
const CORE_PARTS: readonly WardenPartName[] = ['body', 'head', 'right_leg', 'left_leg'];
const cornersOf = (mats: Record<WardenPartName, Affine>, part: WardenPartName): V3[] => {
  const out: V3[] = [];
  for (const c of WARDEN_REST[part].cubes)
    for (let i = 0; i < 8; i++) out.push(apply(mats[part], [c.from[0] + (i & 1 ? c.size[0] : 0), c.from[1] + (i & 2 ? c.size[1] : 0), c.from[2] + (i & 4 ? c.size[2] : 0)]));
  return out;
};
const aabbOf = (pts: readonly V3[]): Aabb => {
  const min: V3 = [Infinity, Infinity, Infinity];
  const max: V3 = [-Infinity, -Infinity, -Infinity];
  for (const p of pts) for (let i = 0; i < 3; i++) (min[i] = Math.min(min[i]!, p[i]!)), (max[i] = Math.max(max[i]!, p[i]!));
  return { min, max };
};
/** 摆好姿势的整只（含手臂、触须、肋骨片）的轴对齐包围盒（世界）：查穿墙、插进地里用这个。pose 不给按 props 现算（不含原版关键帧动画） */
export const wardenBounds = (f: WardenPlacement, pose?: MutablePose, parts: readonly WardenPartName[] = WARDEN_PART_NAMES): Aabb => {
  const mats = wardenPartMatrices(f, pose);
  return aabbOf(parts.flatMap((p) => cornersOf(mats, p)));
};
/** 站直时身子、头、腿的高（像素→格）：脚底 0 到头顶 50 像素 */
const REST_CORE_HEIGHT = 50 / 16;
/**
 * 碰撞箱（原版实体那种：底面中心、宽、高；宽固定 0.9）：站直 = 脚底上 0.9×2.9（原版 sized(0.9, 2.9)）。
 * 跟着姿势变：底 = 身子、头、腿这几块（不算手臂、触须）摆好后的最低点，高 = 2.9 × 这几块的总高 ÷ 站直时的总高，底面中心 = 这几块的水平中心。
 * 所以弓身、下蹲时变矮、往前挪，跳在空中跟着抬高，手臂举过头不算。
 */
export type WardenBox = { base: V3; width: number; height: number; min: V3; max: V3 };
export const wardenBox = (f: WardenPlacement, pose?: MutablePose): WardenBox => {
  const core = wardenBounds(f, pose, CORE_PARTS);
  const height = 2.9 * ((core.max[2] - core.min[2]) / REST_CORE_HEIGHT);
  const cx = (core.min[0] + core.max[0]) / 2;
  const cy = (core.min[1] + core.max[1]) / 2;
  const w = 0.9;
  return { base: [cx, cy, core.min[2]], width: w, height, min: [cx - w / 2, cy - w / 2, core.min[2]], max: [cx + w / 2, cy + w / 2, core.min[2] + height] };
};
