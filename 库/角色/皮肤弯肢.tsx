// 皮肤弯肢：骨架（骨架.tsx）上用皮肤方盒（engine/model/贴图方盒.tsx 的 TexBox 那套展开）画的手臂、腿，在肘、膝处连续地弯过去（弯法 库/角色/弯折.ts）。
// 给应力转动的追兵两人用：原来四肢是整根 4×4×12 的方盒，肘、膝的角只挪手里的东西、肢体不弯，跑起来腿像竞走（用户 12-02「移动方式还是竞走？」）。
// 整根肢体画在上臂 / 大腿的插槽里（骨架的 forearm、shin 插槽不用）；下段绕的铰链就是骨架的肘、膝（肢体中线上），
// 所以手里的东西（骨架的 handR / handL 插槽、handMatrix）和画出来的前臂对得上，髋高（骨架的 hipHeight）和画出来的小腿对得上。
// 贴图展开、材质（粗糙 0.9、双面、外层 alphaTest 0.5、受伤变红）照 TexBox 和 追兵.tsx 的 Skin；角 = 0 时几何和 TexBox 一样（弯折 原样返回）。
import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { gameToScene } from '../../engine/core/坐标.ts';
import { rad } from '../../engine/core/数学.ts';
import type { V3 } from '../../engine/model/parts.tsx';
import { applyHurtOverlay, entityTexture } from '../../engine/model/贴图方盒.tsx';
import type { Png } from '../../engine/model/贴图.ts';
import { bend, trianglesToArrays, type BendJoint, type Triangle, type Vertex } from './弯折.ts';

/** 一个皮肤方盒，写法同 追兵.tsx 的 Skin：px = [宽, 高, 深]（像素），uv = 展开图左上角，p = 盒心在插槽里的位置，grow = 外层每边凸出多少像素 */
export type SkinBox = { px: readonly [number, number, number]; uv: readonly [number, number]; p: V3; grow?: number };

// 骨架的肘、膝在弯折坐标里（y 顺着肢体往下、z 往后，原点在肩、髋关节）：肘在肩下 4 像素、膝在髋下 6 像素，铰链都在肢体中线上（同 骨架.tsx 的 ELBOW、THIGH）。
// 弯曲区上下各 2 像素，同 亚波伦不放水 史蒂夫关节.ts（用户 12-01 看过那边的连续弯曲）
export const figureJoints = {
  elbow: { cut: 4, hingeZ: 0, halfWidth: 2 },
  knee: { cut: 6, hingeZ: 0, halfWidth: 2 },
} as const satisfies Record<string, BendJoint>;
/** 骨架的关节角（度）→ 弯折的角（弧度，正 = 下段往后）：膝往后弯是正，肘往前弯是负 */
export const kneeBend = (kneeDeg: number) => rad(kneeDeg);
export const elbowBend = (elbowDeg: number) => -rad(elbowDeg);

// 插槽坐标（骨架：肢体沿 −Z、前 +Y、右手 +X）和弯折坐标（x、y 往下、z 往后）互换：(x, y, z)弯 = (−x, −z, −y)插槽，是个转动（行列式 1），法线照转。
// Skin 把 TexBox 绕 Z 转了 180° 再放到 p：插槽 = (p.x − x, p.y − y, p.z + z)盒，合起来 弯 = (x − p.x, −(p.z + z), y − p.y)盒
const toBendFrame = (box: SkinBox, local: readonly number[]): number[] => [local[0]! - box.p[0], -(box.p[2] + local[2]!), local[1]! - box.p[1]];
// 盒的法线 → 弯折坐标：(x, y, z) → (x, −z, y)，和游戏到场景是同一个转动
const normalToBend = (n: readonly number[]): number[] => gameToScene(n);
const BEND_TO_SLOT = new THREE.Matrix4().set(-1, 0, 0, 0, 0, 0, -1, 0, 0, -1, 0, 0, 0, 0, 0, 1);

