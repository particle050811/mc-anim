// 酒狐身上跟着动的东西：长发、侧发、刘海、耳朵、尾巴、腰前蝴蝶结的飘带、袖子垂下来的那片、裙子（酒狐裙子.ts）。身子怎么动是编排给的，这些照物理往后拖、停下来荡几下再收住。
// 做法：每一节当成一根一头钉在上一节末端的小棍，弹回它该在的方向，被风和自己跑起来的风吹着。从前一两秒走到这一刻，起点和步子都对齐全局的钟，所以只看时间，单独算任何一帧都一样；
// 走过的每一步存着，连着出图、画残影时接着走就行。
// 一节接一节地传，下一节总比上一节晚，像鞭子。喂进去的速度先压到 speedCap 以内：真按七十米每秒、姿势两三帧甩过去那么算，头发会甩穿脑袋、一帧一个样。
// 位置一下跳出去（瞬移、换场）就连人带头发整个搬过去，不甩。
import * as THREE from 'three';
import { clamp01, lerp, mod, rad, smoothstep, smoothstep01 } from '@engine/core/数学.ts';
import type { V3 } from '@engine/core/坐标.ts';
import type { BedrockBone, BonePose } from '@engine/model/基岩模型.tsx';
import { boneEuler } from '@engine/model/基岩骨骼.ts';
import { boneMatrixTable } from '@engine/model/连续弯曲.ts';
import { JIUHU } from '@库/角色/九胡.tsx';
import foxModel from 'asset:模型/角色/九胡';
import { earFold, foxBones, foxStance, sleevePivot } from './酒狐骨骼.ts';
import type { FoxPose } from './酒狐姿势.ts';
import { carryCloth, clothOnBody, copyCloth, freshCloth, legShape, mixCloth, mixLegs, outOfApron, stepCloth, type Cloth, type LegShape, type Limb, type SkirtBody } from './酒狐裙子.ts';

export type FoxMoment = { loc: V3; yaw: number; pose: FoxPose };
/** 这一刻的身子：站在哪，模型原点（前后倾绕着转的那一点）比脚下那点挪开多少，朝哪、倾多少，全身骨骼；头发往哪垂（度），弯腰几度，耳朵塌多少，腾空了多少，脚下是不是地面；ribbonsOut 飘带搭在围裙外面、不许陷进去（只有结算那支舞用：打斗里腿抬得又高又快，推来推去会一跳一跳） */
type Figure = { loc: V3; root: V3; yaw: number; pitch: number; bones: Readonly<Record<string, BonePose>>; heading: number; bend: number; ears: readonly [R: V3, L: V3]; aloft: number; onGround: boolean; ribbonsOut?: boolean };
const figureOf = ({ loc, yaw, pose }: FoxMoment): Figure => ({
  loc, root: foxStance([0, 0, 0], yaw, pose).loc as V3, yaw, pitch: pose.pitch, bones: foxBones(pose), heading: yaw + pose.twist * 0.6 + pose.head[1] * 0.6,
  bend: Math.max(0, pose.bend), ears: [earFold(pose, 'R'), earFold(pose, 'L')], aloft: 1 - clamp01(pose.ground), onGround: pose.ground > 0.5 || pose.lift < -0.1,
});

/** 一个采样多长、里面走几小步；每隔 block 个采样换一个起点，起点至少在 memory 个采样以前。换之前的 seam 个采样里从旧起点算的慢慢过到新起点算的：尾巴末节、裙子一秒半还忘不干净，直接换会跳一下 */
const sampleSec = 1 / 60, substeps = 3, memory = 90, block = 30, seam = 20;
/** 喂进去的速度上限；一个采样里超过这么快、转过这么多就当成瞬移 */
const speedCap = 10, cutSpeed = 150, cutTurn = Math.cos(rad(60) / 2);

type Anchor = 'head' | 'body' | 'chest' | 'armR' | 'armL';
type Px = readonly [number, number, number];
type Link = {
  bone: string;
  /** 模型文件里的关节位置和自带转角（像素、度） */
  pivot: Px;
  rest?: Px;
  /** 这一节的末端，文件坐标；end 是末节用的，aim 直接给它在上一节坐标里朝哪（耳朵，自带转角太绕） */
  end?: Px;
  aim?: Px;
  /** 弹回去多硬（1/秒²）、多阻尼（1/秒）、多兜风（1/秒）、一秒最多转多少弧度 */
  stiff: number;
  damp: number;
  air: number;
  quick: number;
  /** 往世界竖直方向垂多少（0 只跟身子、1 只认地心） */
  hang: number;
  /** 最多偏多少度：往她右、往她左、往外（头发往后、尾巴往上、耳朵往前）、往里 */
  limit: readonly [number, number, number, number];
  /** 站着时自己轻轻摆几度；跑起来抖几度 */
  sway: number;
  flutter: number;
};
type Chain = {
  anchor: Anchor;
  /** 当成多长的小棍算：短的晃得快 */
  arm: number;
  phase: number;
  links: readonly Link[];
  /** 不许往里钻进后背 */
  keepBehind?: boolean;
  /** 跑起来抖多快（赫兹） */
  rate: number;
  /** 跑起来不再往上翘，顺着来路拉直（0～1）；同时左右甩几度（用户在别的片子里要过九胡跑步甩尾巴） */
  stream?: number;
  wag?: number;
  /** 不自己算，跟着第一条（正中那束长发）走，慢半拍；风从背后来、从脚下来的时候往两边散开（她右边 1、左边 −1）。一头长发是一整片，三束各飞各的像长了几根刺 */
  beside?: 1 | -1;
  /** 只能绕这一根轴转（上一节的坐标）：袖子绕着小臂 */
  hinge?: Px;
  /** 腰前的飘带：下面是围裙 */
  overApron?: boolean;
};

