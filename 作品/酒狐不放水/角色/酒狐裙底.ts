// 量裙底露没露：照这一刻的骨骼和裙子，从某个方向看过去，底下那三块（UpBody 下沿，九胡.tsx 文件头）有多少没被裙子、腿、尾巴挡住。测试和调裙子时用，不进画面。
// 方向按场景算：elevation 是镜头比她高多少度，负的是从下面仰着拍；azimuth 从东边起往北转。场景里别的东西不算挡着。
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
const hidden = [0, 1, 2].map((i) => boxOf('UpBody', i));
const blockers = [...[3, 4, 5].map((i) => boxOf('UpBody', i)), ...['RightLeg', 'RightLowerLeg', 'RightFoot', 'LeftLeg', 'LeftLowerLeg', 'LeftFoot', 'Tail', 'Tail2', 'Tail3', 'Tail4', 'Tail5', 'Tail6', 'Tail7'].flatMap((n) => (model.bones.find((b) => b.name === n)!.cubes ?? []).map((_, i) => boxOf(n, i)))];
/** 底下那三块朝外的面上均匀取的点和法线（盒子自己的坐标） */
const spots = hidden.flatMap((box) => {
  const out: { box: Box; p: THREE.Vector3; n: THREE.Vector3 }[] = [], { x, y, z } = box.half;
  for (const u of [-0.8, -0.4, 0, 0.4, 0.8]) for (const v of [-0.8, -0.4, 0, 0.4, 0.8]) out.push({ box, p: new THREE.Vector3(u * x, -y - 0.02, v * z), n: new THREE.Vector3(0, -1, 0) });
  for (const u of [-0.8, 0, 0.8]) for (const w of [-0.7, 0.3]) for (const side of [-1, 1]) out.push({ box, p: new THREE.Vector3(u * x, w * y, side * (z + 0.02)), n: new THREE.Vector3(0, 0, side) });
  return out;
});
export const spotNames = spots.map(({ box, p }) => { const v = p.clone().applyMatrix4(box.at); return `(${v.x.toFixed(1)},${(v.y + 19.7).toFixed(1)},${v.z.toFixed(1)})`; });
const ray = new THREE.Ray(), hit = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();

type Bones = Readonly<Record<string, BonePose>>;
/** 把这一刻的身子和裙子摆好，回来一个函数：toward 给每个点往哪看（写进 out，返回 false 就是不算这个点），回答露出来的点占几成 */
const setUp = (stance: FoxStance, bones: Bones, nodes: ArrayLike<number>) => {
  const body = new THREE.Matrix4().makeTranslation(...(stance.loc as V3)).multiply(new THREE.Matrix4().makeRotationZ(rad(stance.yaw ?? 0))).multiply(new THREE.Matrix4().makeRotationX(rad(stance.pitch ?? 0)));
  const at = new Map<string, THREE.Matrix4>(), matrixOf = (n: string) => { let m = at.get(n); if (!m) at.set(n, (m = body.clone().multiply(skeletonMatrix(model, n, bones, JIUHU.scale)))); return m; };
  // 挡光的是布朝外那一面，离布点半像素
  const out = outwardOf(nodes), cloth = Array.from({ length: nodes.length / 3 }, (_, i) => new THREE.Vector3(...([0, 1, 2].map((k) => nodes[i * 3 + k]! + out[i * 3 + k]! * 0.5) as V3)).applyMatrix4(matrixOf('UpBody')));
  const boxes = blockers.map((x) => ({ half: new THREE.Box3(x.half.clone().negate(), x.half), back: matrixOf(x.bone).clone().multiply(x.at).invert() })), own = hidden.map((x) => ({ x, half: new THREE.Box3(x.half.clone().negate(), x.half), back: matrixOf(x.bone).clone().multiply(x.at).invert() }));
  const placed = spots.map(({ box, p, n }) => { const m = matrixOf(box.bone).clone().multiply(box.at); return { box, p: p.clone().applyMatrix4(m), n: n.clone().transformDirection(m) }; });
  return (toward: (p: THREE.Vector3, out: THREE.Vector3) => boolean, which?: number[]) => {
    const to = new THREE.Vector3();
    let seen = 0;
    for (const [index, s] of placed.entries()) {
      if (!toward(s.p, to) || s.n.dot(to) < 0.05) continue;
      ray.set(s.p, to);
      const boxed = (q: { half: THREE.Box3; back: THREE.Matrix4 }) => { const r = ray.clone().applyMatrix4(q.back); return r.intersectBox(q.half, hit) !== null; };
      if (own.some((q) => q.x !== s.box && boxed(q)) || boxes.some(boxed)) continue;
      let covered = false;
      for (let i = 0; i < cloth.length - cols && !covered; i++) {
        const right = i - (i % cols) + ((i + 1) % cols);
        covered = ray.intersectTriangle(a.copy(cloth[i]!), b.copy(cloth[right]!), c.copy(cloth[i + cols]!), false, hit) !== null || ray.intersectTriangle(a.copy(cloth[right]!), b.copy(cloth[right + cols]!), c.copy(cloth[i + cols]!), false, hit) !== null;
      }
      if (!covered) { seen++; which?.push(index); }
    }
    return seen / placed.length;
  };
};
/** 每个方向上露出来的比例（0～1）。nodes 是裙子的布点（上身骨骼的坐标），bones 是全身骨骼 */
export const exposure = (stance: FoxStance, bones: Bones, nodes: ArrayLike<number>, views: readonly (readonly [azimuth: number, elevation: number])[], which?: number[]): number[] => {
  const look = setUp(stance, bones, nodes);
  return views.map(([azimuth, elevation]) => { const to = new THREE.Vector3(Math.cos(rad(azimuth)) * Math.cos(rad(elevation)), Math.sin(rad(azimuth)) * Math.cos(rad(elevation)), Math.sin(rad(elevation))); return look((_, out) => { out.copy(to); return true; }, which); });
};
/** 从场景里的一点看过去露出来的比例。inFrame 说这一点在不在画面里，出画的不算 */
export const exposureFrom = (stance: FoxStance, bones: Bones, nodes: ArrayLike<number>, eye: V3, inFrame: (p: THREE.Vector3) => boolean = () => true): number => {
  const from = new THREE.Vector3(...eye);
  return setUp(stance, bones, nodes)((p, out) => { out.copy(from).sub(p).normalize(); return inFrame(p); });
};
