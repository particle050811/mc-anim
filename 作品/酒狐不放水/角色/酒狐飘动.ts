// 酒狐身上跟着动的东西：长发、侧发、刘海、耳朵、尾巴、腰前蝴蝶结的飘带。身子怎么动是编排给的，这些照物理往后拖、停下来荡几下再收住。
// 做法：每一节当成一根一头钉在上一节末端的小棍，弹回它该在的方向，被风和自己跑起来的风吹着；从前 1.4 秒走到这一刻，步子对齐全局的 1/60 秒，所以只看时间，单独算任何一帧都一样。
// 一节接一节地传，下一节总比上一节晚，像鞭子。喂进去的速度先压到 speedCap 以内：真按七十米每秒、姿势两三帧甩过去那么算，头发会甩穿脑袋、一帧一个样。
// 位置一下跳出去（瞬移、换场）就连人带头发整个搬过去，不甩。
import * as THREE from 'three';
import { clamp01, lerp, mod, rad, smoothstep01 } from '@engine/core/数学.ts';
import type { V3 } from '@engine/core/坐标.ts';
import type { BonePose } from '@engine/model/基岩模型.tsx';
import { boneEuler } from '@engine/model/基岩骨骼.ts';
import { JIUHU } from '@库/角色/九胡.tsx';
import { earFold, foxStance, foxTrunk } from './酒狐骨骼.ts';
import type { FoxPose } from './酒狐姿势.ts';

export type FoxMoment = { loc: V3; yaw: number; pose: FoxPose };

/** 往前算多久、多长一个采样、一个采样里走几小步 */
const memorySec = 1.4, sampleSec = 1 / 60, substeps = 3;
/** 喂进去的速度上限；一个采样里超过这么快、转过这么多就当成瞬移 */
const speedCap = 10, cutSpeed = 150, cutTurn = Math.cos(rad(60) / 2);

type Anchor = 'head' | 'body' | 'chest';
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
  /** 不自己算，跟着第一条（正中那束长发）走，慢半拍、散开一点：一头长发是一整片，三束各飞各的像长了几根刺 */
  beside?: boolean;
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
const chains: readonly Chain[] = [
  {
    anchor: 'head', arm: 0.25, phase: 0, rate: 6.5, keepBehind: true, stream: 0.75,
    links: [
      { ...strand[0]!, bone: 'LongHair', pivot: [0, 30.66069, 5.17354], limit: [34, 34, 90, 10], sway: 2.5 },
      { ...strand[1]!, bone: 'LongHair2', pivot: [0, 26.20952, 5.93164], rest: [10, 0, 0], end: [0, 19.4, 6.4], limit: [30, 30, 42, 28], sway: 3.5 },
    ],
  },
  { anchor: 'head', arm: 0.25, phase: 0.5, rate: 7.1, beside: true, links: longHair },
  { anchor: 'head', arm: 0.25, phase: -0.5, rate: 6.9, beside: true, links: longHair.map((l) => mirrorLink(l, l.bone.replace('Right', 'Left'))) },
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
  { anchor: 'chest', arm: 0.2, phase: 0.8, rate: 8.1, links: ribbon },
  { anchor: 'chest', arm: 0.2, phase: 2.1, rate: 7.7, links: [mirrorLink(ribbon[0]!, 'bowL1'), mirrorLink(ribbon[1]!, 'bowL2')] },
];

