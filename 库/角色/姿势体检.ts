// 姿势体检（用户 12-05：「方块人的肢体动作还是需要好好优化一下，需要在各种肢体动作上都显得比较自然，接近现实里面人类的样子」，照碰撞体检那样一键排查）：
// 按正片帧逐人查 FigurePose：关节超出真人活动度、肘膝反关节、看着怪的组合（空中坐姿、半空跪、团身没收腹、深蹲上身直、腾空直腿、两腿两臂对称得像假人）、
// 四肢插进身子、头和别的肢体，关节一帧突跳、一闪而过，着地时脚滑，站定时重心出了脚。帧、人、镜头、地面由作品的体检表给（作品根下名叫 姿势体检.ts 的文件），`anim verify pose` 跑。
// 只给验收用：渲染代码不 import 本文件，改它不动段指纹。各节方盒、关节点照 骨架.tsx 的 Figure 那串变换算（纯算术，同 着地.ts）。
// 骨架没有脚踝、躯干是一整块：脊柱前屈只能算进髋（髋屈的限多给一点），侧弯、肩胛、手腕、肱骨旋转不查；竖向压缩（squash）只进世界坐标，穿插按没压缩算。
import type { Cam } from '../../engine/core/机位.ts';
import { inFrame, projectPoint, viewOf } from '../../engine/anim/碰撞体检.ts';
import { clamp, deg, mod, rad } from '../../engine/core/数学.ts';
import type { FigurePose } from './骨架姿势.ts';

type V = [number, number, number];
/** 3×3 转动，行优先 */
type M = readonly number[];

// ---------- 小算术 ----------
const rotX = (a: number): M => {
  const [c, s] = [Math.cos(rad(a)), Math.sin(rad(a))];
  return [1, 0, 0, 0, c, -s, 0, s, c];
};
const rotY = (a: number): M => {
  const [c, s] = [Math.cos(rad(a)), Math.sin(rad(a))];
  return [c, 0, s, 0, 1, 0, -s, 0, c];
};
const rotZ = (a: number): M => {
  const [c, s] = [Math.cos(rad(a)), Math.sin(rad(a))];
  return [c, -s, 0, s, c, 0, 0, 0, 1];
};
const mul = (a: M, b: M): M => {
  const out: number[] = [];
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) out.push(a[r * 3]! * b[c]! + a[r * 3 + 1]! * b[3 + c]! + a[r * 3 + 2]! * b[6 + c]!);
  return out;
};
const app = (m: M, v: readonly number[]): V => [m[0]! * v[0]! + m[1]! * v[1]! + m[2]! * v[2]!, m[3]! * v[0]! + m[4]! * v[1]! + m[5]! * v[2]!, m[6]! * v[0]! + m[7]! * v[1]! + m[8]! * v[2]!];
const add = (a: readonly number[], b: readonly number[]): V => [a[0]! + b[0]!, a[1]! + b[1]!, a[2]! + b[2]!];
const sub = (a: readonly number[], b: readonly number[]): V => [a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!];
const dot = (a: readonly number[], b: readonly number[]) => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;
const cross = (a: readonly number[], b: readonly number[]): V => [a[1]! * b[2]! - a[2]! * b[1]!, a[2]! * b[0]! - a[0]! * b[2]!, a[0]! * b[1]! - a[1]! * b[0]!];
const norm = (a: readonly number[]): V => {
  const n = Math.hypot(a[0]!, a[1]!, a[2]!) || 1;
  return [a[0]! / n, a[1]! / n, a[2]! / n];
};
const column = (m: M, i: number): V => [m[i]!, m[3 + i]!, m[6 + i]!];
const I3: M = [1, 0, 0, 0, 1, 0, 0, 0, 1];
/** 角度换到 (−180, 180] */
const wrap = (a: number) => 180 - mod(180 - a, 360);
/** 一节肢体的方向（沿本节 −Z，就是从关节往手脚去）在这个竖直面里离竖直往下转了多少度（往前为正） */
const sagittal = (d: readonly number[]) => deg(Math.atan2(d[1]!, -d[2]!));

// ---------- 骨架：照 骨架.tsx 的 Figure（像素，原点在髋，即骨架以它为轴前倾的那一点、脚底以上 12 像素；还没前倾、没压缩、没转身） ----------
type Bone = { o: V; m: M };
const child = (p: Bone, offset: V, r: M): Bone => ({ o: add(p.o, app(p.m, offset)), m: mul(p.m, r) });
export type BoneName = '身子' | '头' | '右大腿' | '右小腿' | '左大腿' | '左小腿' | '右上臂' | '右前臂' | '左上臂' | '左前臂';
/** 各节的方盒（本节坐标，像素）：头 8 宽，身子 8 宽、厚 torsoD，肢体 4×4；上臂从肩上 2 像素到肘，前臂从肘往下 6（同 着地.ts、碰撞体检表） */
const boxOf = (name: BoneName, body: PoseBody): [V, V] => {
  if (name === '身子') return [[-4, -body.torsoD / 2, 0], [4, body.torsoD / 2, 12]];
  if (name === '头') return [[-4, -4, 0], [4, 4, body.headH]];
  if (name.endsWith('上臂')) return [[-2, -2, -4], [2, 2, 2]];
  return [[-2, -2, -6], [2, 2, 0]];
};
/** 身上的一节在本节坐标里的局部转动（相对它挂的那一节）：算活动度用 */
type Skeleton = { bones: Record<BoneName, Bone>; local: { hipR: M; hipL: M; shoulderR: M; shoulderL: M } };
export const skeletonOf = (p: FigurePose): Skeleton => {
  const pelvis: Bone = { o: [0, 0, 0], m: I3 };
  const chest: Bone = { o: [0, 0, 0], m: rotZ(p.twist ?? 0) };
  const hipR = mul(rotZ(-(p.legRYaw ?? 0)), mul(rotY(p.legRRoll ?? 0), rotX(p.legR)));
  const hipL = mul(rotZ(p.legLYaw ?? 0), mul(rotY(-(p.legLRoll ?? 0)), rotX(p.legL)));
  const shoulderR = mul(rotZ(p.armRYaw ?? 0), mul(rotY(p.armRRoll), rotX(p.armR)));
  const shoulderL = mul(rotZ(p.armLYaw ?? 0), mul(rotY(-p.armLRoll), rotX(p.armL)));
  const thighR = child(pelvis, [2, 0, 0], hipR), thighL = child(pelvis, [-2, 0, 0], hipL);
  const upperR = child(chest, [6, 0, 10], shoulderR), upperL = child(chest, [-6, 0, 10], shoulderL);
  return {
    bones: {
      '身子': chest,
      '头': child(chest, [0, 0, 12], mul(rotZ(p.headYaw), rotX(p.headPitch))),
      '右大腿': thighR,
      '右小腿': child(thighR, [0, 0, -6], rotX(-(p.kneeR ?? 0))),
      '左大腿': thighL,
      '左小腿': child(thighL, [0, 0, -6], rotX(-(p.kneeL ?? 0))),
      '右上臂': upperR,
      '右前臂': child(upperR, [0, 0, -4], rotX(p.elbowR ?? 0)),
      '左上臂': upperL,
      '左前臂': child(upperL, [0, 0, -4], rotX(p.elbowL ?? 0)),
    },
    local: { hipR, hipL, shoulderR, shoulderL },
  };
};
const boneNames = ['身子', '头', '右大腿', '右小腿', '左大腿', '左小腿', '右上臂', '右前臂', '左上臂', '左前臂'] as const satisfies readonly BoneName[];

