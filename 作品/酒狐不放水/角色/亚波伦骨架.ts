// 亚波伦身上几条要自己算的骨骼（纯数据、纯函数）：两条手臂够到哪、手里的杖朝哪、背后的蛛腿伸到哪。摆招式时写「手在哪、杖朝哪、腿尖在哪」，这里换成骨骼的转角。
// 身体坐标：格，原点在脚底中心，x 往她右手边、y 往前、z 往上；不带走位、朝向和演出系统给的倾斜。
// 模型里是像素，X 往右、Y 往上、正面 −Z，一像素 0.7 / 16 格；骨骼转角照基岩动画的约定（engine/model/基岩模型.tsx 文件头）：矩阵 = Rz(z)·Ry(−y)·Rx(−x)。
// 轴心、静止角度照抄娘化亚波伦的正片模型，亚波伦招式.test.ts 拿真模型核对。
import { axisRotation, mulMat3, mulMat3Vec, type Mat3 } from '@engine/anim/BVH.ts';
import { slerpDir } from '@engine/core/机位.ts';
import { clamp, deg, lerp, lerpV, rad } from '@engine/core/数学.ts';
import type { V3 } from '@engine/core/坐标.ts';
import type { BonePose } from '@engine/model/基岩模型.tsx';
import { vAdd, vAddScaled, vCross, vDot, vLen, vNorm, vRotate, vScale, vSub } from '@库/特效/拔刀剑剑技/共用.ts';

export type Bones = Readonly<Record<string, BonePose>>;
/** 一像素多少格 */
export const pixel = 0.7 / 16;
/** 身体坐标（格）和模型像素互换；方向也能用，只是差个倍数 */
export const toPixel = ([x, y, z]: V3): V3 => [x / pixel, z / pixel, -y / pixel];
export const toBody = ([x, y, z]: V3): V3 => [x * pixel, -z * pixel, y * pixel];

// ── 转角和矩阵 ──
const zero: V3 = [0, 0, 0];
export const transpose = (m: Mat3): Mat3 => [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]];
export const boneMatrix = (rot: readonly number[] = zero, rest: V3 = zero): Mat3 =>
  mulMat3(axisRotation('Z', rest[2] + rot[2]!), mulMat3(axisRotation('Y', -rest[1] - rot[1]!), axisRotation('X', -rest[0] - rot[0]!)));
export const boneRot = (m: Mat3, rest: V3 = zero): V3 => [-deg(Math.atan2(m[7], m[8])) - rest[0], -deg(Math.asin(clamp(-m[6], -1, 1))) - rest[1], deg(Math.atan2(m[3], m[0])) - rest[2]];
/** 两组转角之间走 k：照转动本身走近路插，不逐个分量插，中途不会拐出去 */
export const mixRot = (a: readonly number[], b: readonly number[], k: number, rest: V3 = zero): V3 => {
  const from = boneMatrix(a, rest), step = mulMat3(transpose(from), boneMatrix(b, rest));
  const angle = Math.acos(clamp((step[0] + step[4] + step[8] - 1) / 2, -1, 1));
  if (angle < 1e-6) return [b[0]!, b[1]!, b[2]!];
  let axis: V3 = [step[7] - step[5], step[2] - step[6], step[3] - step[1]];
  if (vLen(axis) < 1e-6) axis = [Math.sqrt(Math.max(0, step[0] + 1)), Math.sqrt(Math.max(0, step[4] + 1)), Math.sqrt(Math.max(0, step[8] + 1))];
  return boneRot(mulMat3(from, turnAbout(vNorm(axis), angle * k)), rest);
};
/** 绕单位轴转 a 弧度 */
const turnAbout = (axis: V3, a: number): Mat3 => { const [x, y, z] = [vRotate([1, 0, 0], axis, a), vRotate([0, 1, 0], axis, a), vRotate([0, 0, 1], axis, a)]; return [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]]; };
/** 三根互相垂直的轴排成的矩阵：u 是主轴，side 只取和 u 垂直的那部分 */
const frame = (along: V3, side: V3): Mat3 => { const u = vNorm(along), w = vNorm(vAddScaled(side, u, -vDot(side, u))), n = vCross(u, w); return [u[0], w[0], n[0], u[1], w[1], n[1], u[2], w[2], n[2]]; };