// ── 模型坐标：文件的 x 反过来；骨骼里 Y 朝上、正面 −Z（基岩模型.tsx 文件头） ──
const px = JIUHU.scale;
const local = (p: Px) => new THREE.Vector3(-p[0], p[1], p[2]);
const between = (from: Px, to: Px) => local(to).sub(local(from));
const boneQuat = (rot: readonly number[]) => new THREE.Quaternion().setFromEuler(boneEuler(rot as number[]));
/** 一节算好的常量：静止时在上一节坐标里朝哪（dir）、自带的转、到下一节关节的位移、偏转用的两根轴、站直时在模型里朝哪 */
type Rod = Link & { q: THREE.Quaternion; dir: THREE.Vector3; next: THREE.Vector3; side: THREE.Vector3; out: THREE.Vector3; bind: THREE.Vector3; length: number };
type Rig = Omit<Chain, 'links'> & { root: THREE.Vector3; rods: readonly Rod[] };
const anchorPivot: Record<Anchor, Px> = { head: [0, 31.7, 0], body: [0, 19.7, 0], chest: [0, 23.9644, 0] };
const rigs: readonly Rig[] = chains.map(({ links, ...chain }) => {
  const bound = new THREE.Quaternion();
  const rods = links.map((l, i): Rod => {
    const q = boneQuat(l.rest ?? [0, 0, 0]), next = links[i + 1] ? between(l.pivot, links[i + 1]!.pivot) : l.end ? between(l.pivot, l.end) : new THREE.Vector3();
    const dir = (l.aim ? new THREE.Vector3(...l.aim) : next.clone().applyQuaternion(q)).normalize();
    const side = new THREE.Vector3(1, 0, 0).addScaledVector(dir, -dir.x).normalize(), out = dir.clone().cross(side);
    const bind = dir.clone().applyQuaternion(bound);
    bound.multiply(q);
    return { ...l, q, dir, next, side, out, bind, length: Math.max(1, next.length()) * px };
  });
  return { ...chain, root: between(anchorPivot[chain.anchor], links[0]!.pivot), rods };
});

/** 一个采样：三处挂点相对脚底的位置和朝向、脚底在哪、脸朝哪 */
type Sample = { p: Record<Anchor, THREE.Vector3>; q: Record<Anchor, THREE.Quaternion>; loc: V3; heading: number; pose: FoxPose };
const upright = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2);
const zAxis = new THREE.Vector3(0, 0, 1), xAxis = new THREE.Vector3(1, 0, 0);
const sampleOf = (m: FoxMoment): Sample => {
  const stance = foxStance([0, 0, 0], m.yaw, m.pose), trunk = foxTrunk(m.pose);
  const q = new THREE.Quaternion().setFromAxisAngle(zAxis, rad(m.yaw)).multiply(new THREE.Quaternion().setFromAxisAngle(xAxis, rad(m.pose.pitch))).multiply(upright);
  const p = new THREE.Vector3(...(stance.loc as V3));
  const step = (offset: THREE.Vector3, rot: readonly number[]) => { p.add(offset.multiplyScalar(px).applyQuaternion(q)); q.multiply(boneQuat(rot)); };
  step(new THREE.Vector3(0, 25, 0), trunk.AllBody.rot);
  step(new THREE.Vector3(0, 19.7 - 25, 0), trunk.UpBody.rot);
  const body = { p: p.clone(), q: q.clone() };
  const chest = { p: new THREE.Vector3(0, (23.9644 - 19.7) * px, 0).applyQuaternion(q).add(p), q: body.q };
  step(new THREE.Vector3(0, 31.7 - 19.7, 0), trunk.Head.rot);
  return { p: { head: p, body: body.p, chest: chest.p }, q: { head: q, body: body.q, chest: chest.q }, loc: m.loc, heading: m.yaw + m.pose.twist * 0.6 + m.pose.head[1] * 0.6, pose: m.pose };
};
/** 和 b 同一个朝向、离 a 最近的度数 */
const nearest = (a: number, b: number) => a + mod(b - a + 180, 360) - 180;

/** 压到 speedCap 以内，方向不变 */
const capped = (v: THREE.Vector3) => v.multiplyScalar(1 / Math.sqrt(1 + (v.length() / speedCap) ** 2));

const vec = () => new THREE.Vector3(), quat = () => new THREE.Quaternion();
const v1 = vec(), v2 = vec(), v3 = vec(), v4 = vec(), joint = vec(), target = vec(), wind = vec(), travel = vec(), wake = vec(), flow = vec(), pull3 = vec();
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

/** 一节的末端：x、v 是按 arm 长的小棍算的位置和速度，aim 是上一步该在的位置，rest、d 是没人碰时和现在的方向（场景坐标） */
type Tip = { x: THREE.Vector3; v: THREE.Vector3; aim: THREE.Vector3; rest: THREE.Vector3; d: THREE.Vector3; ready: boolean };
const fresh = (): Tip => ({ x: vec(), v: vec(), aim: vec(), rest: vec(), d: vec(), ready: false });
/** 后背的表面离脊柱多远（像素），头发末端不许比这更靠里 */
const backSkin = 3.4;
type Body = { p: THREE.Vector3; q: THREE.Quaternion };