/** 骨架.tsx 的髋高（像素）：ground 1 时伸得更低的那条腿脚底贴地 */
const hipHeightPx = (p: FigurePose) => {
  const reach = (a: number, knee: number) => 6 * Math.cos(rad(a + p.pitch)) + 6 * Math.cos(rad(a + p.pitch - knee));
  const grounded = Math.max(3, reach(p.legR, p.kneeR ?? 0), reach(p.legL, p.kneeL ?? 0));
  return 12 + (p.ground ?? 1) * (grounded - 12);
};
/** 髋坐标（像素）→ 世界（格）：同 骨架.tsx hipMatrix 那串（竖向压缩、以髋为轴前倾、抬到髋高、身高缩放、转身、放到 loc） */
const worldOf = (p: FigurePose, body: PoseBody) => {
  const k = body.height / 32;
  const tilt = rotX(p.pitch);
  const turn = rotZ(p.yaw ?? 0);
  const hip = hipHeightPx(p) * p.squash;
  return (q: readonly number[]): V => {
    const t = app(tilt, [q[0]!, q[1]!, q[2]! * p.squash]);
    const r = app(turn, [t[0] * k, t[1] * k, (t[2] + hip) * k]);
    return [p.loc[0]! + r[0], p.loc[1]! + r[1], p.loc[2]! + r[2]];
  };
};
/** 一节上一点（本节坐标，像素）在世界里的位置（格）：测试拿它和 着地.ts 的 pointAt 对 */
export const worldPoint = (p: FigurePose, body: PoseBody, bone: BoneName, local: readonly number[]): V => {
  const b = skeletonOf(p).bones[bone];
  return worldOf(p, body)(add(b.o, app(b.m, local)));
};
const corners = (lo: V, hi: V): V[] => [0, 1, 2, 3, 4, 5, 6, 7].map((n) => [n & 1 ? hi[0] : lo[0], n & 2 ? hi[1] : lo[1], n & 4 ? hi[2] : lo[2]]);

// ---------- 体检表给的 ----------
/** 身高（格）、头高（像素，村民头 10）、身子厚（像素，长袍 6） */
export type PoseBody = { height: number; headH: number; torsoD: number };
export type PoseContact = 'feet' | 'body' | 'air';
export type PoseActor = {
  who: string;
  pose: FigurePose;
  body: PoseBody;
  /** 这一刻怎么着地：feet 脚撑地（站、跑的撑地相）、body 身上别处贴地（跪、滚、躺、撑地）、air 腾空。不给：有 groundAt 按身上最低处离地多高算，没有按 ground 猜 */
  contact?: PoseContact;
  /** 这一点（场景坐标）往下的地面多高；给了才查脚滑、重心 */
  groundAt?: (x: number, y: number, fromZ: number) => number | null;
  /** 有意贴地滑的那几帧（急刹铲地、挨打铲地）：不查脚滑 */
  sliding?: boolean;
};
export type PoseFrame = { frame: number; shot: string; cam: Cam; actors: readonly PoseActor[] };
export type PoseSegment = { key: string; sec: number; frames: number; sample: (frame: number) => PoseFrame };
export type PoseProfile = { name: string; fps: number; aspect: number; segments: readonly PoseSegment[]; notes?: readonly string[] };

export type PoseFindingKind = '超出活动度' | '反关节' | '空中坐姿' | '半空跪' | '团身没收腹' | '深蹲上身直' | '腾空直腿' | '两腿对称' | '两臂对称' | '肢体穿身' | '关节突跳' | '一闪而过' | '脚滑' | '重心出脚';
export const poseFindingKinds: readonly PoseFindingKind[] = ['超出活动度', '反关节', '空中坐姿', '半空跪', '团身没收腹', '深蹲上身直', '腾空直腿', '两腿对称', '两臂对称', '肢体穿身', '关节突跳', '一闪而过', '脚滑', '重心出脚'];
export type PoseFinding = {
  kind: PoseFindingKind;
  level: '问题' | '提示';
  who: string;
  /** 哪个关节、哪两节、哪只脚 */
  joint: string;
  /** 最坏那一帧在哪一镜；这一条跨了几镜 */
  shot: string;
  shots: string[];
  /** 段内帧（两头都含）、最坏那一帧、最坏的值 */
  first: number;
  last: number;
  worstFrame: number;
  worst: number;
  unit: '°' | '像素' | '格' | '格/秒' | '°/帧';
  /** 出问题的帧数（隔开不超过 2 帧的并成一条） */
  frames: number;
  /** 其中这个关节（那一节肢体）在画面里的帧数、这个人在画面上最高占画面高的几成、看得见的分（看得见那几帧的画面占比加起来） */
  seen: number;
  share: number;
  weight: number;
  /** 最坏那一帧的关节值（FigurePose 的字段），为什么怪 */
  values: string;
  why: string;
};
/**
 * 排序用的分：在画面上最大占几成 × 在画里几帧（封顶 20 帧，一下子的事按 8 帧算）× 这种毛病有多扎眼。扎眼的数是 Agent 定的：
 * 坐在空中、跪在半空、反关节一眼就假（3），团身没收腹、真人做不到的角度、一帧跳过去、一闪而过（2），穿身按插进去多深（每像素 1），别的 1 以下
 */
export const scoreOf = (f: Pick<PoseFinding, 'kind' | 'level' | 'seen' | 'share' | 'worst'>) => {
  const severity: Record<PoseFindingKind, number> = { '空中坐姿': 3, '半空跪': 3, '反关节': 3, '团身没收腹': 2, '超出活动度': 1, '关节突跳': 1, '一闪而过': 2, '肢体穿身': 1, '脚滑': 1, '重心出脚': 1, '深蹲上身直': 0.7, '腾空直腿': 0.7, '两腿对称': 0.5, '两臂对称': 0.5 };
  const level = f.level === '问题' ? 1 : 0.4;
  const kindFactor = f.kind === '肢体穿身' ? clamp(f.worst / 2, 0.5, 3) : (f.kind === '超出活动度' || f.kind === '关节突跳') && f.level === '问题' ? 2 : severity[f.kind];
  // 在画里的帧数到 20 帧（1/3 秒）就封顶：一处毛病看清楚了就是看清楚了，拖得长的不该压过一眼就假的
  const seen = f.share * (eventKinds.has(f.kind) ? 8 : Math.min(20, f.seen));
  return kindFactor * level * seen;
};
/** 一下子的事（突跳、一闪而过、脚滑）本来就只有一两帧：在画里 1 帧就算 */
export const eventKinds: ReadonlySet<PoseFindingKind> = new Set(['关节突跳', '一闪而过', '脚滑']);
/** 看得见：在画里 3 帧以上（一下子的事 1 帧）、占画面高 6% 以上（同碰撞体检的主体太小） */
export const isVisible = (f: Pick<PoseFinding, 'kind' | 'seen' | 'share'>) => f.seen >= (eventKinds.has(f.kind) ? 1 : 3) && f.share >= 0.06;