const mirrored = (p: Px): Px => [-p[0], p[1], p[2]];
const mirrorLink = (l: Link, bone: string): Link => ({
  ...l, bone, pivot: mirrored(l.pivot), rest: l.rest && [l.rest[0], -l.rest[1], -l.rest[2]], end: l.end && mirrored(l.end), aim: l.aim && [-l.aim[0], l.aim[1], l.aim[2]], limit: [l.limit[1], l.limit[0], l.limit[2], l.limit[3]],
});
const tail = (bone: string, pivot: Px, rest: Px | undefined, stiff: number, hang: number, limit: Link['limit'], sway: number, flutter: number, end?: Px): Link => ({ bone, pivot, rest, end, stiff, damp: 8, air: 3.4, quick: 9, hang, limit, sway, flutter });
const strand: readonly Pick<Link, 'stiff' | 'damp' | 'air' | 'quick' | 'hang' | 'flutter'>[] = [{ stiff: 95, damp: 3, air: 6.4, quick: 13, hang: 0.72, flutter: 3 }, { stiff: 70, damp: 2.2, air: 6.6, quick: 16, hang: 0.55, flutter: 7 }];
const longHair: readonly Link[] = [
  { ...strand[0]!, bone: 'LongRightHair', pivot: [-4.78569, 31.74251, 3.67508], rest: [0, -50, 0], limit: [60, 8, 90, 10], sway: 3 },
  { ...strand[1]!, bone: 'LongRightHair2', pivot: [-4.35337, 27.14251, 4.56001], end: [-4.9, 20.6, 5.2], limit: [46, 46, 46, 28], sway: 4 },
];
const sideHair: Link = { bone: 'RightSideHair', pivot: [-4.34992, 38.12766, -2.06992], end: [-4.6, 28.8, -2.7], stiff: 150, damp: 5, air: 5.5, quick: 13, hang: 0.6, limit: [38, 5, 42, 12], sway: 2, flutter: 4 };
const ear: Link = { bone: 'Right_ear', pivot: [-4.01518, 41.05579, -1.67616], rest: [175.69557, 4.83533, -115.5836], aim: [0.28, 1, 0.05], stiff: 560, damp: 12, air: 6.5, quick: 14, hang: 0, limit: [16, 16, 16, 34], sway: 1.2, flutter: 3 };
const ribbon: readonly Link[] = [
  { bone: 'bowR1', pivot: [-0.64835, 24.34341, -2.84306], stiff: 120, damp: 4, air: 6, quick: 15, hang: 0.5, limit: [40, 30, 3, 78], sway: 2.5, flutter: 5 },
  { bone: 'bowR2', pivot: [-1.14835, 21.44341, -3.14306], end: [-1.4, 18.2, -4.1], stiff: 90, damp: 3, air: 6.4, quick: 18, hang: 0.4, limit: [35, 30, 10, 60], sway: 3, flutter: 9 },
];
/** 袖子垂下来的那片：绕着小臂转，手臂平举就垂到下面，手臂垂着就贴在里侧 */
const sleeve: Link = { bone: 'RightSleeve', pivot: sleevePivot, end: [1.48, sleevePivot[1], sleevePivot[2]], stiff: 130, damp: 5, air: 4.6, quick: 20, hang: 0, limit: [130, 130, 130, 130], sway: 1.5, flutter: 5 };
const chains: readonly Chain[] = [
  {
    anchor: 'head', arm: 0.25, phase: 0, rate: 6.5, keepBehind: true, stream: 0.75,
    links: [
      { ...strand[0]!, bone: 'LongHair', pivot: [0, 30.66069, 5.17354], limit: [34, 34, 90, 10], sway: 2.5 },
      { ...strand[1]!, bone: 'LongHair2', pivot: [0, 26.20952, 5.93164], rest: [10, 0, 0], end: [0, 19.4, 6.4], limit: [30, 30, 42, 28], sway: 3.5 },
    ],
  },
  { anchor: 'head', arm: 0.25, phase: 0.5, rate: 7.1, beside: 1, links: longHair },
  { anchor: 'head', arm: 0.25, phase: -0.5, rate: 6.9, beside: -1, links: longHair.map((l) => mirrorLink(l, l.bone.replace('Right', 'Left'))) },
  { anchor: 'head', arm: 0.25, phase: 0.6, rate: 8.3, stream: 0.5, links: [sideHair] },
  { anchor: 'head', arm: 0.25, phase: 1.9, rate: 8.7, stream: 0.5, links: [mirrorLink(sideHair, 'LeftSideHair')] },
  { anchor: 'head', arm: 0.25, phase: 3.1, rate: 9.1, links: [{ bone: 'Bangs', pivot: [0, 38.61244, -4.05233], end: [0, 34.6, -4.9], stiff: 420, damp: 9, air: 5, quick: 12, hang: 0.25, limit: [9, 9, 3, 32], sway: 1, flutter: 2.5 }] },
  { anchor: 'head', arm: 0.25, phase: 0.4, rate: 10.3, links: [ear] },
  { anchor: 'head', arm: 0.25, phase: 2.7, rate: 11.1, links: [mirrorLink(ear, 'Left_ear')] },
  {
    anchor: 'body', arm: 0.3, phase: 0, rate: 4.6, stream: 0.88, wag: 7,
    links: [
      tail('Tail', [0, 21.93221, 1.63069], [-32.5, 0, 0], 210, 0.3, [26, 26, 34, 16], 6, 1),
      tail('Tail2', [0, 19.90742, 6.38986], [127.5, 0, 0], 170, 0.6, [24, 24, 8, 80], 6, 1.5),
      tail('Tail3', [0, 14.33242, 10.56486], undefined, 150, 0.5, [22, 22, 10, 40], 6, 2),
      tail('Tail4', [0, 5.10742, 12.33986], undefined, 135, 0.4, [20, 20, 9, 38], 5, 2.5),
      tail('Tail5', [0, 4.60742, 13.83986], undefined, 125, 0.4, [18, 18, 9, 28], 5, 3),
      tail('Tail6', [0, 4.60742, 16.83986], undefined, 115, 0.4, [20, 20, 10, 24], 5, 4),
      tail('Tail7', [0, 5.1074, 19.5899], undefined, 105, 0.4, [22, 22, 12, 24], 5, 5, [0, 6.2, 21.6]),
    ],
  },
  { anchor: 'chest', arm: 0.2, phase: 0.8, rate: 8.1, overApron: true, links: ribbon },
  { anchor: 'chest', arm: 0.2, phase: 2.1, rate: 7.7, overApron: true, links: [mirrorLink(ribbon[0]!, 'bowL1'), mirrorLink(ribbon[1]!, 'bowL2')] },
  { anchor: 'armR', arm: 0.2, phase: 1.1, rate: 6.3, hinge: [0, 1, 0], links: [sleeve] },
  { anchor: 'armL', arm: 0.2, phase: 2.6, rate: 6.8, hinge: [0, 1, 0], links: [mirrorLink(sleeve, 'LeftSleeve')] },
];

