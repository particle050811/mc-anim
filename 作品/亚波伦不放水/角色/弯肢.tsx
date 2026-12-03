// 弯肢：画一根会在关节处弯的肢体（史蒂夫的手臂、腿）。挂在 EntityModel 的 attach 上，坐标是那个部件里的模型像素。
// 用户 11-10 定：史蒂夫要改绑骨骼、加关节，不再完全照原版；用户 12-01 定关节连续地弯。弯法在 库/角色/弯折.ts，关节的位置和角度约定在 角色/史蒂夫关节.ts。
// 每层（皮肤、盔甲各一种材质）一个网格：上段、弯曲区、下段都按这一帧的角度现算进同一份几何（顶点在 CPU 上算，接缝处是同一个数，不裂）。
// 不弯的东西（整块跟上段的肩甲、跟前臂走的剑）走 上节、下节 两个插槽：下节 放在绕铰链转满角的组里，和弯曲区以下那段肢体是同一个变换。
import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { type EntityCube, entityCubeFaces } from '@engine/model/实体模型.tsx';
import { type BendJoint, trianglesToArrays, bend, type Triangle, type Vertex } from '@库/角色/弯折.ts';

export type BendLayer = { key: string; triangles: readonly Triangle[]; material: THREE.Material };

/** 方盒 → 三角（顶点、贴图坐标照 EntityModel 的 cubeFaces；绕向和法线对上，同 实体模型.tsx 的 partGeometry） */
export const boxTriangles = (boxCubes: readonly EntityCube[], textureWidth: number, textureHeight: number): Triangle[] => {
  const triangles: Triangle[] = [];
  for (const box of boxCubes)
    for (const face of entityCubeFaces(box, textureWidth, textureHeight)) {
      const [a, b, c, d] = face.verts.map((v): Vertex => ({ p: v.p, uv: v.uv, n: face.n })) as [Vertex, Vertex, Vertex, Vertex];
      const edgeVec = (p: Vertex, q: Vertex) => new THREE.Vector3(q.p[0]! - p.p[0]!, q.p[1]! - p.p[1]!, q.p[2]! - p.p[2]!);
      if (edgeVec(a, b).cross(edgeVec(a, c)).dot(new THREE.Vector3(...face.n)) >= 0) triangles.push([a, b, c], [a, c, d]);
      else triangles.push([a, c, b], [a, d, c]);
    }
  return triangles;
};

const LimbLayer: React.FC<{ triangles: readonly Triangle[]; material: THREE.Material; joint: BendJoint; angle: number }> = ({ triangles, material, joint, angle: bendAngle }) => {
  const { cut, hingeZ, halfWidth } = joint;
  const geometry = useMemo(() => {
    const { upper, lower } = bend(triangles, { cut, hingeZ, halfWidth, angle: bendAngle });
    const { positions, normals, uv } = trianglesToArrays([upper, lower]);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    return g;
  }, [triangles, cut, hingeZ, halfWidth, bendAngle]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return <mesh geometry={geometry} material={material} castShadow receiveShadow />;
};

/** 下节插槽的变换：绕铰链转满角，和弯曲区以下那段肢体（弯折.ts 的 bendVertex）是同一个变换，手里的剑和手对得上 */
export const lowerPartMatrix = (joint: BendJoint, angle: number) =>
  new THREE.Matrix4()
    .makeTranslation(0, joint.cut, joint.hingeZ)
    .multiply(new THREE.Matrix4().makeRotationX(angle))
    .multiply(new THREE.Matrix4().makeTranslation(0, -joint.cut, -joint.hingeZ));

/** 关节（切、铰z、弯曲区半宽）、角：见 弯折.ts（角是弧度，正 = 下段往 +z 弯）。层：要弯的面；上节、下节：不弯、整块跟着上段或下段走的东西 */
export const BendLimb: React.FC<{ joint: BendJoint; angle: number; layers: readonly BendLayer[]; upperPart?: React.ReactNode; lowerPart?: React.ReactNode }> = ({ joint, angle: bendAngle, layers, upperPart, lowerPart }) => (
  <>
    {layers.map((l) => (
      <LimbLayer key={l.key} triangles={l.triangles} material={l.material} joint={joint} angle={bendAngle} />
    ))}
    {upperPart}
    {lowerPart && (
      <group matrix={lowerPartMatrix(joint, bendAngle)} matrixAutoUpdate={false}>
        {lowerPart}
      </group>
    )}
  </>
);