// ---------- 活动度 ----------
// 数照 AAOS《Joint Motion: Method of Measuring and Recording》（1965）的正常活动度表；软限过了记提示（少见、要练过），硬限过了记问题（真人做不到）。
// 骨架的躯干是一整块：髋屈里带了腰椎前屈，所以髋屈的限比 AAOS 的 120° 宽；颈的软限照成人常见的到 55～70°（AAOS 写 45°）。
type Limit = { joint: string; soft: number; hard: number; why: string };
const limits = {
  hipFlex: { joint: '髋屈', soft: 125, hard: 140, why: '真人髋屈 0～120°（AAOS），骨架躯干一整块、腰椎前屈也算在里面，过 140° 大腿就压进肚子了' },
  hipExt: { joint: '髋伸', soft: 30, hard: 45, why: '真人髋伸 0～30°（AAOS），腿往后再甩要靠骨盆前倾、上身前倾带' },
  hipAbd: { joint: '髋外展', soft: 45, hard: 70, why: '真人髋外展 0～45°（AAOS），练过的侧踢到 70～90° 要连骨盆一起倾' },
  hipAdd: { joint: '髋内收', soft: 30, hard: 45, why: '真人髋内收 0～30°（AAOS），再收大腿就交叉进另一条腿' },
  hipRot: { joint: '髋旋', soft: 45, hard: 65, why: '真人髋内旋、外旋各 0～45°（AAOS），再转要连骨盆、脚一起转' },
  knee: { joint: '膝屈', soft: 115, hard: 140, why: '真人膝屈 0～135°（AAOS），全蹲被动压到 150° 上下（小腿肚贴大腿）；方块腿过 110～115° 小腿就埋进大腿（docs/方块人姿势.md）；关键姿势不过 115°、115～140° 只许一闪而过、过 140° 真人做不到（人体姿势调研-20261205.md）' },
  shoulderFlex: { joint: '肩前屈过头', soft: 185, hard: 200, why: '真人肩前屈 0～180°（AAOS），胳膊到头顶正上方就到头了，再往后要靠腰后弓' },
  shoulderExt: { joint: '肩后伸', soft: 60, hard: 75, why: '真人肩后伸 0～60°（AAOS）；平举往身后张最多 45°（水平外展），也算在这里' },
  shoulderHAdd: { joint: '肩水平内收', soft: 140, hard: 155, why: '真人胳膊平举往对侧收最多 135° 上下（AAOS 水平内收，从侧平举量），再收大臂就插进胸口' },
  elbow: { joint: '肘屈', soft: 115, hard: 150, why: '真人肘屈 0～150°（AAOS）；方块胳膊过 110～115° 前臂就埋进上臂（docs/方块人姿势.md、人体姿势调研-20261205.md），过 115° 记提示' },
  twist: { joint: '脊柱扭转', soft: 35, hard: 55, why: '真人胸腰椎扭转 0～45°（AAOS）；常态不过 35°、起刀那一下短暂不过 55°，多出来的转身交给整体 yaw（人体姿势调研-20261205.md）' },
  neckExt: { joint: '颈后伸', soft: 55, hard: 70, why: '真人仰头 0～45°（AAOS），成人多到 55～70°' },
  neckFlex: { joint: '颈前屈', soft: 50, hard: 65, why: '真人低头 0～45°（AAOS），下巴贴胸就到头了' },
  neckRot: { joint: '颈转', soft: 70, hard: 85, why: '真人转头 0～60°（AAOS），成人多到 70～80°；再转要连胸一起拧' },
} satisfies Record<string, Limit>;
/** 反关节：肘、膝往反方向折（过伸），真人 0～5°（超过 10° 就是伤） */
const HYPER = { soft: 5, hard: 10 };

type RangeHit = { kind: '超出活动度' | '反关节'; joint: string; value: number; level: '问题' | '提示'; why: string; bone: BoneName };
const over = (l: Limit, value: number, side: string, bone: BoneName): RangeHit | null =>
  value > l.soft ? { kind: '超出活动度', joint: `${side}${l.joint}`, value, level: value > l.hard ? '问题' : '提示', why: l.why, bone } : null;

/** 肢体在挂它那一节里的方向（本节 −Z）：外侧为 +x（左边的镜像过来）、前 +y、上 +z */
const limbDir = (local: M, side: 1 | -1): V => {
  const d = app(local, [0, 0, -1]);
  return [d[0] * side, d[1], d[2]];
};
/** 绕自己的轴拧了多少（swing-twist 分解：先按最短的弧把 −Z 转到这个方向，剩下绕这个方向的那一下）；方向朝正上方附近量不准，给 null */
const axialTwist = (local: M): number | null => {
  const d = app(local, [0, 0, -1]);
  const swingAngle = Math.acos(clamp(-d[2], -1, 1));
  if (swingAngle > rad(170)) return null;
  const axis = cross([0, 0, -1], d);
  const len = Math.hypot(axis[0], axis[1], axis[2]);
  let h0: V = [1, 0, 0];
  if (len > 1e-9) {
    const u = norm(axis);
    const [c, s] = [Math.cos(swingAngle), Math.sin(swingAngle)];
    const x: V = [1, 0, 0];
    // Rodrigues：x 绕 u 转 swingAngle
    const ux = cross(u, x);
    h0 = add(add([x[0] * c, x[1] * c, x[2] * c], [ux[0] * s, ux[1] * s, ux[2] * s]), u.map((v) => v * dot(u, x) * (1 - c)));
  }
  const h = column(local, 0);
  return deg(Math.atan2(dot(d, cross(h0, h)), dot(h0, h)));
};

const rangeHits = (p: FigurePose, sk: Skeleton): RangeHit[] => {
  const out: (RangeHit | null)[] = [];
  for (const [side, s, local, knee, bone] of [['右', 1, sk.local.hipR, p.kneeR ?? 0, '右大腿'], ['左', -1, sk.local.hipL, p.kneeL ?? 0, '左大腿']] as const) {
    const d = limbDir(local, s);
    if (Math.hypot(d[1], d[2]) > 0.35) {
      let flex = sagittal(d);
      // 朝上又朝后（过了头顶往后）：算成髋屈过 180°
      if (flex < -90 && d[2] > 0) flex += 360;
      out.push(flex >= 0 ? over(limits.hipFlex, flex, side, bone) : over(limits.hipExt, -flex, side, bone));
    }
    const abd = deg(Math.asin(clamp(d[0], -1, 1)));
    out.push(abd >= 0 ? over(limits.hipAbd, abd, side, bone) : over(limits.hipAdd, -abd, side, bone));
    const rot = axialTwist(local);
    if (rot !== null) out.push(over(limits.hipRot, Math.abs(rot), side, bone));
    const shin = side === '右' ? '右小腿' : '左小腿';
    out.push(over(limits.knee, knee, side, shin));
    if (-knee > HYPER.soft) out.push({ kind: '反关节', joint: `${side}膝过伸`, value: -knee, level: -knee > HYPER.hard ? '问题' : '提示', why: '膝往前反折：真人膝过伸 0～5°，再多就是伤', bone: shin });
  }
  for (const [side, s, local, elbow, bone, fore] of [['右', 1, sk.local.shoulderR, p.elbowR ?? 0, '右上臂', '右前臂'], ['左', -1, sk.local.shoulderL, p.elbowL ?? 0, '左上臂', '左前臂']] as const) {
    const d = limbDir(local, s);
    // 不是侧平举那一带（往前后的分量够）：按竖直面量前屈后伸；朝上又朝后的算前屈过 180°
    if (Math.hypot(d[1], d[2]) > 0.6) {
      const flex = sagittal(d);
      if (flex < -60 && d[2] > 0.2) out.push(over(limits.shoulderFlex, flex + 360, side, bone));
      else if (flex < 0) out.push(over(limits.shoulderExt, -flex, side, bone));
    }
    // 差不多平举：横着往对侧收了多少（从侧平举量：0 侧平举、90 正前、180 横到对侧）
    const elevation = deg(Math.acos(clamp(-d[2], -1, 1)));
    if (elevation >= 50 && elevation <= 130) {
      const plane = deg(Math.atan2(d[1], d[0]));
      if (plane > 90) out.push(over(limits.shoulderHAdd, plane, side, bone));
      else if (plane < -120) out.push(over(limits.shoulderHAdd, plane + 360, side, bone));
    }
    out.push(over(limits.elbow, elbow, side, fore));
    if (-elbow > HYPER.soft) out.push({ kind: '反关节', joint: `${side}肘过伸`, value: -elbow, level: -elbow > HYPER.hard ? '问题' : '提示', why: '肘往后反折：真人肘过伸 0～5°，再多就是伤', bone: fore });
  }
  out.push(over(limits.twist, Math.abs(p.twist ?? 0), '', '身子'));
  out.push(p.headPitch >= 0 ? over(limits.neckExt, p.headPitch, '', '头') : over(limits.neckFlex, -p.headPitch, '', '头'));
  out.push(over(limits.neckRot, Math.abs(p.headYaw), '', '头'));
  return out.filter((x): x is RangeHit => !!x);
};