// ── 上身、手臂、杖 ──
export type Side = 'R' | 'L';
/** 上身、头绕着转的那一点 */
const waist: V3 = [0, 20.65, 0], neck: V3 = [0, 33.05, 0];
const armOf = {
  R: { shoulder: [3.4, 31.025, 0], upper: [0.725, -5.95, 0.025], hand: [-0.08, -5.78, 0.5], rest: [0, 0, 18], bones: ['RightArm', 'RightForeArm'] },
  L: { shoulder: [-3.4, 31.025, 0], upper: [-0.725, -5.95, 0.025], hand: [0.08, -5.78, 0.5], rest: [0, 0, -18], bones: ['LeftArm', 'LeftForeArm'] },
} as const satisfies Record<Side, { shoulder: V3; upper: V3; hand: V3; rest: V3; bones: readonly [string, string] }>;
/** 有自带转角的骨骼，插值要算进去 */
export const restOf: Readonly<Record<string, V3>> = { RightArm: armOf.R.rest, LeftArm: armOf.L.rest };
export const torsoOf = (bones: Bones): Mat3 => boneMatrix(bones.UpBody?.rot);
/** 身体坐标里的一点、一个方向 → 上身自己的像素坐标（上身不转时两边重合） */
const intoTorso = (p: V3, torso: Mat3): V3 => vAdd(waist, mulMat3Vec(transpose(torso), vSub(toPixel(p), waist)));
const outOfTorso = (p: V3, torso: Mat3): V3 => toBody(vAdd(waist, mulMat3Vec(torso, vSub(p, waist))));
export const dirIntoTorso = (d: V3, torso: Mat3): V3 => mulMat3Vec(transpose(torso), toPixel(d));

/** 照脸自己的方向往右、往前、往上 → 身体坐标的方向；face 是脸的朝向（身体坐标） */
export const alongFace = (face: Mat3, d: V3): V3 => toBody(mulMat3Vec(face, toPixel(d)));
/** 脸上一点在身体坐标里哪儿：p 从脖子根量（格） */
export const onFace = (torso: Mat3, face: Mat3, p: V3): V3 => vAdd(outOfTorso(neck, torso), alongFace(face, p));

/** 让一只手的手心够到 target（上身像素坐标），肘往 pole 那边拐。够不到就伸直指着它。twist 是小臂连手绕自己那根轴拧几度 */
const reachIn = (side: Side, target: V3, pole: V3, twist = 0): Record<string, BonePose> => {
  const { shoulder, upper: e, hand, rest, bones } = armOf[side], to = vSub(target, shoulder), roll = axisRotation('Y', twist), h = mulMat3Vec(roll, hand);
  // 肘弯 a 度时手心离肩多远：|e|² + |h|² + 2(e·Rx(a)h)，解出 a
  const b = e[1] * h[1] + e[2] * h[2], c = e[2] * h[1] - e[1] * h[2], want = (vDot(to, to) - vDot(e, e) - vDot(h, h)) / 2 - e[0] * h[0];
  const flex = clamp(deg(Math.atan2(c, b) + Math.acos(clamp(want / Math.hypot(b, c), -1, 1))), 0, 150);
  const local = vAdd(e, mulMat3Vec(axisRotation('X', flex), h));
  return { [bones[0]]: { rot: boneRot(mulMat3(frame(to, pole), transpose(frame(local, e))), rest) }, [bones[1]]: { rot: twist ? boneRot(mulMat3(axisRotation('X', flex), roll)) : [-flex, 0, 0] } };
};
/** 手臂的正解：前臂的朝向、手心（上身像素坐标） */
const handIn = (side: Side, bones: Bones): { fore: Mat3; at: V3 } => {
  const { shoulder, upper, hand, rest, bones: [arm, foreArm] } = armOf[side], up = boneMatrix(bones[arm]?.rot, rest), fore = mulMat3(up, boneMatrix(bones[foreArm]?.rot));
  return { fore, at: vAdd(vAdd(shoulder, mulMat3Vec(up, upper)), mulMat3Vec(fore, hand)) };
};
/** 手是个方块：够到 target 的同时把它的正面拧到朝着 front（和小臂垂直的那部分）。手心不在小臂的轴上，拧了位置会差一点，多来两遍 */
const reachTurned = (side: Side, target: V3, pole: V3, front: V3): Record<string, BonePose> => {
  let twist = 0, arm = reachIn(side, target, pole);
  for (let i = 0; i < 3; i++) { const [x, , z] = mulMat3Vec(transpose(handIn(side, arm).fore), front); arm = reachIn(side, target, pole, (twist += deg(Math.atan2(-x, -z)))); }
  return arm;
};
/** 右手腕怎么转，杖才朝 dir（上身坐标里的方向）。杖和小臂垂直最像攥着，越顺着小臂越像从袖子里长出来 */
const wristFor = (fore: Mat3, dir: V3): V3 => { const d = vNorm(mulMat3Vec(transpose(fore), dir)); return [-deg(Math.asin(clamp(d[1], -1, 1))), -deg(Math.atan2(-d[0], -d[2])), 0]; };
/** 杖全长 1.356 格。握点往杖尾挪 slide（物品空间的格，同 娘化亚波伦.tsx 的 gripOffset）时，手心到杖尖、杖尾各多远 */
export const wandReach = (slide = 0) => ({ tip: 0.7 * (1 + slide), tail: 0.7 * (15 / 16 - slide) });

