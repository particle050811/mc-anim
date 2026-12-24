// 量裙底露没露：照这一刻的骨骼和裙子，从某个方向、某一点看过去，底下那三块（UpBody 下沿，九胡.tsx 文件头）和大腿根有多少没被裙子、腿、尾巴挡住。测试和调裙子时用，不进画面。
// 方向按场景算：elevation 是镜头比她高多少度，负的是从下面仰着拍；azimuth 从东边起往北转。手、刀、场景里别的东西不算挡着，围裙也不算，所以比画面里看到的只多不少。
import * as THREE from 'three';
import { JIUHU } from '@库/角色/九胡.tsx';
import type { V3 } from '@engine/core/坐标.ts';
import { rad } from '@engine/core/数学.ts';
import type { BedrockBone, BonePose } from '@engine/model/基岩模型.tsx';
import { boneEuler } from '@engine/model/基岩骨骼.ts';
import { skeletonMatrix } from '@engine/model/基岩正解.ts';
import foxModel from 'asset:模型/角色/九胡';
import type { FoxStance } from '../物品/双刀/握刀.tsx';
import { outwardOf, skirtCols as cols } from './酒狐裙子.ts';

const model = foxModel as unknown as { bones: BedrockBone[] };
type Box = { bone: string; half: THREE.Vector3; at: THREE.Matrix4 };
/** 骨骼上第几块方盒：中心和朝向（骨骼自己的坐标）、半边长 */
const boxOf = (bone: string, i: number): Box => {
  const b = model.bones.find((x) => x.name === bone)!, c = b.cubes![i]!, inf = c.inflate ?? 0, half = new THREE.Vector3(c.size[0] / 2 + inf, c.size[1] / 2 + inf, c.size[2] / 2 + inf);
  const middle = new THREE.Matrix4().makeTranslation(-(c.origin[0] + c.size[0] / 2), c.origin[1] + c.size[1] / 2, c.origin[2] + c.size[2] / 2), pivot = c.pivot ?? [0, 0, 0];
  const turned = c.rotation ? new THREE.Matrix4().makeTranslation(-pivot[0], pivot[1], pivot[2]).multiply(new THREE.Matrix4().makeRotationFromEuler(boneEuler(c.rotation))).multiply(new THREE.Matrix4().makeTranslation(pivot[0], -pivot[1], -pivot[2])) : new THREE.Matrix4();
  return { bone, half, at: new THREE.Matrix4().makeTranslation(b.pivot[0], -b.pivot[1], -b.pivot[2]).multiply(turned).multiply(middle) };
};
const under = [0, 1, 2].map((i) => boxOf('UpBody', i)), thighs = ['RightLeg', 'LeftLeg'].map((n) => boxOf(n, 0));
const solid: readonly Box[] = [
  ...under, ...thighs, ...[3, 4, 5].map((i) => boxOf('UpBody', i)),
  ...['RightLowerLeg', 'RightFoot', 'LeftLowerLeg', 'LeftFoot', 'Tail', 'Tail2', 'Tail3', 'Tail4', 'Tail5', 'Tail6', 'Tail7'].flatMap((n) => (model.bones.find((b) => b.name === n)!.cubes ?? []).map((_, i) => boxOf(n, i))),
];
/** 量的点：在哪块方盒上，位置和法线（盒子自己的坐标） */
type Spot = { box: Box; p: THREE.Vector3; n: THREE.Vector3 };
const even = [-0.8, -0.4, 0, 0.4, 0.8], spot = (box: Box, x: number, y: number, z: number, nx: number, ny: number, nz: number): Spot => ({ box, p: new THREE.Vector3(x + 0.02 * nx, y + 0.02 * ny, z + 0.02 * nz), n: new THREE.Vector3(nx, ny, nz) });
/** 底下那三块：朝下的面、前后两面 */
const underSpots = under.flatMap((box) => { const { x, y, z } = box.half; return [...even.flatMap((u) => even.map((v) => spot(box, u * x, -y, v * z, 0, -1, 0))), ...[-0.8, 0, 0.8].flatMap((u) => [-0.7, 0.3].flatMap((w) => [-1, 1].map((s) => spot(box, u * x, w * y, s * z, 0, 0, s))))]; });
/** 大腿根：大腿上半截的四面 */
const rootSpots = thighs.flatMap((box) => { const { x, y, z } = box.half; return [0.15, 0.45, 0.75].flatMap((w) => [-0.7, 0, 0.7].flatMap((u) => [-1, 1].flatMap((s) => [spot(box, u * x, w * y, s * z, 0, 0, s), spot(box, s * x, w * y, u * z, s, 0, 0)]))); });
const ray = new THREE.Ray(), hit = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();