// ---------- 穿插：两节方盒（OBB）用分离轴求插进去多深（像素） ----------
type Obb = { c: V; ax: [V, V, V]; h: V };
const obbOf = (b: Bone, lo: V, hi: V): Obb => {
  const mid: V = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2];
  return { c: add(b.o, app(b.m, mid)), ax: [column(b.m, 0), column(b.m, 1), column(b.m, 2)], h: [(hi[0] - lo[0]) / 2, (hi[1] - lo[1]) / 2, (hi[2] - lo[2]) / 2] };
};
/** 两个方盒沿各分离轴的重叠取最小（没碰上 0） */
export const obbPenetration = (a: Obb, b: Obb): number => {
  const axes: V[] = [...a.ax, ...b.ax];
  for (const x of a.ax) for (const y of b.ax) {
    const c = cross(x, y);
    if (Math.hypot(c[0], c[1], c[2]) > 1e-6) axes.push(norm(c));
  }
  const d = sub(b.c, a.c);
  let least = Infinity;
  for (const n of axes) {
    const ra = a.h.reduce((s, h, i) => s + h * Math.abs(dot(a.ax[i]!, n)), 0);
    const rb = b.h.reduce((s, h, i) => s + h * Math.abs(dot(b.ax[i]!, n)), 0);
    const gap = ra + rb - Math.abs(dot(d, n));
    if (gap <= 0) return 0;
    least = Math.min(least, gap);
  }
  return least;
};
// 要查的两两：挨着的（肩、髋）只拿远端那半截比（关节处本来就贴着），同一条胳膊、腿的上下两节不比（弯折那边管内侧）
type Pair = { a: BoneName; b: BoneName; distal?: true };
const pairs: Pair[] = [
  ...(['右前臂', '左前臂', '右小腿', '左小腿'] as const).map((a) => ({ a, b: '身子' as const })),
  ...(['右上臂', '左上臂', '右大腿', '左大腿'] as const).map((a) => ({ a, b: '身子' as const, distal: true as const })),
  ...(['右上臂', '右前臂', '左上臂', '左前臂', '右大腿', '右小腿', '左大腿', '左小腿'] as const).map((a) => ({ a, b: '头' as const })),
  { a: '右前臂', b: '左前臂' }, { a: '右前臂', b: '左上臂' }, { a: '左前臂', b: '右上臂' }, { a: '右上臂', b: '左上臂' },
  ...(['右上臂', '右前臂', '左上臂', '左前臂'] as const).flatMap((a) => (['右大腿', '右小腿', '左大腿', '左小腿'] as const).map((b) => ({ a, b }))),
  { a: '右大腿', b: '左大腿' }, { a: '右小腿', b: '左小腿' }, { a: '右大腿', b: '左小腿' }, { a: '左大腿', b: '右小腿' },
];
/** 穿插记多深才报（像素）：1 像素以内是贴着；2 像素以上记问题 */
const CLIP = { soft: 1, hard: 2 };
const distalBox = (name: BoneName, body: PoseBody): [V, V] => {
  const [lo, hi] = boxOf(name, body);
  return name.endsWith('上臂') ? [[lo[0], lo[1], -4], [hi[0], hi[1], -1.5]] : [[lo[0], lo[1], -6], [hi[0], hi[1], -3]];
};
const clipHits = (sk: Skeleton, body: PoseBody) =>
  pairs.flatMap(({ a, b, distal }) => {
    const [la, ha] = distal ? distalBox(a, body) : boxOf(a, body);
    const [lb, hb] = boxOf(b, body);
    const depth = obbPenetration(obbOf(sk.bones[a], la, ha), obbOf(sk.bones[b], lb, hb));
    return depth > CLIP.soft ? [{ a, b, depth }] : [];
  });

// ---------- 一个人这一帧的样子 ----------
type Sample = {
  who: string;
  pose: FigurePose;
  sk: Skeleton;
  contact: PoseContact;
  /** 世界里：各节的角（看画里不画里）、脚底（右、左）、重心、贴地的点 */
  corners: Record<BoneName, V[]>;
  soles: [V, V];
  com: V;
  groundAt?: PoseActor['groundAt'];
  sliding: boolean;
  /** 上身离竖直多少度（负 = 往前倾）、大腿、小腿在身子的竖直面里离竖直往下多少度（往前为正） */
  tilt: number;
  thigh: [number, number];
  shin: [number, number];
  /** 这一帧这一节在不在画面里、这个人在画面上占画面高几成 */
  inView: Record<BoneName, boolean>;
  share: number;
};
// 各节质量占全身的比例（Winter《Biomechanics and Motor Control of Human Movement》第 4 版表 4.1，Dempster 的数）：头颈 8.1%、躯干 49.7%、上臂 2.8%、前臂连手 2.2%、大腿 10%、小腿连脚 6.1%
const MASS: Record<BoneName, number> = { '身子': 0.497, '头': 0.081, '右上臂': 0.028, '左上臂': 0.028, '右前臂': 0.022, '左前臂': 0.022, '右大腿': 0.1, '左大腿': 0.1, '右小腿': 0.061, '左小腿': 0.061 };
/** 身上最低处离地面这么近以内算着地（格） */
const TOUCH = 0.12;