// ── 模型坐标：文件的 x 反过来；骨骼里 Y 朝上、正面 −Z（基岩模型.tsx 文件头） ──
const px = JIUHU.scale;
const local = (p: Px) => new THREE.Vector3(-p[0], p[1], p[2]);
const between = (from: Px, to: Px) => local(to).sub(local(from));
const boneQuat = (rot: readonly number[]) => new THREE.Quaternion().setFromEuler(boneEuler(rot as number[]));
/** 一节算好的常量：静止时在上一节坐标里朝哪（dir）、自带的转、到下一节关节的位移、偏转用的两根轴、站直时在模型里朝哪 */
type Rod = Link & { q: THREE.Quaternion; dir: THREE.Vector3; next: THREE.Vector3; side: THREE.Vector3; out: THREE.Vector3; bind: THREE.Vector3; length: number };
type Rig = Omit<Chain, 'links'> & { root: THREE.Vector3; rods: readonly Rod[] };
const anchorBone: Record<Anchor, string> = { head: 'Head', body: 'UpBody', chest: 'UpperBody', armR: 'RightForeArm', armL: 'LeftForeArm' };
const modelBones = (foxModel as unknown as { bones: readonly BedrockBone[] }).bones, pivotOf = (bone: string) => modelBones.find((b) => b.name === bone)!.pivot;
const rigs: readonly Rig[] = chains.map(({ links, ...chain }) => {
  const bound = new THREE.Quaternion();
  const rods = links.map((l, i): Rod => {
    const q = boneQuat(l.rest ?? [0, 0, 0]), next = links[i + 1] ? between(l.pivot, links[i + 1]!.pivot) : l.end ? between(l.pivot, l.end) : new THREE.Vector3();
    const dir = (l.aim ? new THREE.Vector3(...l.aim) : next.clone().applyQuaternion(q)).normalize();
    // 袖子静止时正好朝着 ±x，减完就没了，换 z 轴当那根轴：不换的话 confine 量不出偏了多少，转过 90 度就整片贴到反面、再也回不来
    const across = Math.abs(dir.x) > 0.999 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0), side = across.addScaledVector(dir, -across.dot(dir)).normalize(), out = dir.clone().cross(side);
    const bind = dir.clone().applyQuaternion(bound);
    bound.multiply(q);
    return { ...l, q, dir, next, side, out, bind, length: Math.max(1, next.length()) * px };
  });
  return { ...chain, root: between(pivotOf(anchorBone[chain.anchor]), links[0]!.pivot), rods };
});