/** 上身的转角：往前弯、往右拧、往左歪 */
export type Torso = { bend?: number; turn?: number; side?: number };
export type ArmGoal = {
  torso: Mat3;
  /** 手心在哪（身体坐标，格）、肘往哪边拐；front 是手这个方块的正面朝哪，不写就随小臂 */
  at: V3;
  pole: V3;
  front?: V3;
};
export const reachTo = (side: Side, { torso, at, pole, front }: ArmGoal) => { const goal = [side, intoTorso(at, torso), dirIntoTorso(pole, torso)] as const; return front ? reachTurned(...goal, dirIntoTorso(front, torso)) : reachIn(...goal); };
/** 肘往哪边拐，小臂才顺着 fore（从肘往手的方向）伸到 at */
export const poleFor = (side: Side, torso: Mat3, at: V3, fore: V3): V3 => vSub(vAddScaled(at, vNorm(fore), -vLen(armOf[side].hand) * pixel), outOfTorso(armOf[side].shoulder, torso));
/** 右手握着杖，杖尖朝 axis */
export const wristTo = (bones: Bones, axis: V3): Record<string, BonePose> => ({ RightHand: { rot: wristFor(handIn('R', bones).fore, dirIntoTorso(axis, torsoOf(bones))) } });

/** 招式表里几样不是真骨骼、借骨骼表的位置记的数：slide 右手握点往杖尾挪多少；hold 左手也攥着杖：[离右手几格（正 = 往杖尖）, 攥得多紧 0～1, 肘往哪边拐 x、y、z]；limbs 蛛腿各关节；aim 蛛腿对准场景里的一点：[x、y、z, 转几成 0～1, 哪一边（1 右、−1 左、0 两边）]，touch 杖尖、grab 左手同样写法、不分边；hair 头发另外甩多少；carry 杖交给蛛腿拿着：[握点 x、y、z, 杖尖朝哪 x、y、z, 交出去几成]（上身像素坐标）；bare 手染成脸的肤色几成；held、string、arrow、bow 拿弓的（亚波伦拉弓.ts） */
export const slideOf = (bones: Bones) => bones.slide?.pos?.[0] ?? 0;
/** 左手也攥着杖的，两个姿势之间过渡时手不能离开杖：按这一刻杖在哪重新够一次 */
export const keepHold = (bones: Bones): Bones => {
  const [along = 0, grip = 0, ...pole] = bones.hold?.pos ?? [];
  if (grip <= 0) return bones;
  const { fore, at } = handIn('R', bones), axis = vNorm(mulMat3Vec(mulMat3(fore, boneMatrix(bones.RightHand?.rot)), [0, 0, -1]));
  const solved = reachIn('L', vAddScaled(at, axis, along / pixel), dirIntoTorso(pole as V3, torsoOf(bones)));
  if (grip >= 1) return { ...bones, ...solved };
  return { ...bones, ...Object.fromEntries(Object.entries(solved).map(([name, p]) => [name, { rot: mixRot(bones[name]?.rot ?? zero, p.rot!, grip, restOf[name]) }])) };
};
/** 杖不在手里、由蛛腿拿着：握点在哪、杖尖朝哪（身体坐标）。交接时两头之间慢慢过去 */
export const carryAt = (torso: Mat3, grip: V3, axis: V3): Bones => ({ carry: { pos: [...intoTorso(grip, torso), ...vNorm(dirIntoTorso(axis, torso)), 1] } });
export type WandLine = { /** 右手心 */ hand: V3; /** 杖上的握点：在手里就是右手心，蛛腿拿着就是蛛腿捏着的地方 */ grip: V3; /** 杖尖 */ tip: V3; /** 杖尾 */ tail: V3; /** 从杖尾指向杖尖 */ axis: V3; /** 左手心 */ left: V3 };
/** 这一套骨骼下杖和手在哪（身体坐标）。纯模块里定打中点用；画面里要准的用 她的演出.ts 的 wandAt */
export const wandLine = (bones: Bones): WandLine => {
  const torso = torsoOf(bones), { fore, at } = handIn('R', bones), hand = outOfTorso(at, torso), reach = wandReach(slideOf(bones));
  const inHand = vNorm(toBody(mulMat3Vec(torso, mulMat3Vec(mulMat3(fore, boneMatrix(bones.RightHand?.rot)), [0, 0, -1])))), [x, y, z, ax, ay, az, away = 0] = bones.carry?.pos ?? [];
  const grip = away > 0 ? lerpV(hand, outOfTorso([x!, y!, z!], torso), away) : hand, axis = away > 0 ? slerpDir(inHand, vNorm(toBody(mulMat3Vec(torso, [ax!, ay!, az!]))), away) : inHand;
  return { hand, grip, axis, tip: vAddScaled(grip, axis, reach.tip), tail: vAddScaled(grip, axis, -reach.tail), left: outOfTorso(handIn('L', bones).at, torso) };
};