const sampleActor = (a: PoseActor, view: ReturnType<typeof viewOf>): Sample => {
  const p = a.pose;
  const sk = skeletonOf(p);
  const W = worldOf(p, a.body);
  const corner = {} as Record<BoneName, V[]>;
  const inView = {} as Record<BoneName, boolean>;
  let [yLo, yHi, any] = [Infinity, -Infinity, false];
  let com: V = [0, 0, 0];
  for (const name of boneNames) {
    const [lo, hi] = boxOf(name, a.body);
    const b = sk.bones[name];
    const cs = corners(lo, hi).map((c) => W(add(b.o, app(b.m, c))));
    corner[name] = cs;
    const q = cs.map((c) => projectPoint(view, c));
    inView[name] = q.some((x) => inFrame(x));
    for (const x of q) {
      if (!x) continue;
      any = true;
      yLo = Math.min(yLo, x[1]);
      yHi = Math.max(yHi, x[1]);
    }
    const mid = W(add(b.o, app(b.m, [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2])));
    com = add(com, mid.map((v) => v * MASS[name]));
  }
  const share = any && boneNames.some((n) => inView[n]) ? Math.max(0, Math.min(1, yHi) - Math.max(-1, yLo)) / 2 : 0;
  const sole = (n: BoneName) => W(add(sk.bones[n].o, app(sk.bones[n].m, [0, 0, -6])));
  const soles: [V, V] = [sole('右小腿'), sole('左小腿')];
  const tiltM = rotX(p.pitch);
  const worldDir = (n: BoneName) => app(tiltM, app(sk.bones[n].m, [0, 0, -1]));
  // 着地：体检表给了就照它；有地面按身上最低处离地多高（脚底最低算 feet），没有按 ground 猜
  let contact = a.contact;
  if (!contact) {
    if (a.groundAt) {
      // 身上最低的那一角离它底下的地多高；最低的是脚底那一节就算脚撑地
      let lowest = { c: [0, 0, Infinity] as V, foot: false };
      for (const name of boneNames) for (const c of corner[name]) if (c[2] < lowest.c[2]) lowest = { c, foot: name.endsWith('小腿') };
      const g = a.groundAt(lowest.c[0], lowest.c[1], lowest.c[2] + 0.6);
      const gap = g === null ? Infinity : lowest.c[2] - g;
      contact = gap > TOUCH * 1.5 ? 'air' : lowest.foot ? 'feet' : 'body';
    } else contact = (p.ground ?? 1) >= 0.999 ? 'feet' : 'air';
  }
  return {
    who: a.who, pose: p, sk, contact, corners: corner, soles, com, ...(a.groundAt ? { groundAt: a.groundAt } : {}), sliding: !!a.sliding,
    tilt: wrap(p.pitch), thigh: [sagittal(worldDir('右大腿')), sagittal(worldDir('左大腿'))], shin: [sagittal(worldDir('右小腿')), sagittal(worldDir('左小腿'))],
    inView, share,
  };
};

// ---------- 看着怪的组合（这一帧） ----------
type ComboHit = { kind: PoseFindingKind; joint: string; value: number; level: '问题' | '提示'; why: string; bones: BoneName[] };
const comboHits = (s: Sample, rotating: boolean): ComboHit[] => {
  const p = s.pose;
  const out: ComboHit[] = [];
  const knees: [number, number] = [p.kneeR ?? 0, p.kneeL ?? 0];
  const legs: BoneName[] = ['右大腿', '右小腿', '左大腿', '左小腿'];
  const upright = (lim: number) => !rotating && Math.abs(s.tilt) <= lim;
  if (s.contact === 'air') {
    // 髋屈过 105° 是膝收到胸前（团身），不是坐
    if (upright(30) && [p.legR, p.legL].every((h) => h <= 105) && s.thigh.every((t) => t >= 25 && t <= 110) && knees.every((k) => k >= 55) && s.shin.every((t) => t >= -85 && t <= 20))
      out.push({ kind: '空中坐姿', joint: '两腿', value: Math.min(...s.thigh), level: '问题', bones: legs, why: '上身直着、两条大腿都往前抬、小腿往下垂：像坐在空中一把看不见的椅子上。真人腾空要么团身（上身往前卷、膝贴胸），要么一腿伸直一腿收（旋风腿、旋子那样身子放平、两腿剪开）' });
    if (upright(35) && s.thigh.every((t) => Math.abs(t) <= 25) && knees.every((k) => k >= 70) && s.shin.every((t) => t <= -55))
      out.push({ kind: '半空跪', joint: '两腿', value: Math.min(...knees), level: '问题', bones: legs, why: '大腿竖着、两条小腿往后折平：像跪在半空。真人跳起来小腿往后收时大腿也往前抬，或者一前一后' });
    const hipFlex = [p.legR, p.legL];
    if (!rotating && hipFlex.every((h) => h >= 95) && knees.every((k) => k >= 100) && s.tilt >= -12)
      out.push({ kind: '团身没收腹', joint: '上身', value: s.tilt, level: s.tilt >= 0 ? '问题' : '提示', bones: ['身子', ...legs], why: '两膝收到胸前、上身却直着（往后仰更怪）：真人团身要收腹，上身往前卷去够膝，低头' });
    if (knees.every((k) => k < 12) && s.thigh.every((t) => Math.abs(t) < 20))
      out.push({ kind: '腾空直腿', joint: '两腿', value: Math.max(...knees), level: '提示', bones: legs, why: '腾空时两腿笔直往下并着，像根棍子：真人跳起来膝会弯，落地前才伸腿' });
  }
  if (s.contact === 'feet' && knees.every((k) => k >= 95) && [p.legR, p.legL].every((h) => h >= 70) && s.tilt > -20)
    out.push({ kind: '深蹲上身直', joint: '上身', value: s.tilt, level: '提示', bones: ['身子', ...legs], why: '蹲得这么深上身还直着：真人深蹲上身往前倾 30～45°，重心才落在脚上，不然要往后坐倒' });
  const legsBent = Math.max(p.legR, p.legL) > 20 || Math.max(...knees) > 30;
  if (legsBent && Math.abs(p.legR - p.legL) < 5 && Math.abs(knees[0] - knees[1]) < 6 && Math.abs((p.legRRoll ?? 0) - (p.legLRoll ?? 0)) < 5 && Math.abs((p.legRYaw ?? 0) - (p.legLYaw ?? 0)) < 5)
    out.push({ kind: '两腿对称', joint: '两腿', value: Math.max(p.legR, p.legL, ...knees), level: '提示', bones: legs, why: '两条腿角度一模一样，像摆好的假人：真人总有一条腿多吃点重心、先动一点' });
  if (Math.max(p.armR, p.armL) > 30 && Math.abs(p.armR - p.armL) < 5 && Math.abs(p.armRRoll - p.armLRoll) < 5 && Math.abs((p.elbowR ?? 0) - (p.elbowL ?? 0)) < 8 && Math.abs((p.armRYaw ?? 0) + (p.armLYaw ?? 0)) < 6)
    out.push({ kind: '两臂对称', joint: '两臂', value: Math.max(p.armR, p.armL), level: '提示', bones: ['右上臂', '右前臂', '左上臂', '左前臂'], why: '两条胳膊一模一样地举着，像摆好的假人：真人两手总有先后、高低' });
  return out;
};