/** 一个采样：几处挂点相对脚下那一点的位置和朝向、裙子要的身子 */
type Sample = { p: Record<Anchor, THREE.Vector3>; q: Record<Anchor, THREE.Quaternion>; skirt: SkirtBody; fig: Figure };
const upright = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2);
const zAxis = new THREE.Vector3(0, 0, 1), xAxis = new THREE.Vector3(1, 0, 0);
const anchors = Object.keys(anchorBone) as Anchor[], legBones = ['RightLeg', 'RightLowerLeg', 'RightFoot', 'LeftLeg', 'LeftLowerLeg', 'LeftFoot'] as const;
/** 腿的中线比关节往里偏一点（像素） */
const legInset = 0.33;
const sampleOf = (fig: Figure): Sample => {
  const matrixOf = boneMatrixTable(modelBones, [...Object.values(anchorBone), ...legBones], fig.bones), place = new THREE.Quaternion().setFromAxisAngle(zAxis, rad(fig.yaw)).multiply(new THREE.Quaternion().setFromAxisAngle(xAxis, rad(fig.pitch))).multiply(upright);
  const p = {} as Sample['p'], q = {} as Sample['q'], scale = new THREE.Vector3(), root = new THREE.Vector3(...fig.root);
  for (const a of anchors) {
    p[a] = new THREE.Vector3();
    q[a] = new THREE.Quaternion();
    matrixOf(anchorBone[a]).decompose(p[a], q[a], scale);
    p[a].multiplyScalar(px).applyQuaternion(place).add(root);
    q[a].premultiply(place);
  }
  const joint = (bone: string, side: 1 | -1): V3 => new THREE.Vector3(-side * legInset, 0, 0).applyMatrix4(matrixOf(bone)).applyQuaternion(place).addScaledVector(root, 1 / px).toArray();
  const rightOf = (bone: string): V3 => new THREE.Vector3(1, 0, 0).transformDirection(matrixOf(bone)).applyQuaternion(place).toArray();
  const limbs = ([['Right', 1], ['Left', -1]] as const).flatMap(([n, side]): Limb[] => { const [hip, knee, ankle] = [joint(`${n}Leg`, side), joint(`${n}LowerLeg`, side), joint(`${n}Foot`, side)]; return [{ from: hip, to: knee, right: rightOf(`${n}Leg`) }, { from: knee, to: ankle, right: rightOf(`${n}LowerLeg`) }]; });
  const floor = fig.onGround ? 0 : -1e4;
  return { p, q, fig, skirt: { p: p.body.clone().divideScalar(px), q: q.body, bend: fig.bend, limbs, aloft: fig.aloft, floor, legs: legShape(limbs, floor) } };
};
/** 和 b 同一个朝向、离 a 最近的度数 */
const nearest = (a: number, b: number) => a + mod(b - a + 180, 360) - 180;

/** 压到 speedCap 以内，方向不变 */
const capped = (v: THREE.Vector3) => v.multiplyScalar(1 / Math.sqrt(1 + (v.length() / speedCap) ** 2));

const vec = () => new THREE.Vector3(), quat = () => new THREE.Quaternion();
const v1 = vec(), v2 = vec(), v3 = vec(), v4 = vec(), joint = vec(), target = vec(), wind = vec(), travel = vec(), wake = vec(), flow = vec(), pull3 = vec(), force = vec(), kick = vec();
const still3: V3 = [0, 0, 0];
const q1 = quat(), q2 = quat(), parent = quat();

/** 把方向 d（上一节坐标）限制在离静止方向一个椭圆锥以内 */
const confine = (r: Rod, d: THREE.Vector3) => {
  const c = Math.min(1, Math.max(-1, d.dot(r.dir))), a = d.dot(r.side), b = d.dot(r.out), s = Math.hypot(a, b);
  if (s < 1e-6 && c > 0) return d;
  const angle = Math.atan2(s, c), [ux, uy] = s < 1e-6 ? [0, 1] : [a / s, b / s];
  const [right, left, out, back] = r.limit, limit = rad(1 / Math.hypot(ux / (ux > 0 ? right : left), uy / (uy > 0 ? out : back)));
  if (angle <= limit) return d;
  return d.copy(r.dir).multiplyScalar(Math.cos(limit)).addScaledVector(r.side, Math.sin(limit) * ux).addScaledVector(r.out, Math.sin(limit) * uy).normalize();
};

/** 一次最多隔着多少度使劲：再远劲就小了，隔着半圈正好没劲 */
const farPull = rad(100);
/** 绕着轴转的那种（袖子）只转得到两头的 limit，剩下一段过不去。劲 f 要是隔着那一段，就改成绕静止那边走：照直使劲会顶在尽头回不来，从不同的起点算过来还停在不同的地方。d 现在的方向；改的是 f */
const roundTheBack = (r: Rod, f: THREE.Vector3, d: THREE.Vector3, parent: THREE.Quaternion) => {
  q1.copy(parent).invert();
  const at = v3.copy(d).applyQuaternion(q1), now = Math.atan2(at.dot(r.side), at.dot(r.dir)), to = v3.copy(f).applyQuaternion(q1), a = to.dot(r.side), b = to.dot(r.dir), gap = Math.atan2(a, b) - now;
  if (Math.abs(gap) <= farPull) return;
  const angle = now + Math.sign(gap) * farPull, size = Math.hypot(a, b);
  f.copy(r.dir).multiplyScalar(Math.cos(angle) * size).addScaledVector(r.side, Math.sin(angle) * size).applyQuaternion(parent);
};
/** 一节的末端：x、v 是按 arm 长的小棍算的位置和速度，aim 是上一步该在的位置，rest、d 是没人碰时和现在的方向（场景坐标） */
type Tip = { x: THREE.Vector3; v: THREE.Vector3; aim: THREE.Vector3; rest: THREE.Vector3; d: THREE.Vector3; ready: boolean };
const fresh = (): Tip => ({ x: vec(), v: vec(), aim: vec(), rest: vec(), d: vec(), ready: false });
/** 后背的表面离脊柱多远（像素），头发末端不许比这更靠里 */
const backSkin = 3.4;
type Body = { p: THREE.Vector3; q: THREE.Quaternion };
/** 这一步的风：吹得多紧（0～1），头发顺着哪边拉直，往两边散开多少，她的左手边 */
type Blow = { pull: number; spread: number; left: THREE.Vector3; floor: number };