/** 肘这一刻往哪边拐（身体坐标的方向），挪手的时候照着它 */
const poleOf = (side: Side, bones: Bones, torso: Mat3): V3 => {
  const { shoulder, upper, rest, bones: [arm] } = armOf[side], elbow = vAdd(shoulder, mulMat3Vec(boneMatrix(bones[arm]?.rot, rest), upper)), hand = handIn(side, bones).at;
  return vSub(outOfTorso(elbow, torso), outOfTorso(lerpV(shoulder, hand, 0.5), torso));
};
/** 杖尖点到身体坐标里的一点：手顺着杖退回来，够不到就伸直了指着它。weight 是挪几成 */
const touchWith = (bones: Bones, target: V3, weight: number): Bones => {
  const torso = torsoOf(bones), { hand, tip } = wandLine(bones), goal = lerpV(tip, target, weight);
  const arm = { ...bones, ...reachTo('R', { torso, at: vAddScaled(goal, vNorm(vSub(goal, hand)), -wandReach(slideOf(bones)).tip), pole: poleOf('R', bones, torso) }) };
  return { ...arm, ...wristTo(arm, vSub(goal, wandLine(arm).hand)) };
};
/** 左手够到身体坐标里的一点 */
const grabWith = (bones: Bones, target: V3, weight: number): Bones => { const torso = torsoOf(bones); return { ...bones, ...reachTo('L', { torso, at: lerpV(wandLine(bones).left, target, weight), pole: poleOf('L', bones, torso) }) }; };