// ---------- 逐帧串起来查：突跳、一闪而过、脚滑、重心 ----------
type Channel = { joint: string; get: (p: FigurePose) => number; step: number; wrapAngle?: true; bone: BoneName };
// 一帧（1/60 秒）里最多转多少度：真人最快的几下（甩鞭腿伸膝、出拳伸肘）峰值 1500～2400°/秒，一帧 25～40°；转身、翻跟头整个人转得快
const channels: Channel[] = [
  { joint: '右髋（legR）', get: (p) => p.legR, step: 40, bone: '右大腿' },
  { joint: '左髋（legL）', get: (p) => p.legL, step: 40, bone: '左大腿' },
  { joint: '右膝', get: (p) => p.kneeR ?? 0, step: 40, bone: '右小腿' },
  { joint: '左膝', get: (p) => p.kneeL ?? 0, step: 40, bone: '左小腿' },
  { joint: '右肩（armR）', get: (p) => p.armR, step: 40, bone: '右上臂' },
  { joint: '左肩（armL）', get: (p) => p.armL, step: 40, bone: '左上臂' },
  { joint: '右肩外展（armRRoll）', get: (p) => p.armRRoll, step: 40, bone: '右上臂' },
  { joint: '左肩外展（armLRoll）', get: (p) => p.armLRoll, step: 40, bone: '左上臂' },
  { joint: '右肩水平（armRYaw）', get: (p) => p.armRYaw ?? 0, step: 45, bone: '右上臂' },
  { joint: '左肩水平（armLYaw）', get: (p) => p.armLYaw ?? 0, step: 45, bone: '左上臂' },
  { joint: '右肘', get: (p) => p.elbowR ?? 0, step: 40, bone: '右前臂' },
  { joint: '左肘', get: (p) => p.elbowL ?? 0, step: 40, bone: '左前臂' },
  { joint: '腰（twist）', get: (p) => p.twist ?? 0, step: 35, bone: '身子' },
  { joint: '头（headPitch）', get: (p) => p.headPitch, step: 35, bone: '头' },
  { joint: '头（headYaw）', get: (p) => p.headYaw, step: 35, bone: '头' },
  { joint: '上身前倾（pitch）', get: (p) => p.pitch, step: 50, wrapAngle: true, bone: '身子' },
  { joint: '转身（yaw）', get: (p) => p.yaw ?? 0, step: 60, wrapAngle: true, bone: '身子' },
];
/** 一闪而过：离开原来的值这么多度（°）、不超过这么多帧就回来 */
const FLASH = { amp: 25, frames: 3 };
/** 脚滑：撑着地的脚每帧挪超过这么多（格）算在滑，一次着地累计滑这么远以上才报；整个人这么快（格/秒）、脚跟着身子一起走的算整个人贴地滑 */
const SLIDE = { perFrame: 0.012, total: 0.1, body: 3 };
/** 重心：站定（重心水平速度不到 1 格/秒、加速度不到 6 格/秒²）时离两脚撑出的那一块多远（格）以上报；问题 0.15 */
const BALANCE = { soft: 0.06, hard: 0.15, speed: 1, accel: 6, frames: 6 };