/** 走一小步。base：第一节关节算到哪了（压过速度的），real：它真在哪（相对脚底，算会不会钻进后背、地里用）；h 秒 */
const stepChain = (rig: Rig, tips: Tip[], lead: readonly Tip[], q: THREE.Quaternion, heading: number, base: THREE.Vector3, real: THREE.Vector3, body: Body, apron: Cloth | undefined, h: number, { pull, spread, left, floor }: Blow) => {
  joint.copy(base);
  parent.copy(q);
  q2.setFromAxisAngle(zAxis, rad(heading)).multiply(upright);
  const off = v4.copy(real).sub(base).clone();
  for (let i = 0; i < rig.rods.length; i++) {
    const r = rig.rods[i]!, tip = tips[i]!, L = rig.arm;
    kick.set(0, 0, 0);
    // 该朝哪：跟着上一节的、和自己往下垂的，按 hang 混；跑起来往身后拉直
    target.copy(r.dir).applyQuaternion(parent);
    if (rig.hinge) {
      // 绕着一根轴转的：往下垂，轴竖着的时候没有哪边算下，就停在原来那边
      v3.set(...rig.hinge).applyQuaternion(parent);
      v1.copy(zAxis).addScaledVector(v3, -zAxis.dot(v3));
      target.multiplyScalar(0.22).sub(v1).normalize();
    }
    if (r.hang > 0) target.lerp(v1.copy(r.bind).applyQuaternion(q2), r.hang).normalize();
    if (rig.stream) target.lerp(wake, rig.stream * pull * Math.min(1, 0.55 + 0.25 * i)).normalize();
    tip.rest.copy(target);
    if (rig.beside) {
      // 正中那束偏了多少，照样偏过去；晚一点到
      target.applyQuaternion(q1.setFromUnitVectors(lead[i]!.rest, lead[i]!.d)).addScaledVector(left, -rig.beside * spread * (i ? 0.55 : 1)).normalize();
      if (!tip.ready) { tip.d.copy(target); tip.ready = true; }
      v1.copy(tip.d).lerp(target, 1 - Math.exp(-h * (20 - 5 * i))).normalize();
    } else {
      v2.copy(joint).addScaledVector(target, L);
      if (!tip.ready) { tip.x.copy(v2); tip.v.set(0, 0, 0); tip.aim.copy(v2); tip.d.copy(target); tip.ready = true; }
      const { x, v, aim } = tip;
      v3.copy(v2).sub(aim).divideScalar(h); // 目标自己走多快
      aim.copy(v2);
      // 该去的地方和风一起拉，减掉自己甩着的
      v4.copy(v).multiplyScalar(-r.damp - r.air).addScaledVector(v3, r.damp);
      force.copy(target).multiplyScalar(r.stiff * L).addScaledVector(wind, r.air);
      if (rig.hinge) roundTheBack(r, force, tip.d, parent);
      v.addScaledVector(v4.add(force).addScaledVector(v2.copy(x).sub(joint), -r.stiff), h);
      v1.copy(x).addScaledVector(v, h).sub(joint).normalize();
      if (rig.overApron && apron) {
        kick.copy(v1);
        v3.copy(joint).add(off).divideScalar(px).addScaledVector(v1, r.length / px);
        v1.addScaledVector(outOfApron(apron, v3, v4), px / r.length).normalize();
        kick.subVectors(v1, kick);
      }
      const swung = tip.d.angleTo(v1), most = r.quick * h;
      if (swung > most) { v1.lerpVectors(tip.d, v1, most / swung).normalize(); kick.multiplyScalar(most / swung); }
    }
    // 夹在能去的范围里；头发末端不许钻进后背，谁都不许扎进地里
    if (rig.hinge) { v3.set(...rig.hinge).applyQuaternion(parent); v1.addScaledVector(v3, -v1.dot(v3)).normalize(); }
    q1.copy(parent).invert();
    confine(r, v1.applyQuaternion(q1)).applyQuaternion(parent);
    const under = floor + (rig.stream ? 0.09 : 0.03) - (joint.z + off.z + v1.z * r.length);
    if (under > 0 && !rig.hinge) { v1.z += under / r.length; v1.normalize(); }
    if (rig.keepBehind) {
      v4.copy(joint).add(off).addScaledVector(v1, r.length).sub(body.p).applyQuaternion(q1.copy(body.q).invert());
      const y = v4.y / px + 19.7, need = backSkin * px - v4.z;
      if (y < 31 && y > 12 && need > 0 && Math.abs(v4.x) < 5.5 * px) { v4.z += need; v1.copy(v4.applyQuaternion(body.q).add(body.p).sub(joint).sub(off)).normalize(); }
    }
    if (!rig.beside) {
      v4.copy(joint).addScaledVector(v1, L);
      // 围裙顶开的那一截不算速度，不然一碰就弹起来
      tip.v.copy(v4).sub(tip.x).addScaledVector(kick, -L).divideScalar(h);
      tip.x.copy(v4);
    }
    tip.d.copy(v1);
    // 这一节现在的朝向 = 上一节 × 从静止方向扳到现在的方向 × 自带的转
    v1.applyQuaternion(q1.copy(parent).invert());
    parent.multiply(q1.setFromUnitVectors(r.dir, v1)).multiply(r.q);
    joint.add(v2.copy(r.next).multiplyScalar(px).applyQuaternion(parent));
  }
};
/** 瞬移、换场：方向跟着挂点原样转过去，速度清零 */
const carry = (rig: Rig, tips: Tip[], from: THREE.Quaternion, to: THREE.Quaternion, base: THREE.Vector3) => {
  q2.copy(from).invert().premultiply(to);
  joint.copy(base);
  parent.copy(to);
  rig.rods.forEach((r, i) => {
    const tip = tips[i]!;
    if (!tip.ready) return;
    tip.d.applyQuaternion(q2);
    tip.x.copy(joint).addScaledVector(tip.d, rig.arm);
    tip.aim.copy(tip.x);
    tip.v.set(0, 0, 0);
    v1.copy(tip.d).applyQuaternion(q1.copy(parent).invert());
    parent.multiply(q1.setFromUnitVectors(r.dir, v1)).multiply(r.q);
    joint.add(v2.copy(r.next).multiplyScalar(px).applyQuaternion(parent));
  });
};