/** 她在哪、朝哪（演出系统给的脚底位置和朝向） */
export type Place = { loc: readonly number[]; yaw: number };
const leanOf = (bones: Bones) => ({ turn: boneMatrix(bones.MAllBody?.rot), shift: [-(bones.MAllBody?.pos?.[0] ?? 0), bones.MAllBody?.pos?.[1] ?? 0, bones.MAllBody?.pos?.[2] ?? 0] as V3 });
const turnAround = ([x, y, z]: V3, yaw: number): V3 => { const c = Math.cos(rad(yaw)), s = Math.sin(rad(yaw)); return [x * c - y * s, x * s + y * c, z]; };
/** 身体坐标里的一点 → 场景坐标：算上走位、朝向，和整个身子的倾斜 */
export const toScene = (p: V3, bones: Bones, { loc, yaw }: Place): V3 => {
  const { turn, shift } = leanOf(bones), leaned = toBody(vAdd(vAdd(waist, shift), mulMat3Vec(turn, vSub(toPixel(p), waist))));
  return vAdd([loc[0]!, loc[1]!, loc[2]!], turnAround(leaned, yaw));
};
/** 反过来：场景坐标 → 身体坐标 */
export const fromScene = (p: V3, bones: Bones, { loc, yaw }: Place): V3 => {
  const { turn, shift } = leanOf(bones), upright = toPixel(turnAround(vSub(p, [loc[0]!, loc[1]!, loc[2]!]), -yaw));
  return toBody(vAdd(waist, mulMat3Vec(transpose(turn), vSub(vSub(upright, waist), shift))));
};
/** 招式表里对准场景一点的那几样，记成 [x、y、z, 挪几成 0～1]：touch 杖尖、grab 左手 */
const aimAt = (bones: Bones, name: 'touch' | 'grab', place: Place, move: (b: Bones, target: V3, weight: number) => Bones): Bones => {
  const [x, y, z, weight = 0] = bones[name]?.pos ?? [];
  return weight > 0 ? move(bones, fromScene([x!, y!, z!], bones, place), weight) : bones;
};
export const pointArms = (bones: Bones, place: Place): Bones => aimAt(aimAt(bones, 'touch', place, touchWith), 'grab', place, grabWith);
const plumb: V3 = [0, -1, 0];
/** 地面的「往下」在上身坐标里是哪个方向（模型的轴）：胸前的长带照着它垂 */
export const downIn = (bones: Bones): V3 => mulMat3Vec(transpose(mulMat3(leanOf(bones).turn, torsoOf(bones))), plumb);
/** 背后的长发照着地面往下垂，不跟着身子、头翘成板子；往前弯时顺着背，不穿过去。hair 是招式另外给的甩动：[往后扬, 往她右边甩]（度） */
export const hangLoose = (bones: Bones): Record<string, BonePose> => {
  const torso = mulMat3(leanOf(bones).turn, torsoOf(bones)), head = mulMat3(torso, boneMatrix(bones.Head?.rot));
  // 背的方向：腰在肩后面多远，长发的梢就至少往后多远
  const back = mulMat3Vec(torso, plumb), hair = mulMat3Vec(transpose(head), vNorm([0, back[1], Math.max(0, back[2])]));
  const [x, y, z] = boneRot(turnBetween(plumb, hair)), [lift = 0, side = 0] = bones.hair?.pos ?? [];
  return { LongHair: { rot: [x + lift, y, z + side] } };
};
/** 把单位向量 a 转到 b 的最小转动 */
const turnBetween = (a: V3, b: V3): Mat3 => { const axis = vCross(a, b), s = vLen(axis), c = vDot(a, b); return s > 1e-9 ? turnAbout(vScale(axis, 1 / s), Math.atan2(s, c)) : c > 0 ? turnAbout([0, 1, 0], 0) : turnAbout(vNorm(vCross(a, Math.abs(a[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), Math.PI); };

// ── 蛛腿 ──
// 每边一根粗的从背后伸到肩外（根 → knee），再从 knee 岔出三根爪：outer 最长、middle、inner，各两节，一共七节。
// 模型里七节都直接挂在根上、互不带动，要动得自己算每一节搬到哪：这里只记七个关节的位置，换骨骼时每一节照「静止的那条线 → 现在的那条线」转过去、拉长。
export const fingers = ['outer', 'middle', 'inner'] as const;
export type Finger = (typeof fingers)[number];
/** 一边的七个关节（上身像素坐标）：knee，再是 outer、middle、inner 各自的中节和尖 */
type Joints = readonly V3[];
type Hinge = { pivot: V3; rest: V3 };
type Segment = { bones: Record<Side, string>; hinges: readonly Hinge[]; from: number; to: number };
/** 左边那一组照抄模型（X 已换成往右为正），右边镜像。hinges 从根往下写，最后一层是这一节自己 */
const limbRoot: Hinge = { pivot: [-3.8778, 23.90337, 3.37632], rest: [-1.39847, -22.43946, 5.36435] };
const middleWrap: Hinge = { pivot: [-20.34446, 29.83552, 2.62632], rest: [0, 0, -15] }, innerWrap: Hinge = { pivot: [-16.35265, 19.32637, 2.87632], rest: [0, 0, -13] };
const spun = (pivot: V3, z: number): Hinge => ({ pivot, rest: [0, 0, z] });
const segments: readonly Segment[] = [
  { bones: { L: 'bone41', R: 'bone51' }, hinges: [spun(limbRoot.pivot, -50)], from: -1, to: 0 },
  { bones: { L: 'bone40', R: 'bone50' }, hinges: [spun([-23.37605, 31.88589, 3.37632], 15)], from: 0, to: 1 },
  { bones: { L: 'bone39', R: 'bone49' }, hinges: [spun([-37.37437, 27.29371, 3.37632], 42.5)], from: 1, to: 2 },
  { bones: { L: 'bone37', R: 'bone47' }, hinges: [middleWrap, spun(middleWrap.pivot, 48.5)], from: 0, to: 3 },
  { bones: { L: 'bone36', R: 'bone46' }, hinges: [middleWrap, spun(middleWrap.pivot, 78.5)], from: 3, to: 4 },
  { bones: { L: 'bone33', R: 'bone43' }, hinges: [innerWrap, spun([-16.35265, 31.82637, 2.87632], 79)], from: 0, to: 5 },
  { bones: { L: 'bone34', R: 'bone44' }, hinges: [innerWrap, spun(innerWrap.pivot, 91.5)], from: 5, to: 6 },
];
/** 静止时各关节在根骨骼坐标里的位置（像素，左边）：根，再照 Joints 的顺序 */
const restInRoot: readonly V3[] = [[1.08, 0.21, -0.22], [-5, 7.75, -0.26], [-14.36, 5.2, -0.32], [-21.76, -1.63, -0.35], [-10.35, 4, -0.38], [-12.44, -0.6, -0.38], [-7.3, 2.35, -0.38], [-8.09, -1.92, -0.38]];
const flip = ([x, y, z]: V3): V3 => [-x, y, z], flipRot = ([x, y, z]: V3): V3 => [x, -y, -z];
type Placed = { bone: string; rest: V3; /** 父骨骼的朝向、原点 */ frame: Mat3; origin: V3; offset: V3; /** 静止那条线的起点（骨骼坐标）、方向（上身坐标）、长 */ start: V3; dir: V3; length: number; from: number; to: number };
const placeLimb = (side: Side): { root: V3; joints: Joints; segments: readonly Placed[] } => {
  const own = (h: Hinge): Hinge => (side === 'L' ? h : { pivot: flip(h.pivot), rest: flipRot(h.rest) }), root = own(limbRoot), rootFrame = boneMatrix(zero, root.rest);
  const [base, ...joints] = restInRoot.map((p) => vAdd(root.pivot, mulMat3Vec(rootFrame, side === 'L' ? p : flip(p)))) as [V3, ...V3[]];
  return {
    root: base, joints,
    segments: segments.map(({ bones, hinges, from, to }) => {
      let frameNow = rootFrame, origin = root.pivot, pivot = root.pivot;
      const chain = hinges.map(own), last = chain[chain.length - 1]!;
      for (const h of chain.slice(0, -1)) { origin = vAdd(origin, mulMat3Vec(frameNow, vSub(h.pivot, pivot))); frameNow = mulMat3(frameNow, boneMatrix(zero, h.rest)); pivot = h.pivot; }
      const offset = vSub(last.pivot, pivot), a = from < 0 ? base : joints[from]!, line = vSub(joints[to]!, a);
      const inBone = mulMat3Vec(transpose(mulMat3(frameNow, boneMatrix(zero, last.rest))), vSub(a, vAdd(origin, mulMat3Vec(frameNow, offset))));
      return { bone: bones[side], rest: last.rest, frame: frameNow, origin, offset, start: inBone, dir: vNorm(line), length: vLen(line), from, to };
    }),
  };
};
const limbOf = { L: placeLimb('L'), R: placeLimb('R') };
const sides: readonly Side[] = ['L', 'R'];

/** 两节的爪各多长（像素），knee 到根多长 */
const lengthsOf = (side: Side) => { const { joints } = limbOf[side]; return [0, 1, 2].map((i) => [vLen(vSub(joints[1 + i * 2]!, joints[0]!)), vLen(vSub(joints[2 + i * 2]!, joints[1 + i * 2]!))] as const); };
const fingerLengths = lengthsOf('L');
/** 一根爪从 from 够到 to，中节往 bulge 那边拱。够不到就整根拉长（刺出去那一下最多拉到两倍多） */
const bendFinger = (from: V3, to: V3, bulge: V3, [first, second]: readonly [number, number]): [V3, V3] => {
  const line = vSub(to, from), d = vLen(line), grow = Math.max(1, d / ((first + second) * 0.985)), a = first * grow, b = second * grow;
  const along = clamp((a * a - b * b + d * d) / (2 * Math.max(1e-6, d)), -a, a), up = Math.sqrt(Math.max(0, a * a - along * along)), u = vNorm(line), side = vNorm(vAddScaled(bulge, u, -vDot(bulge, u)));
  return [vAddScaled(vAddScaled(from, u, along), side, up), to];
};
/** 一边的蛛腿怎么摆（身体坐标，格）：knee 在哪、三根爪的尖在哪、爪往哪边拱。写右边那一组的数，左边自动镜像 */
export type LimbGoal = { knee: V3; bulge: V3 } & Record<Finger, V3>;
const limbJoints = (side: Side, goal: LimbGoal, torso: Mat3): Joints => {
  const own = (p: V3): V3 => (side === 'R' ? p : flip(p)), knee = intoTorso(own(goal.knee), torso), bulge = dirIntoTorso(own(goal.bulge), torso);
  return [knee, ...fingers.flatMap((name, i) => bendFinger(knee, intoTorso(own(goal[name]), torso), bulge, fingerLengths[i]!))];
};
/** 招式表里记蛛腿用的那一长串：左边七个关节、右边七个，各三个数。不给的那边是静止的样子 */
export const limbPose = (goals: Partial<Record<Side, LimbGoal>>, torso: Mat3): Bones => ({ limbs: { pos: sides.flatMap((side) => (goals[side] ? limbJoints(side, goals[side]!, torso) : limbOf[side].joints).flat()) } });
const jointsIn = (pos: readonly number[] | undefined, side: Side): Joints => {
  if (!pos) return limbOf[side].joints;
  const from = side === 'L' ? 0 : 21;
  return Array.from({ length: 7 }, (_, i): V3 => [pos[from + i * 3]!, pos[from + i * 3 + 1]!, pos[from + i * 3 + 2]!]);
};
const parentOf = [-1, 0, 1, 0, 3, 0, 5] as const;
/** 两种摆法之间走 k：每一节的朝向走近路转过去、长短匀着变，中途不会缩成一团 */
export const mixLimbs = (a: readonly number[] | undefined, b: readonly number[] | undefined, k: number): number[] => sides.flatMap((side) => {
  const [p, q] = [jointsIn(a, side), jointsIn(b, side)], { root } = limbOf[side], out: V3[] = [];
  for (let i = 0; i < 7; i++) {
    const from = parentOf[i]!, u = vSub(p[i]!, from < 0 ? root : p[from]!), v = vSub(q[i]!, from < 0 ? root : q[from]!);
    out.push(vAddScaled(from < 0 ? root : out[from]!, slerpDir(vNorm(u), vNorm(v), k), lerp(vLen(u), vLen(v), k)));
  }
  return out.flat();
});
/** 蛛腿要对准场景里的一点：把两边整个转过去、拉长，让摆法里的 nominal（身体坐标）落到 target，weight 是转几成 */
export type LimbAim = { target: V3; nominal: V3; weight: number; /** 只对准一边：1 右、−1 左、0 两边都对准 */ only?: number };
const aimLimbs = (pos: readonly number[] | undefined, nominal: V3, target: V3, weight: number, only = 0): number[] => sides.flatMap((side) => {
  if (only * (side === 'R' ? 1 : -1) < 0) return jointsIn(pos, side).flat();
  const { root } = limbOf[side], from = vSub(nominal, root), goal = vAddScaled(from, vSub(vSub(target, root), from), weight), turn = turnBetween(vNorm(from), vNorm(goal)), grow = vLen(goal) / vLen(from);
  return jointsIn(pos, side).flatMap((p) => vAdd(root, vScale(mulMat3Vec(turn, vSub(p, root)), grow)));
});
export const pointLimbs = (bones: Bones, { target, nominal, weight, only }: LimbAim, place: Place): Bones => {
  if (weight <= 0) return bones;
  const torso = torsoOf(bones);
  return { ...bones, limbs: { pos: aimLimbs(bones.limbs?.pos, intoTorso(nominal, torso), intoTorso(fromScene(target, bones, place), torso), weight, only) } };
};
/** 蛛腿扎到地上：每根爪的尖落到场景里 floor 这么高，前后左右不动，中节照原来拱的方向重新弯。招式表里记成 floor：[地面多高, 落下去几成] */
export const plantLimbs = (bones: Bones, place: Place): Bones => {
  const [floor = 0, weight = 0] = bones.floor?.pos ?? [], torso = torsoOf(bones);
  if (weight <= 0) return bones;
  return { ...bones, limbs: { pos: sides.flatMap((side) => {
    const [knee, ...rest] = jointsIn(bones.limbs?.pos, side) as [V3, ...V3[]];
    return [knee, ...fingers.flatMap((_, i) => {
      const mid = rest[i * 2]!, tip = rest[i * 2 + 1]!, [x, y, z] = toScene(outOfTorso(tip, torso), bones, place), line = vNorm(vSub(tip, knee)), arm = vSub(mid, knee);
      return bendFinger(knee, intoTorso(fromScene([x, y, lerp(z, floor, weight)], bones, place), torso), vAddScaled(arm, line, -vDot(arm, line)), fingerLengths[i]!);
    })].flat();
  }) } };
};
/** 蛛腿不用力的时候也不是死的：各节慢慢地动，越靠近尖动得越多。amount 是几成 */
export const stirLimbs = (pos: readonly number[] | undefined, t: number, amount: number): number[] => sides.flatMap((side, s) => jointsIn(pos, side).flatMap((p, i): V3 => {
  const size = [0.12, 0.4, 0.85, 0.35, 0.7, 0.3, 0.55][i]! * amount, phase = s * 1.7 + [0, 0.5, 1.1, 2.1, 2.7, 4, 4.5][i]!;
  return [p[0] + size * 0.6 * Math.sin(1.5 * t + phase), p[1] + size * Math.sin(1.9 * t + phase + 0.8), p[2] + size * 0.9 * Math.sin(1.25 * t + phase + 2.2)];
}));
/** 关节位置 → 十四节骨骼的转角、位移、拉长 */
export const limbBones = (pos: readonly number[] | undefined): Record<string, BonePose> => {
  const out: Record<string, BonePose> = { c1: { rot: [0, 0, 0] }, c2: { rot: [0, 0, 0] } };
  for (const side of sides) {
    const { root, segments: placed } = limbOf[side], joints = jointsIn(pos, side);
    for (const s of placed) {
      const a = s.from < 0 ? root : joints[s.from]!, line = vSub(joints[s.to]!, a), grow = vLen(line) / s.length, wide = clamp(0.62 + 0.38 * grow, 0.9, 1.6);
      const turned = mulMat3(transpose(s.frame), mulMat3(turnBetween(s.dir, vNorm(line)), mulMat3(s.frame, boneMatrix(zero, s.rest))));
      const at = vSub(mulMat3Vec(transpose(s.frame), vSub(a, s.origin)), mulMat3Vec(turned, [s.start[0] * grow, s.start[1] * wide, s.start[2] * wide])), moved = vSub(at, s.offset);
      out[s.bone] = { rot: boneRot(turned, s.rest), pos: [-moved[0], moved[1], moved[2]], scale: [grow, wide, wide] };
    }
  }
  return out;
};
/** 三根爪的尖在哪（身体坐标，格） */
export const limbTips = (bones: Bones): Record<Side, Record<Finger, V3>> => {
  const torso = torsoOf(bones), of = (side: Side) => { const joints = jointsIn(bones.limbs?.pos, side); return { outer: outOfTorso(joints[2]!, torso), middle: outOfTorso(joints[4]!, torso), inner: outOfTorso(joints[6]!, torso) }; };
  return { L: of('L'), R: of('R') };
};