type Bones = Readonly<Record<string, BonePose>>;
/** 露出来几成（0～1）：底下那三块、大腿根 */
export type Seen = { under: number; root: number };
/** 把这一刻的身子和裙子摆好，回来一个函数：toward 给每个点往哪看（写进 out，返回 false 就是不算这个点） */
const setUp = (stance: FoxStance, bones: Bones, nodes: ArrayLike<number>) => {
  const body = new THREE.Matrix4().makeTranslation(...(stance.loc as V3)).multiply(new THREE.Matrix4().makeRotationZ(rad(stance.yaw ?? 0))).multiply(new THREE.Matrix4().makeRotationX(rad(stance.pitch ?? 0)));
  const at = new Map<string, THREE.Matrix4>(), matrixOf = (n: string) => { let m = at.get(n); if (!m) at.set(n, (m = body.clone().multiply(skeletonMatrix(model, n, bones, JIUHU.scale)))); return m; };
  // 布一像素厚，里外两面都挡光
  const out = outwardOf(nodes), faces = [0.5, -0.5].map((d) => Array.from({ length: nodes.length / 3 }, (_, i) => new THREE.Vector3(...([0, 1, 2].map((k) => nodes[i * 3 + k]! + out[i * 3 + k]! * d) as V3)).applyMatrix4(matrixOf('UpBody'))));
  const boxes = solid.map((x) => ({ x, half: new THREE.Box3(x.half.clone().negate(), x.half), back: matrixOf(x.bone).clone().multiply(x.at).invert() }));
  const placed = (spots: readonly Spot[]) => spots.map(({ box, p, n }) => { const m = matrixOf(box.bone).clone().multiply(box.at); return { box, p: p.clone().applyMatrix4(m), n: n.clone().transformDirection(m) }; });
  const share = (spots: ReturnType<typeof placed>, toward: (p: THREE.Vector3, out: THREE.Vector3) => boolean) => {
    const to = new THREE.Vector3();
    let seen = 0;
    for (const s of spots) {
      if (!toward(s.p, to) || s.n.dot(to) < 0.05) continue;
      ray.set(s.p, to);
      let covered = false;
      for (const cloth of faces) for (let i = 0; i < cloth.length - cols && !covered; i++) {
        const right = i - (i % cols) + ((i + 1) % cols);
        covered = ray.intersectTriangle(a.copy(cloth[i]!), b.copy(cloth[right]!), c.copy(cloth[i + cols]!), false, hit) !== null || ray.intersectTriangle(a.copy(cloth[right]!), b.copy(cloth[right + cols]!), c.copy(cloth[i + cols]!), false, hit) !== null;
      }
      if (!covered && !boxes.some((q) => q.x !== s.box && ray.clone().applyMatrix4(q.back).intersectBox(q.half, hit) !== null)) seen++;
    }
    return seen / spots.length;
  };
  const [low, high] = [placed(underSpots), placed(rootSpots)];
  return { underSeen: (toward: Parameters<typeof share>[1]) => share(low, toward), rootSeen: (toward: Parameters<typeof share>[1]) => share(high, toward) };
};
/** 每个方向上露出来几成。nodes 是裙子的布点（上身骨骼的坐标），bones 是全身骨骼 */
export const exposure = (stance: FoxStance, bones: Bones, nodes: ArrayLike<number>, views: readonly (readonly [azimuth: number, elevation: number])[]): Seen[] => {
  const look = setUp(stance, bones, nodes);
  return views.map(([azimuth, elevation]) => { const to = new THREE.Vector3(Math.cos(rad(azimuth)) * Math.cos(rad(elevation)), Math.sin(rad(azimuth)) * Math.cos(rad(elevation)), Math.sin(rad(elevation))), toward = (_: THREE.Vector3, out: THREE.Vector3) => { out.copy(to); return true; }; return { under: look.underSeen(toward), root: look.rootSeen(toward) }; });
};
/** 从场景里的一点看过去露出来几成。inFrame 说这一点在不在画面里，出画的不算 */
export const exposureFrom = (stance: FoxStance, bones: Bones, nodes: ArrayLike<number>, eye: V3, inFrame: (p: THREE.Vector3) => boolean = () => true): Seen => {
  const from = new THREE.Vector3(...eye), look = setUp(stance, bones, nodes), toward = (p: THREE.Vector3, out: THREE.Vector3) => { out.copy(from).sub(p).normalize(); return inFrame(p); };
  return { under: look.underSeen(toward), root: look.rootSeen(toward) };
};