const deg = 180 / Math.PI;
/** 耳朵自己抖一下：几秒一次，左右不一起 */
const twitch = (t: number, side: number) => { const every = 3.4, slot = Math.floor((t + side * 1.3) / every), u = (t + side * 1.3) / every - slot, at = 0.2 + 0.6 * (Math.abs(Math.sin((slot + side * 7) * 12.9898) * 43758.5453) % 1), x = (u - at) * every; return x < 0 || x > 0.24 ? 0 : Math.sin((x / 0.24) * Math.PI * 2) * (1 - x / 0.24); };

/** 落地以后裙摆多快散开（1/秒）：腾空时收着，一落地就全张开的话那一两帧从下面看得进去 */
const gatherRate = 8;
/** 蹲下、弓步的收法多快换过来（1/秒）：跑起来膝盖一低就当成弓步、下一帧又不是，裙子会一帧一个样 */
const legRate = 18;
/** 走到某一刻的全部状态 */
type Sim = { at: number; from: Sample; tips: Tip[][]; bases: THREE.Vector3[]; roots: THREE.Vector3[]; speed: number; airborne: number; /** 裙子当成腾空了多少：落地以后过一小会儿才散开 */ gathered: number; /** 裙子当成两条腿摆成什么样：慢半拍跟上 */ legs: LegShape; carried: THREE.Vector3; cloth: Cloth };
const rootOf = (s: Sample, rig: Rig) => vec().copy(rig.root).multiplyScalar(px).applyQuaternion(s.q[rig.anchor]).add(s.p[rig.anchor]);
const start = (from: Sample, at: number): Sim => { const roots = rigs.map((r) => rootOf(from, r)); return { at, from, roots, bases: roots.map((r) => r.clone()), tips: rigs.map((r) => r.rods.map(fresh)), speed: 0, airborne: from.fig.onGround ? 0 : 1, gathered: from.fig.aloft, legs: from.skirt.legs, carried: vec(), cloth: freshCloth(from.skirt) }; };
const copyTip = (t: Tip): Tip => ({ x: t.x.clone(), v: t.v.clone(), aim: t.aim.clone(), rest: t.rest.clone(), d: t.d.clone(), ready: t.ready });
const q = quat(), real = vec(), body: Body = { p: vec(), q: quat() }, fore = vec(), left = vec();
/** 走到 end 那一刻：身子到了 to，刮着 blow。原来那份不动，返回新的 */
const advance = (prev: Sim, to: Sample, end: number, blow: V3): Sim => {
  const { from } = prev, span = end - prev.at, sim: Sim = { ...prev, at: end, from: to, roots: rigs.map((r) => rootOf(to, r)), bases: prev.bases.map((b) => b.clone()), tips: prev.tips.map((c) => c.map(copyTip)), cloth: copyCloth(prev.cloth) };
  sim.gathered = Math.max(to.fig.aloft, prev.gathered * Math.exp(-span * gatherRate));
  travel.set(to.fig.loc[0] - from.fig.loc[0], to.fig.loc[1] - from.fig.loc[1], to.fig.loc[2] - from.fig.loc[2]).divideScalar(span);
  if (travel.length() > cutSpeed || Math.abs(from.q.body.dot(to.q.body)) < cutTurn) {
    rigs.forEach((rig, c) => carry(rig, sim.tips[c]!, from.q[rig.anchor], to.q[rig.anchor], sim.bases[c]!));
    carryCloth(sim.cloth, from.skirt, { ...to.skirt, aloft: sim.gathered }, end);
    sim.legs = to.skirt.legs;
    return sim;
  }
  // 迎面的气流 = 风减去她自己的速度：站着吹大风和自己跑起来是一回事
  flow.set(blow[0], blow[1], blow[2]).sub(travel);
  if (flow.length() > 0.1) wake.copy(flow).normalize().addScaledVector(zAxis, 0.12).normalize();
  const pace = capped(flow).length(), pull = smoothstep01((pace - 3) / 6), h = span / substeps;
  // 风从背后来：头发过不了后脑勺，往上扬、往两边散开；从脚下往上来也散
  fore.set(0, 0, -1).applyQuaternion(to.q.body);
  left.set(-1, 0, 0).applyQuaternion(to.q.body);
  const behind = smoothstep(0.15, 0.7, flow.dot(fore) / speedCap), above = smoothstep(0.25, 0.85, flow.z / speedCap);
  if (behind > 0) wake.addScaledVector(fore, -wake.dot(fore) * 0.85 * behind).addScaledVector(zAxis, 0.75 * behind).normalize();
  const gust: Blow = { pull, spread: 0.1 * pull + 0.85 * behind * pull + 0.5 * above, left, floor: to.fig.onGround ? 0 : -1e3 };
  const drift = capped(v1.copy(travel)).clone();
  sim.legs = mixLegs(prev.legs, to.skirt.legs, 1 - Math.exp(-span * legRate));
  stepCloth(sim.cloth, { ...from.skirt, aloft: prev.gathered, legs: prev.legs }, { ...to.skirt, aloft: sim.gathered, legs: sim.legs }, end, span, [flow.x / px, flow.y / px, flow.z / px], [(drift.x - prev.carried.x) / span / px, (drift.y - prev.carried.y) / span / px, (drift.z - prev.carried.z) / span / px]);
  sim.carried = drift;
  wind.copy(drift).add(flow);
  // 挂点怎么走：走位加上身子自己的摆动，一起压到上限以内；跑步一颠一颠的上下几乎不传过去，不然尾巴每一步都甩过头顶
  const drive = rigs.map((_, c) => {
    pull3.copy(sim.roots[c]!).sub(prev.roots[c]!).divideScalar(span);
    return capped(travel.clone().add(pull3.set(pull3.x * 0.7, pull3.y * 0.7, pull3.z * lerp(0.7, 0.06, pull))));
  });
  for (let k = 1; k <= substeps; k++) {
    const u = k / substeps;
    body.p.copy(from.p.body).lerp(to.p.body, u);
    body.q.copy(from.q.body).slerp(to.q.body, u);
    const heading = lerp(from.fig.heading, nearest(from.fig.heading, to.fig.heading), u);
    rigs.forEach((rig, c) => {
      q.copy(from.q[rig.anchor]).slerp(to.q[rig.anchor], u);
      stepChain(rig, sim.tips[c]!, sim.tips[0]!, q, heading, sim.bases[c]!.addScaledVector(drive[c]!, h), real.copy(prev.roots[c]!).lerp(sim.roots[c]!, u), body, to.fig.ribbonsOut ? sim.cloth : undefined, h, gust);
    });
  }
  sim.speed += (pace - sim.speed) * (1 - Math.exp(-span * 9));
  sim.airborne += ((to.fig.onGround ? 0 : 1) - sim.airborne) * (1 - Math.exp(-span * 10));
  return sim;
};