/** 凸包（xy）；点到凸包的距离（在里面是 0） */
const hull = (pts: readonly (readonly number[])[]): [number, number][] => {
  const ps = [...new Map(pts.map((p) => [`${p[0]!.toFixed(4)},${p[1]!.toFixed(4)}`, [p[0]!, p[1]!] as [number, number]])).values()].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (ps.length < 3) return ps;
  const turn = (o: [number, number], a: [number, number], b: [number, number]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower: [number, number][] = [], upper: [number, number][] = [];
  for (const p of ps) {
    while (lower.length >= 2 && turn(lower[lower.length - 2]!, lower[lower.length - 1]!, p) <= 0) lower.pop();
    lower.push(p);
  }
  for (const p of [...ps].reverse()) {
    while (upper.length >= 2 && turn(upper[upper.length - 2]!, upper[upper.length - 1]!, p) <= 0) upper.pop();
    upper.push(p);
  }
  return [...lower.slice(0, -1), ...upper.slice(0, -1)];
};
const segDist = (p: readonly number[], a: readonly number[], b: readonly number[]) => {
  const [dx, dy] = [b[0]! - a[0]!, b[1]! - a[1]!];
  const t = clamp(((p[0]! - a[0]!) * dx + (p[1]! - a[1]!) * dy) / (dx * dx + dy * dy || 1), 0, 1);
  return Math.hypot(p[0]! - a[0]! - t * dx, p[1]! - a[1]! - t * dy);
};
export const outsideHull = (p: readonly number[], h: readonly (readonly number[])[]): number => {
  if (!h.length) return Infinity;
  if (h.length === 1) return Math.hypot(p[0]! - h[0]![0]!, p[1]! - h[0]![1]!);
  if (h.length === 2) return segDist(p, h[0]!, h[1]!);
  let inside = true, best = Infinity;
  for (let i = 0; i < h.length; i++) {
    const a = h[i]!, b = h[(i + 1) % h.length]!;
    if ((b[0]! - a[0]!) * (p[1]! - a[1]!) - (b[1]! - a[1]!) * (p[0]! - a[0]!) < 0) inside = false;
    best = Math.min(best, segDist(p, a, b));
  }
  return inside ? 0 : best;
};

export type PoseAuditOptions = { fps: number; aspect: number; mergeGap?: number };

/** 一段的帧挨个查，并成一条一条的 */
export const auditPoses = (frames: readonly PoseFrame[], o: PoseAuditOptions): PoseFinding[] => {
  const mergeGap = o.mergeGap ?? 2;
  const findings: PoseFinding[] = [];
  const open = new Map<string, PoseFinding>();
  const note = (kind: PoseFindingKind, who: string, joint: string, frame: number, shot: string, value: number, level: '问题' | '提示', unit: PoseFinding['unit'], why: string, values: string, seen: boolean, share: number) => {
    const key = `${kind}|${who}|${joint}`;
    const prior = open.get(key);
    if (prior && frame - prior.last <= mergeGap + 1) {
      prior.last = frame;
      prior.frames++;
      if (seen) {
        prior.seen++;
        prior.share = Math.max(prior.share, share);
        prior.weight += share;
      }
      if (!prior.shots.includes(shot)) prior.shots.push(shot);
      if (level === '问题') prior.level = '问题';
      if (value > prior.worst) Object.assign(prior, { worst: value, worstFrame: frame, shot, values, why });
      return;
    }
    const f: PoseFinding = { kind, level, who, joint, shot, shots: [shot], first: frame, last: frame, worstFrame: frame, worst: value, unit, frames: 1, seen: seen ? 1 : 0, share: seen ? share : 0, weight: seen ? share : 0, values, why };
    open.set(key, f);
    findings.push(f);
  };
  const series = new Map<string, { frame: number; shot: string; s: Sample }[]>();
  for (const f of frames) {
    const view = viewOf(f.cam, o.aspect);
    for (const a of f.actors) {
      const s = sampleActor(a, view);
      const list = series.get(a.who) ?? series.set(a.who, []).get(a.who)!;
      const prev = list.length && list[list.length - 1]!.frame === f.frame - 1 ? list[list.length - 1]!.s : null;
      // 正翻跟头、转体（前倾一帧变 4° 以上）：身子朝哪一刻一变，按朝向判的几样不查
      const rotating = !!prev && Math.abs(wrap(s.pose.pitch - prev.pose.pitch)) > 4;
      list.push({ frame: f.frame, shot: f.shot, s });
      const seenOf = (bones: readonly BoneName[]) => bones.some((b) => s.inView[b]);
      for (const h of rangeHits(a.pose, s.sk)) note(h.kind, a.who, h.joint, f.frame, f.shot, h.value, h.level, '°', h.why, jointValues(a.pose, h.joint), seenOf([h.bone]), s.share);
      for (const h of comboHits(s, rotating)) note(h.kind, a.who, h.joint, f.frame, f.shot, h.value, h.level, '°', h.why, comboValues(s), seenOf(h.bones), s.share);
      for (const c of clipHits(s.sk, a.body))
        note('肢体穿身', a.who, `${c.a}插进${c.b}`, f.frame, f.shot, c.depth, c.depth > CLIP.hard ? '问题' : '提示', '像素', `${c.a}的方盒插进${c.b} ${c.depth.toFixed(1)} 像素：真人的胳膊腿挡在身子外面，贴上就停`, jointValues(a.pose, c.a), seenOf([c.a, c.b]), s.share);
    }
  }
  for (const [who, list] of series) auditSeries(who, list, note, o.fps);
  // 对称、腾空直腿要撑一会儿才像假人（0.25 秒），重心出脚要撑 BALANCE.frames 帧才会倒；一两帧路过的是动作中间
  const minFrames: Partial<Record<PoseFindingKind, number>> = { '两腿对称': Math.round(o.fps * 0.25), '两臂对称': Math.round(o.fps * 0.25), '腾空直腿': Math.round(o.fps * 0.15), '重心出脚': BALANCE.frames };
  return findings.filter((f) => f.frames >= (minFrames[f.kind] ?? 1)).sort((a, b) => scoreOf(b) - scoreOf(a) || a.first - b.first);
};

type Note = (kind: PoseFindingKind, who: string, joint: string, frame: number, shot: string, value: number, level: '问题' | '提示', unit: PoseFinding['unit'], why: string, values: string, seen: boolean, share: number) => void;
const auditSeries = (who: string, list: readonly { frame: number; shot: string; s: Sample }[], note: Note, fps: number) => {
  // 突跳：只比连着的帧（藏起来的那几帧断开）。一帧变得比前后两帧都快得多（2.5 倍以上、过 30°）是姿势一下跳过去（关键帧接不上、snap 一帧走完八成），记问题；
  //   一连几帧都快过 step 是转得比真人快（疾跑摆腿、甩刀），记提示。切镜那一帧、整个人转身翻跟头记提示
  for (const ch of channels) {
    const deltas = list.map((b, i) => {
      const a = list[i - 1];
      if (!a || b.frame !== a.frame + 1) return null;
      return ch.wrapAngle ? wrap(ch.get(b.s.pose) - ch.get(a.s.pose)) : ch.get(b.s.pose) - ch.get(a.s.pose);
    });
    for (let i = 1; i < list.length; i++) {
      const d = deltas[i];
      if (d === null || d === undefined) continue;
      const [a, b] = [list[i - 1]!, list[i]!];
      const around = Math.max(Math.abs(deltas[i - 1] ?? 0), Math.abs(deltas[i + 1] ?? 0), 4);
      const spike = Math.abs(d) >= 30 && Math.abs(d) >= 2.5 * around;
      if (!spike && Math.abs(d) <= ch.step) continue;
      const cut = a.shot !== b.shot;
      // 整个人转身、翻跟头快是编排的快慢（旋斩一圈 0.2 秒）
      const whole = !!ch.wrapAngle;
      const rate = `${Math.abs(d).toFixed(0)}°（${(Math.abs(d) * fps).toFixed(0)}°/秒）`;
      const why = whole
        ? `整个人一帧转了 ${rate}：比真人转体（花滑最快 2500°/秒上下）还快，是编排的快慢，看着一跳一跳的话考虑拉长或加残影`
        : spike
          ? `一帧转了 ${rate}，前后两帧只转 ${around.toFixed(0)}° 上下：姿势一下跳过去了（关键帧接不上，或 snap 缓动一帧走完八成）${cut ? '；正好在切镜那一帧，看不太出来' : ''}`
          : `一连几帧转得比真人快（这一帧 ${rate}；真人最快的几下一帧 25～40°）：疾跑摆腿、甩刀快一点还行，太快腿脚会糊成一片`;
      note('关节突跳', who, ch.joint, b.frame, b.shot, Math.abs(d), spike && !cut && !whole ? '问题' : '提示', '°/帧', why, `${ch.get(a.s.pose).toFixed(0)} → ${ch.get(b.s.pose).toFixed(0)}`, b.s.inView[ch.bone], b.s.share);
    }
    // 一闪而过：从 base 离开 amp 以上、FLASH.frames 帧以内回到 base 附近（回来的差不到离开的三成）
    for (let i = 1; i < list.length - 1; i++) {
      const base = list[i - 1]!;
      if (list[i]!.frame !== base.frame + 1) continue;
      const v0 = ch.get(base.s.pose);
      const dev = (k: number) => (ch.wrapAngle ? wrap(ch.get(list[k]!.s.pose) - v0) : ch.get(list[k]!.s.pose) - v0);
      const d1 = dev(i);
      if (Math.abs(d1) < FLASH.amp) continue;
      let peak = d1;
      for (let m = 1; m <= FLASH.frames && i + m < list.length; m++) {
        if (list[i + m]!.frame !== base.frame + 1 + m) break;
        const dm = dev(i + m);
        if (Math.sign(dm) === Math.sign(d1) && Math.abs(dm) > Math.abs(peak)) peak = dm;
        if (Math.abs(dm) < Math.abs(peak) * 0.3) {
          const at = list[i]!;
          note('一闪而过', who, ch.joint, at.frame, at.shot, Math.abs(peak), '问题', '°', `${m} 帧里离开 ${Math.abs(peak).toFixed(0)}° 又回来：姿势一闪就没了，看着像抽了一下`, `${v0.toFixed(0)} → ${(v0 + peak).toFixed(0)} → ${ch.get(list[i + m]!.s.pose).toFixed(0)}`, at.s.inView[ch.bone], at.s.share);
          break;
        }
      }
    }
  }
  // 脚滑：撑地的脚（脚底离地 TOUCH 以内、这一帧和上一帧都是）水平挪了多少；一次着地累计
  for (const [fi, name] of [[0, '右脚'], [1, '左脚']] as const) {
    let run: { start: number; end: number; total: number; peak: number; peakFrame: number; shot: string; seen: number; share: number; bodyMoved: number; footMoved: number; frames: number } | null = null;
    const flush = () => {
      if (run && run.total >= SLIDE.total && run.peak >= SLIDE.perFrame) {
        // 整个人贴地滑（脚跟着身子一起走、身子又快）：急刹铲地、挨打铲地是有意的，记提示；站着飘过去（没迈腿）也是这样，所以照样列出来
        const bodySpeed = (run.bodyMoved / run.frames) * fps;
        const together = bodySpeed > SLIDE.body && Math.abs(run.footMoved - run.bodyMoved) < 0.35 * run.bodyMoved;
        const why = together
          ? `脚贴着地跟着身子一起滑了 ${run.total.toFixed(2)} 格（身子 ${bodySpeed.toFixed(1)} 格/秒）：急刹铲地、挨打铲地是有意的就不用管；要是站着飘过去，就是没迈腿`
          : `撑着地的脚一路滑了 ${run.total.toFixed(2)} 格（最快 ${(run.peak * fps).toFixed(1)} 格/秒）：真人脚踩实了不动，身子从脚上面过去`;
        note('脚滑', who, name, run.peakFrame, run.shot, run.peak * fps, !together && run.peak * fps > 3 ? '问题' : '提示', '格/秒', why, `第 ${run.start}～${run.end} 帧`, run.seen > 0, run.share);
      }
      run = null;
    };
    for (let i = 1; i < list.length; i++) {
      const [a, b] = [list[i - 1]!, list[i]!];
      const planted = (s: Sample) => {
        if (s.contact === 'air' || !s.groundAt) return false;
        const sole = s.soles[fi];
        const g = s.groundAt(sole[0], sole[1], sole[2] + 0.6);
        return g !== null && Math.abs(sole[2] - g) <= TOUCH;
      };
      if (b.frame !== a.frame + 1 || b.s.sliding || !planted(a.s) || !planted(b.s)) {
        flush();
        continue;
      }
      const [pa, pb] = [a.s.soles[fi], b.s.soles[fi]];
      const step = Math.hypot(pb[0] - pa[0], pb[1] - pa[1]);
      const bodyStep = Math.hypot(b.s.pose.loc[0]! - a.s.pose.loc[0]!, b.s.pose.loc[1]! - a.s.pose.loc[1]!);
      run ??= { start: b.frame, end: b.frame, total: 0, peak: 0, peakFrame: b.frame, shot: b.shot, seen: 0, share: 0, bodyMoved: 0, footMoved: 0, frames: 0 };
      run.end = b.frame;
      run.total += step;
      run.footMoved += step;
      run.bodyMoved += bodyStep;
      run.frames++;
      if (step > run.peak) Object.assign(run, { peak: step, peakFrame: b.frame, shot: b.shot });
      if (b.s.inView[fi === 0 ? '右小腿' : '左小腿']) {
        run.seen++;
        run.share = Math.max(run.share, b.s.share);
      }
    }
    flush();
  }
  // 重心：站定（前后 3 帧里重心几乎不动）、脚撑地时，重心投到地上落在撑地的那一块外面多远
  const h = 3;
  for (let i = h; i < list.length - h; i++) {
    const [a, m, b] = [list[i - h]!, list[i]!, list[i + h]!];
    if (b.frame - a.frame !== 2 * h || m.s.contact !== 'feet' || !m.s.groundAt) continue;
    const dt = h / fps;
    const v = Math.hypot(b.s.com[0] - a.s.com[0], b.s.com[1] - a.s.com[1]) / (2 * dt);
    const acc = Math.hypot(b.s.com[0] - 2 * m.s.com[0] + a.s.com[0], b.s.com[1] - 2 * m.s.com[1] + a.s.com[1]) / (dt * dt);
    if (v > BALANCE.speed || acc > BALANCE.accel) continue;
    const s = m.s;
    const supports: V[] = [];
    for (const name of boneNames)
      for (const c of s.corners[name]) {
        const g = s.groundAt!(c[0], c[1], c[2] + 0.6);
        if (g !== null && c[2] - g <= TOUCH) supports.push(c);
      }
    if (!supports.length) continue;
    const off = outsideHull(s.com, hull(supports));
    if (off > BALANCE.soft)
      note('重心出脚', who, '重心', m.frame, m.shot, off, off > BALANCE.hard ? '问题' : '提示', '格', `站定时重心落在撑地那一块外面 ${off.toFixed(2)} 格（各节质量照 Winter 表 4.1）：真人这样站会往那边倒，要么挪脚、要么身子往回压`, comboValues(s), boneNames.some((n) => s.inView[n]), s.share);
  }
};

const num = (v: number | undefined) => (v === undefined ? '—' : Number(v.toFixed(0)));
/** 和这个关节有关的 FigurePose 字段，写进报告 */
const jointValues = (p: FigurePose, joint: string): string => {
  const right = joint.startsWith('右'), left = joint.startsWith('左');
  if (joint.includes('髋') || joint.includes('膝') || joint.includes('大腿') || joint.includes('小腿'))
    return right ? `legR ${num(p.legR)}、kneeR ${num(p.kneeR)}、legRRoll ${num(p.legRRoll)}、legRYaw ${num(p.legRYaw)}、pitch ${num(p.pitch)}` : left ? `legL ${num(p.legL)}、kneeL ${num(p.kneeL)}、legLRoll ${num(p.legLRoll)}、legLYaw ${num(p.legLYaw)}、pitch ${num(p.pitch)}` : '';
  if (joint.includes('肩') || joint.includes('肘') || joint.includes('臂'))
    return right ? `armR ${num(p.armR)}、armRRoll ${num(p.armRRoll)}、armRYaw ${num(p.armRYaw)}、elbowR ${num(p.elbowR)}、twist ${num(p.twist)}` : `armL ${num(p.armL)}、armLRoll ${num(p.armLRoll)}、armLYaw ${num(p.armLYaw)}、elbowL ${num(p.elbowL)}、twist ${num(p.twist)}`;
  if (joint.includes('脊柱')) return `twist ${num(p.twist)}、yaw ${num(p.yaw)}`;
  return `headPitch ${num(p.headPitch)}、headYaw ${num(p.headYaw)}、pitch ${num(p.pitch)}、twist ${num(p.twist)}`;
};
const comboValues = (s: Sample): string => {
  const p = s.pose;
  return `上身 ${num(s.tilt)}°、大腿（世界）${num(s.thigh[0])}°/${num(s.thigh[1])}°、小腿 ${num(s.shin[0])}°/${num(s.shin[1])}°；legR ${num(p.legR)}、kneeR ${num(p.kneeR)}、legL ${num(p.legL)}、kneeL ${num(p.kneeL)}、pitch ${num(p.pitch)}`;
};

/** 单个姿势的毛病（活动度、反关节、看着怪的组合、穿身）：给姿势库自查、测试用，不看画面 */
export const poseIssues = (pose: FigurePose, body: PoseBody, contact: PoseContact): { kind: PoseFindingKind; joint: string; value: number; level: '问题' | '提示' }[] => {
  const cam: Cam = { pos: [0, -8, 1], tgt: [0, 0, 1], lens: 24 };
  const s = sampleActor({ who: '', pose: { ...pose, loc: [0, 0, 0] }, body, contact }, viewOf(cam, 16 / 9));
  return [
    ...rangeHits(s.pose, s.sk).map((h) => ({ kind: h.kind, joint: h.joint, value: h.value, level: h.level })),
    ...comboHits(s, false).map((h) => ({ kind: h.kind, joint: h.joint, value: h.value, level: h.level })),
    ...clipHits(s.sk, body).map((c) => ({ kind: '肢体穿身' as const, joint: `${c.a}插进${c.b}`, value: c.depth, level: (c.depth > CLIP.hard ? '问题' : '提示') as '问题' | '提示' })),
  ];
};

export type PoseSegmentAudit = { key: string; sec: number; frames: number; findings: PoseFinding[] };
/** 按体检表逐段采样、查（keys 不给 = 全部段） */
export const auditPoseProfile = (p: PoseProfile, keys?: readonly string[]): PoseSegmentAudit[] =>
  p.segments
    .filter((seg) => !keys?.length || keys.includes(seg.key))
    .map((seg) => ({ key: seg.key, sec: seg.sec, frames: seg.frames, findings: auditPoses(Array.from({ length: seg.frames }, (_, n) => seg.sample(n)), { fps: p.fps, aspect: p.aspect }) }));