/** 走一小步。base：第一节关节算到哪了（压过速度的），real：它真在哪（相对脚底，算会不会钻进后背用）；h 秒 */
const stepChain = (rig: Rig, tips: Tip[], lead: readonly Tip[], q: THREE.Quaternion, heading: number, base: THREE.Vector3, real: THREE.Vector3, body: Body, h: number, pull: number) => {
  joint.copy(base);
  parent.copy(q);
  q2.setFromAxisAngle(zAxis, rad(heading)).multiply(upright);
  const off = v4.copy(real).sub(base).clone();
  for (let i = 0; i < rig.rods.length; i++) {
    const r = rig.rods[i]!, tip = tips[i]!, L = rig.arm;
    // 该朝哪：跟着上一节的、和自己往下垂的，按 hang 混；跑起来往身后拉直
    target.copy(r.dir).applyQuaternion(parent);
    if (r.hang > 0) target.lerp(v1.copy(r.bind).applyQuaternion(q2), r.hang).normalize();
    if (rig.stream) target.lerp(wake, rig.stream * pull * Math.min(1, 0.55 + 0.25 * i)).normalize();
    tip.rest.copy(target);
    if (rig.beside) {
      // 正中那束偏了多少，照样偏过去；晚一点到
      target.applyQuaternion(q1.setFromUnitVectors(lead[i]!.rest, lead[i]!.d));
      if (!tip.ready) { tip.d.copy(target); tip.ready = true; }
      v1.copy(tip.d).lerp(target, 1 - Math.exp(-h * (20 - 5 * i))).normalize();
    } else {
      v2.copy(joint).addScaledVector(target, L);
      if (!tip.ready) { tip.x.copy(v2); tip.v.set(0, 0, 0); tip.aim.copy(v2); tip.d.copy(target); tip.ready = true; }
      const { x, v, aim } = tip;
      v3.copy(v2).sub(aim).divideScalar(h); // 目标自己走多快
      aim.copy(v2);
      v4.copy(v2).sub(x).multiplyScalar(r.stiff).addScaledVector(v, -r.damp - r.air).addScaledVector(v3, r.damp).addScaledVector(wind, r.air);
      v.addScaledVector(v4, h);
      v1.copy(x).addScaledVector(v, h).sub(joint).normalize();
      const swung = tip.d.angleTo(v1), most = r.quick * h;
      if (swung > most) v1.lerpVectors(tip.d, v1, most / swung).normalize();
    }
    // 夹在能去的范围里；头发末端不许钻进后背
    q1.copy(parent).invert();
    confine(r, v1.applyQuaternion(q1)).applyQuaternion(parent);
    if (rig.keepBehind) {
      v4.copy(joint).add(off).addScaledVector(v1, r.length).sub(body.p).applyQuaternion(q1.copy(body.q).invert());
      const y = v4.y / px + 19.7, need = backSkin * px - v4.z;
      if (y < 31 && y > 12 && need > 0 && Math.abs(v4.x) < 5.5 * px) { v4.z += need; v1.copy(v4.applyQuaternion(body.q).add(body.p).sub(joint).sub(off)).normalize(); }
    }
    if (!rig.beside) {
      v4.copy(joint).addScaledVector(v1, L);
      tip.v.copy(v4).sub(tip.x).divideScalar(h);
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

/** 这一刻头发、尾巴、耳朵、飘带各转多少，盖在姿势的骨骼上。stateAt 给任意一刻的站位；t 场里的秒；windAt 那一刻的风（格/秒，场景坐标），不给就是没风 */
export const foxFlow = (stateAt: (t: number) => FoxMoment, t: number, windAt?: (t: number) => V3): Record<string, BonePose> => {
  const first = Math.floor((t - memorySec) / sampleSec), last = Math.floor(t / sampleSec + 1e-6);
  const tips = rigs.map((r) => r.rods.map(fresh));
  const rootOf = (s: Sample, rig: Rig) => vec().copy(rig.root).multiplyScalar(px).applyQuaternion(s.q[rig.anchor]).add(s.p[rig.anchor]);
  let from = sampleOf(stateAt(first * sampleSec)), now = first * sampleSec, speed = 0, roots = rigs.map((r) => rootOf(from, r));
  const bases = roots.map((r) => r.clone()), q = quat(), real = vec(), body: Body = { p: vec(), q: quat() };
  for (let n = first + 1; n <= last + 1; n++) {
    const end = Math.min(t, n * sampleSec), span = end - now;
    if (span < 1e-6) break;
    const to = sampleOf(stateAt(end)), nextRoots = rigs.map((r) => rootOf(to, r));
    travel.set(to.loc[0] - from.loc[0], to.loc[1] - from.loc[1], to.loc[2] - from.loc[2]).divideScalar(span);
    const raw = travel.length();
    if (raw > cutSpeed || Math.abs(from.q.body.dot(to.q.body)) < cutTurn) rigs.forEach((rig, c) => carry(rig, tips[c]!, from.q[rig.anchor], to.q[rig.anchor], bases[c]!));
    else {
      // 迎面的气流 = 风减去她自己的速度：站着吹大风和自己跑起来是一回事
      const blow = windAt?.(end) ?? still3;
      flow.set(blow[0], blow[1], blow[2]).sub(travel);
      if (flow.length() > 0.1) wake.copy(flow).normalize().addScaledVector(zAxis, 0.12).normalize();
      const pace = capped(flow).length(), pull = smoothstep01((pace - 3) / 6), h = span / substeps;
      wind.copy(capped(v1.copy(travel))).add(flow);
      // 挂点怎么走：走位加上身子自己的摆动，一起压到上限以内；跑步一颠一颠的上下几乎不传过去，不然尾巴每一步都甩过头顶
      const drive = rigs.map((_, c) => {
        pull3.copy(nextRoots[c]!).sub(roots[c]!).divideScalar(span);
        const v = travel.clone().add(pull3.set(pull3.x * 0.7, pull3.y * 0.7, pull3.z * lerp(0.7, 0.06, pull)));
        return capped(v);
      });
      for (let k = 1; k <= substeps; k++) {
        const u = k / substeps;
        body.p.copy(from.p.body).lerp(to.p.body, u);
        body.q.copy(from.q.body).slerp(to.q.body, u);
        const heading = lerp(from.heading, nearest(from.heading, to.heading), u);
        rigs.forEach((rig, c) => {
          q.copy(from.q[rig.anchor]).slerp(to.q[rig.anchor], u);
          stepChain(rig, tips[c]!, tips[0]!, q, heading, bases[c]!.addScaledVector(drive[c]!, h), real.copy(roots[c]!).lerp(nextRoots[c]!, u), body, h, pull);
        });
      }
      speed += (pace - speed) * (1 - Math.exp(-span * 9));
    }
    from = to;
    roots = nextRoots;
    now = end;
  }
  // 换成骨骼转角：再叠上站着的轻摆、跑起来的抖
  const out: Record<string, BonePose> = {}, fast = smoothstep01(clamp01((speed - 3.5) / 5)), still = 1 - 0.8 * fast;
  rigs.forEach((rig, c) => {
    parent.copy(from.q[rig.anchor]);
    rig.rods.forEach((r, i) => {
      const tip = tips[c]![i]!, wave = t * rig.rate * Math.PI * 2 - i * 1.15 + rig.phase * 2;
      const idle = r.sway * still * Math.sin(t * 1.4 - i * 0.6 + rig.phase) + (rig.wag ?? 0) * fast * Math.sin(t * 14 - i * 0.75), shake = r.flutter * fast;
      v1.copy(tip.d).applyQuaternion(q1.copy(parent).invert());
      v2.copy(v1);
      v1.addScaledVector(r.side, rad(idle + shake * Math.sin(wave))).addScaledVector(r.out, rad(shake * 0.7 * Math.sin(wave * 0.83 + 1.3) + idle * 0.25)).normalize();
      q2.setFromUnitVectors(r.dir, confine(r, v1));
      const isEar = r.aim !== undefined, right = r.bone.startsWith('Right');
      const fold = isEar ? earFold(from.pose, right ? 'R' : 'L') : undefined, flick = isEar ? twitch(t, right ? 1 : 0) * 13 * still : 0;
      const turn = fold ? boneQuat([r.rest![0] + fold[0], r.rest![1] + fold[1], r.rest![2] + fold[2] + (right ? -flick : flick)]) : r.q;
      const e = new THREE.Euler().setFromQuaternion(q1.copy(q2).multiply(turn), 'ZYX'), rest = r.rest ?? [0, 0, 0];
      out[r.bone] = { rot: [-e.x * deg - rest[0], -e.y * deg - rest[1], e.z * deg - rest[2]] };
      parent.multiply(q2.setFromUnitVectors(r.dir, v2)).multiply(r.q);
    });
  });
  return out;
};