type FigureAt = (t: number) => Figure;
type WindAt = (t: number) => V3;
const calm: WindAt = () => [0, 0, 0];
/** 算过的：哪个身子、哪股风 → 哪个起点 → 从起点起每个采样的状态 */
const walked = new WeakMap<object, WeakMap<WindAt, Map<number, Sim[]>>>();
const flowOf = (figureAt: FigureAt, who: object, t: number, windAt: WindAt, swish?: Swish): Record<string, BonePose> => {
  const last = Math.floor(t / sampleSec + 1e-6), first = Math.floor((last - memory) / block) * block;
  const byWind = walked.get(who) ?? new WeakMap<WindAt, Map<number, Sim[]>>(), runs = byWind.get(windAt) ?? new Map<number, Sim[]>();
  walked.set(who, byWind.set(windAt, runs));
  /** 从第 from 个采样起步，走到 t */
  const walk = (from: number): Sim => {
    let run = runs.get(from);
    if (!run) {
      if (runs.size > 5) runs.delete(runs.keys().next().value!);
      runs.set(from, (run = [start(sampleOf(figureAt(from * sampleSec)), from * sampleSec)]));
    }
    while (run.length <= last - from) { const end = (from + run.length) * sampleSec; run.push(advance(run[run.length - 1]!, sampleOf(figureAt(end)), end, windAt(end))); }
    const whole = run[last - from]!;
    return t - whole.at > 1e-6 ? advance(whole, sampleOf(figureAt(t)), t, windAt(t)) : whole;
  };
  const older = walk(first), fade = smoothstep(block - seam, block, t / sampleSec - memory - first);
  return bonesOf(fade > 0 ? mixSim(older, walk(first + block), fade) : older, t, swish);
};
/** 同一刻从两个起点算出来的，换过去 k 成 */
const mixSim = (a: Sim, b: Sim, k: number): Sim => ({
  ...a, speed: lerp(a.speed, b.speed, k), airborne: lerp(a.airborne, b.airborne, k), cloth: mixCloth(a.cloth, b.cloth, k),
  tips: a.tips.map((c, i) => c.map((tip, j) => ({ ...tip, d: tip.d.clone().lerp(b.tips[i]![j]!.d, k).normalize() }))),
});
/** 尾巴自己往哪边甩（−1～1，正是她右手边）；每一节甩多少度，后一节比前一节晚几秒 */
type Swish = (t: number) => number;
const swishTurn = 12, swishLag = 0.05;
/** 换成骨骼转角：再叠上站着的轻摆、跑起来的抖、腾空时尾巴自己甩 */
const bonesOf = ({ from, tips, speed, airborne, cloth }: Sim, t: number, swish?: Swish): Record<string, BonePose> => {
  const out: Record<string, BonePose> = {}, fast = smoothstep01(clamp01((speed - 3.5) / 5)), still = 1 - 0.8 * fast;
  rigs.forEach((rig, c) => {
    parent.copy(from.q[rig.anchor]);
    rig.rods.forEach((r, i) => {
      const tip = tips[c]![i]!, wave = t * rig.rate * Math.PI * 2 - i * 1.15 + rig.phase * 2;
      const idle = r.sway * still * Math.sin(t * 1.4 - i * 0.6 + rig.phase) + (rig.wag ?? 0) * fast * Math.sin(t * 14 - i * 0.75) + (rig.wag ?? 0) * 1.3 * airborne * Math.sin(t * 7.5 - i * 0.55) + (rig.wag && swish ? swishTurn * swish(t - i * swishLag) : 0), shake = r.flutter * fast;
      v1.copy(tip.d).applyQuaternion(q1.copy(parent).invert());
      v2.copy(v1);
      v1.addScaledVector(r.side, rad(idle + shake * Math.sin(wave))).addScaledVector(r.out, rad(shake * 0.7 * Math.sin(wave * 0.83 + 1.3) + idle * 0.25)).normalize();
      if (rig.hinge) v1.addScaledVector(v3.set(...rig.hinge), -v1.dot(v3)).normalize();
      q2.setFromUnitVectors(r.dir, confine(r, v1));
      const isEar = r.aim !== undefined, right = r.bone.startsWith('Right');
      const fold = isEar ? from.fig.ears[right ? 0 : 1] : undefined, flick = isEar ? twitch(t, right ? 1 : 0) * 13 * still : 0;
      const turn = fold ? boneQuat([r.rest![0] + fold[0], r.rest![1] + fold[1], r.rest![2] + fold[2] + (right ? -flick : flick)]) : r.q;
      const e = new THREE.Euler().setFromQuaternion(q1.copy(q2).multiply(turn), 'ZYX'), rest = r.rest ?? [0, 0, 0];
      out[r.bone] = { rot: [-e.x * deg - rest[0], -e.y * deg - rest[1], e.z * deg - rest[2]] };
      parent.multiply(q2.setFromUnitVectors(r.dir, v2)).multiply(r.q);
    });
  });
  out[skirtKey] = { pos: [...clothOnBody(cloth, from.skirt)] };
  return out;
};
/** 裙子的布点夹在骨骼表里一起传（模型里没有这根骨骼，画模型时不认它），酒狐.tsx 拿去画布 */
export const skirtKey = 'SkirtCloth';

