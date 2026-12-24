// 亚波伦拉天启长弓的几何（纯数据、纯函数）：上身拧开，左手推弓、右手拉弦，两只手都在箭那条线上，弓照箭的方向摆。身体坐标同 亚波伦骨架.ts。
// 招式表里记成四样：held 手里是什么、string [弦拉开几成, 满弦那一闪]、arrow 箭往哪飞、bow 对准场景里的哪一点（对准时上身、头、两只手整套跟着转，她自己的朝向不动，左右各能扫六十来度）。
import { mulMat3, mulMat3Vec, type Mat3 } from '@engine/anim/BVH.ts';
import { slerpDir } from '@engine/core/机位.ts';
import { clamp, deg, lerp } from '@engine/core/数学.ts';
import type { V3 } from '@engine/core/坐标.ts';
import type { BonePose } from '@engine/model/基岩模型.tsx';
import { vAdd, vAddScaled, vCross, vNorm, vRotate, vScale, vSub } from '@库/特效/拔刀剑剑技/共用.ts';
import { boneMatrix, boneRot, dirIntoTorso, fromScene, mixRot, reachTo, restOf, toBody, torsoOf, transpose, wandLine, type Bones, type Place, type Torso } from './亚波伦骨架.ts';

/** 贴图（24×24 一格）放大到多大；弓高约 1.3 格。弓照这个比例画在 物品/天启长弓.tsx */
export const bowScale = 1.05;
/** 沿箭的方向从握把那颗珠子量（格）：箭尖在前面多远，搭箭的地方在后面多远（弦松着、拉满）。照贴图上的像素量 */
export const bowReach = { tip: 0.37, loose: 0.489, drawn: 0.711 } as const;

/** 手里拿着什么，招式表里记成 held 的一个数 */
export const inHands = { wand: 0, nothing: 1, bow: 2 } as const;
export type InHand = keyof typeof inHands;
/** 杖和弓的姿势之间过渡时这个数从 0 走到 2：正中间那一两帧两手空着，藏在换家伙的烟里。和两手空着的姿势之间过渡：离开空手一动就有，回到空手快到位才没，烟、碎掉的火星对着那一刻 */
export const heldBy = (bones: Bones): InHand => { const n = bones.held?.pos?.[0] ?? 0; return n < 0.9 ? 'wand' : n <= 1.1 ? 'nothing' : 'bow'; };
export const holding = (pose: Bones, what: InHand): Bones => ({ ...pose, held: { pos: [inHands[what]] } });

/** 弦拉开几成时搭箭的地方离握把多远。手是方块，手心比搭箭的地方靠前一点正好盖住 */
const pullTo = (draw: number) => lerp(bowReach.loose, bowReach.drawn, draw) - lerp(0.03, 0.07, draw);
/** 对着正前方时：两肩之间那一点、左手心离它多远（往右、往前、往上） */
const chest: V3 = [0, 0, 1.33], push: V3 = [0.15, 0.6, -0.01];
const worldUp: V3 = [0, 0, 1];
/** 往 dir（身体坐标的方向）拉开弓：上身往右拧开约 74 度，两只手都在箭那条线上；再少拧一点，右手离右肩太近，折不进去 */
export type Archer = { torso: Torso; hip: number; look: readonly [number, number, number]; hand: V3; left: V3; elbow: V3; elbowL: V3 };
export const archer = (dir: V3, draw: number): Archer => {
  const d = vNorm(dir), turn = deg(Math.atan2(d[0], d[1])), rise = deg(Math.asin(clamp(d[2], -1, 1))), right = vNorm(vCross(d, worldUp)), up = vCross(right, d);
  const along = (x: number, y: number, z: number): V3 => vAdd(vScale(right, x), vAdd(vScale(d, y), vScale(up, z))), left = vAdd(chest, along(...push));
  return {
    torso: { bend: 4, turn: 74 + turn }, hip: 18 + 0.6 * turn, look: [turn, rise, -5], left, hand: vAddScaled(left, d, -pullTo(draw)),
    elbow: along(0.8, -0.6, 0.25), elbowL: along(-0.2, 0, -1),
  };
};

/** 箭往哪飞，记在上身坐标里：[方向 x、y、z, 几成]。不从两只手现推：弦拉满时右手贴着右肩折不到底，差着两度 */
export const arrowAlong = (dir: V3, torso: Mat3): Bones => ({ arrow: { pos: [...vNorm(dirIntoTorso(dir, torso)), 1] } });

/** 对准场景里的一点：招式表里记成 bow：[x、y、z, 转几成 0～1] */
export const aimBow = (bones: Bones, place: Place): Bones => {
  const [x, y, z, weight = 0] = bones.bow?.pos ?? [];
  if (weight <= 0) return bones;
  const target = fromScene([x!, y!, z!], bones, place), draw = bones.string?.pos?.[0] ?? 0;
  // 箭从左手心出去，不是从身子正中：先照胸口估一个方向，再照左手心在哪修一遍
  const dir = vSub(target, archer(vSub(target, chest), draw).left), pose = archer(dir, draw), torso = boneMatrix([pose.torso.bend!, pose.torso.turn!, 0]);
  const solved: Record<string, BonePose> = {
    UpBody: { rot: boneRot(torso) }, DownBody: { rot: [0, pose.hip, 0] }, Head: { rot: boneRot(mulMat3(transpose(torso), boneMatrix([-pose.look[1], pose.look[0], pose.look[2]]))) },
    ...reachTo('R', { torso, at: pose.hand, pole: pose.elbow }), ...reachTo('L', { torso, at: pose.left, pole: pose.elbowL }),
  }, arrow = arrowAlong(dir, torso).arrow!.pos!, own = bones.arrow?.pos ?? arrow;
  return { ...bones, arrow: { pos: own.map((v, i) => lerp(v, arrow[i]!, weight)) }, ...Object.fromEntries(Object.entries(solved).map(([name, p]) => [name, { ...bones[name], rot: mixRot(bones[name]?.rot ?? [0, 0, 0], p.rot!, weight, restOf[name]) }])) };
};

export type BowLine = { /** 握把，在左手心 */ grip: V3; /** 箭尖，箭从这里出去 */ mouth: V3; /** 箭往哪飞 */ dir: V3; /** 上弓臂朝哪 */ up: V3 };
/** 弓稍微往她右边倒，拉满时弦不从脸上切过去 */
const cant = (15 * Math.PI) / 180;
/** 这一套骨骼下弓在哪（身体坐标）。画面里要准的用 她的演出.ts 的 bowAt */
export const bowLine = (bones: Bones): BowLine => {
  const { hand, left } = wandLine(bones), torso = torsoOf(bones), [x = 0, y = 0, z = 0, sure = 0] = bones.arrow?.pos ?? [], hands = vNorm(vSub(left, hand));
  const dir = sure > 0 ? slerpDir(hands, vNorm(toBody(mulMat3Vec(torso, [x, y, z]))), sure) : hands;
  return { grip: left, mouth: vAddScaled(left, dir, bowReach.tip), dir, up: vRotate(vNorm(vAddScaled(worldUp, dir, -dir[2])), dir, cant) };
};