/** 皮肤方盒 → 三角（弯折坐标）：六个面的角、贴图坐标照 TexBox 的 face（同一套展开） */
export const skinBoxTriangles = (tex: { w: number; h: number }, boxes: readonly SkinBox[]): Triangle[] => {
  const triangles: Triangle[] = [];
  for (const box of boxes) {
    const grow = box.grow ?? 0;
    const [width, height, depth] = box.px;
    const [u0, v0] = box.uv;
    const [hx, hy, hz] = [(width + 2 * grow) / 2, (depth + 2 * grow) / 2, (height + 2 * grow) / 2];
    const face = (corners: V3[], normal: V3, x: number, y: number, fw: number, fh: number) => {
      const [ua, ub, va, vb] = [x / tex.w, (x + fw) / tex.w, y / tex.h, (y + fh) / tex.h];
      const uvs = [[ua, va], [ub, va], [ub, vb], [ua, vb]];
      const n = normalToBend(normal);
      const [a, b, c, d] = corners.map((corner, i): Vertex => ({ p: toBendFrame(box, corner), uv: uvs[i]!, n })) as [Vertex, Vertex, Vertex, Vertex];
      triangles.push([a, c, b], [a, d, c]);
    };
    const y1 = v0 + depth;
    face([[-hx, hy, hz], [-hx, -hy, hz], [-hx, -hy, -hz], [-hx, hy, -hz]], [-1, 0, 0], u0, y1, depth, height);
    face([[-hx, -hy, hz], [hx, -hy, hz], [hx, -hy, -hz], [-hx, -hy, -hz]], [0, -1, 0], u0 + depth, y1, width, height);
    face([[hx, -hy, hz], [hx, hy, hz], [hx, hy, -hz], [hx, -hy, -hz]], [1, 0, 0], u0 + depth + width, y1, depth, height);
    face([[hx, hy, hz], [-hx, hy, hz], [-hx, hy, -hz], [hx, hy, -hz]], [0, 1, 0], u0 + depth + width + depth, y1, width, height);
    face([[-hx, hy, hz], [hx, hy, hz], [hx, -hy, hz], [-hx, -hy, hz]], [0, 0, 1], u0 + depth, v0, width, depth);
    face([[-hx, -hy, -hz], [hx, -hy, -hz], [hx, hy, -hz], [-hx, hy, -hz]], [0, 0, -1], u0 + depth + width, v0, width, depth);
  }
  return triangles;
};

const materialCache = new Map<string, THREE.MeshStandardMaterial>();
// 同 TexBox：粗糙 0.9、双面；外层透明处按 alphaTest 丢掉；受伤照原版混红
const skinMaterial = (tex: Png, alphaTest: number, hurt: boolean) => {
  const map = entityTexture(tex);
  const key = `${map.uuid}|${alphaTest}|${hurt ? 1 : 0}`;
  let mat = materialCache.get(key);
  if (!mat) {
    mat = new THREE.MeshStandardMaterial({ map, roughness: 0.9, alphaTest, transparent: false, side: THREE.DoubleSide });
    if (hurt) applyHurtOverlay(mat);
    materialCache.set(key, mat);
  }
  return mat;
};

const BentLayer: React.FC<{ triangles: readonly Triangle[]; material: THREE.Material; joint: BendJoint; angle: number }> = ({ triangles, material, joint, angle }) => {
  const geometry = useMemo(() => {
    const { upper, lower } = bend(triangles, { ...joint, angle });
    const { positions, normals, uv } = trianglesToArrays([upper, lower]);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    return g;
  }, [triangles, joint, angle]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return <mesh geometry={geometry} material={material} castShadow receiveShadow />;
};

/** 一根会弯的皮肤肢体，放在骨架的 armR / armL / legR / legL 插槽里。boxes：本体和外层的方盒（同 Skin 的参数）；angle：弯折的角（弧度，用 kneeBend / elbowBend 换） */
export const SkinBendLimb: React.FC<{ tex: Png; boxes: readonly SkinBox[]; joint: BendJoint; angle: number; hurt?: boolean }> = ({ tex, boxes, joint, angle, hurt = false }) => {
  const inner = useMemo(() => skinBoxTriangles(tex, boxes.filter((b) => !(b.grow ?? 0))), [tex, boxes]);
  const outer = useMemo(() => skinBoxTriangles(tex, boxes.filter((b) => (b.grow ?? 0) > 0)), [tex, boxes]);
  return (
    <group matrix={BEND_TO_SLOT} matrixAutoUpdate={false}>
      {inner.length > 0 && <BentLayer triangles={inner} material={skinMaterial(tex, 0, hurt)} joint={joint} angle={angle} />}
      {outer.length > 0 && <BentLayer triangles={outer} material={skinMaterial(tex, 0.5, hurt)} joint={joint} angle={angle} />}
    </group>
  );
};