/** 全身骨骼直接给的动作：人站在原点、朝 0 度，脚下是地。头发照胯和头各自朝哪垂 */
const figureOfBones = (bones: Readonly<Record<string, BonePose>>): Figure => {
  const at = boneMatrixTable(modelBones, ['Head', 'UpBody', 'DownBody'], bones), facing = (bone: string) => vec().set(0, 0, -1).transformDirection(at(bone)), turnOf = (bone: string) => { const f = facing(bone); return Math.atan2(-f.x, -f.z) * deg; };
  const hips = turnOf('DownBody'), chest = vec().set(0, 1, 0).transformDirection(at('UpBody')), front = facing('UpBody').setY(0).normalize();
  return { loc: still3, root: still3, yaw: 0, pitch: 0, bones, heading: lerp(hips, nearest(hips, turnOf('Head')), 0.6), bend: Math.max(0, Math.atan2(chest.dot(front), chest.y) * deg), ears: [still3, still3], aloft: 0, onGround: true, ribbonsOut: true };
};

const figures = new WeakMap<object, FigureAt>();
/**
 * 这一刻头发、尾巴、耳朵、飘带、袖子各转多少，和裙子的布点，盖在姿势的骨骼上。stateAt 给任意一刻的站位；t 场里的秒；windAt 那一刻的风（格/秒，场景坐标），不给就是没风。
 * stateAt、windAt 每次传同一个函数，连着出图时接着上一帧往下算；每次现写一个箭头函数，结果一样，只是每帧都从一两秒前算起
 */
export const foxFlow = (stateAt: (t: number) => FoxMoment, t: number, windAt: WindAt = calm): Record<string, BonePose> => {
  const figureAt = figures.get(stateAt) ?? ((x: number) => figureOf(stateAt(x)));
  figures.set(stateAt, figureAt);
  return flowOf(figureAt, stateAt, t, windAt);
};
/** 同上，全身骨骼直接给的那种（结算那支舞）：t 是动作自己的秒，windAt 按她的坐标（原点是脚下，朝 +Y），swish 尾巴跟着拍子自己甩 */
export const foxFlowOfBones = (bonesAt: (t: number) => Readonly<Record<string, BonePose>>, t: number, windAt: WindAt = calm, swish?: Swish): Record<string, BonePose> => {
  const figureAt = figures.get(bonesAt) ?? ((x: number) => figureOfBones(bonesAt(x)));
  figures.set(bonesAt, figureAt);
  return flowOf(figureAt, bonesAt, t, windAt, swish);
};
