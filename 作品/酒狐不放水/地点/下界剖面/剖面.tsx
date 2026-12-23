// 劈成两半的下界：底下那一整块（真存档取的剖面）和战场的地面，都按刀口分成北、南两份，各装进一个能挪能转的组。放在场景坐标那层。
// 战场的地面直接拿 战场景.tsx 建好的网格，按每个方块面的中心在哪一侧分三角形，不用裁剪；那边怎么改外观这里都跟着。战场网格只有 296×280 格，大全景要多出一圈，照边上的样子翻折着接出去。
import React, { useMemo } from 'react';
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { rad } from '@engine/core/数学.ts';
import { png } from '@engine/model/贴图.ts';
import voxels from 'asset:数据/下界剖面/体素';
import { baseMaterial, cutoutDepth } from '../基地/材质.ts';
import { Builder } from '../基地/搭建.ts';
import { buildMeshes, type MeshClass } from '../基地/网格.ts';
import { bounds, buildField, groundY } from '../教堂外/战场.ts';
import { fieldMeshes } from '../教堂外/战场景.tsx';
import { applyLook, slabMaterial, type SlabLook } from './材质.ts';
import { readSlab, shown, slab } from './体素.ts';
import { buildSlab, positionScale, type SlabGeometry } from './网格.ts';

export type Side = 'north' | 'south';
/** 半边世界挪到哪、转多少（度）：绕 pivot 转，roll 绕东西轴、pitch 绕南北轴、yaw 绕竖直轴 */
export type HalfPose = { move: V3; roll: number; pitch: number; yaw: number; pivot: V3 };

const toGeometry = (g: SlabGeometry) => {
  const out = new THREE.BufferGeometry(), normal = new THREE.InterleavedBuffer(g.normal, 4);
  out.setAttribute('position', new THREE.BufferAttribute(g.position, 4));
  out.setAttribute('normal', new THREE.InterleavedBufferAttribute(normal, 3, 0, true));
  out.setAttribute('rim', new THREE.InterleavedBufferAttribute(normal, 1, 3, false));
  out.setAttribute('tile', new THREE.BufferAttribute(g.tile, 4));
  out.setAttribute('lit', new THREE.BufferAttribute(g.lit, 4, true));
  out.setIndex(new THREE.BufferAttribute(g.index, 1));
  return out;
};
let body: Record<Side, THREE.BufferGeometry> | undefined;
/** cave：藏柱子的那个洞（场/1-教堂前/地下洞.ts），由场那边给进来 */
const bodyGeometry = (cave: () => Builder) => {
  if (body) return body;
  const built = buildSlab(readSlab(png(voxels).px, cave(), buildField(false)));
  return (body = { north: toGeometry(built.north), south: toGeometry(built.south) });
};

type Part = { kind: MeshClass; geometry: THREE.BufferGeometry };
/** 一份方块网格按刀口分成两份：共用顶点，各用各的索引。地面以下的面不要，由剖面那一块来画；wide 是大全景，南北两头切齐 */
const cutInTwo = (parts: readonly Part[], wide: boolean): Record<Side, Part[]> => {
  const out: Record<Side, Part[]> = { north: [], south: [] };
  for (const { kind, geometry } of parts) {
    const pos = geometry.getAttribute('position').array as Float32Array, nor = geometry.getAttribute('normal').array as Int8Array, quads = pos.length / 12, lists: Record<Side, number[]> = { north: [], south: [] };
    for (let q = 0; q < quads; q++) {
      const o = q * 12, top = Math.max(pos[o + 2]!, pos[o + 5]!, pos[o + 8]!, pos[o + 11]!), y = (pos[o + 1]! + pos[o + 4]! + pos[o + 7]! + pos[o + 10]!) / 4 + slab.cutZ, up = nor[q * 16 + 2]! > 60;
      if (top < groundY - 0.01 || (top < groundY + 0.001 && !up)) continue;
      if (wide && (slab.cutZ - y < shown.z0 || slab.cutZ - y > shown.z1)) continue;
      const side: Side = Math.abs(y) < 0.01 ? (nor[q * 16 + 1]! > 0 ? 'south' : 'north') : y > 0 ? 'north' : 'south', v = q * 4;
      lists[side].push(v, v + 2, v + 1, v, v + 3, v + 2);
    }
    for (const side of ['north', 'south'] as const) {
      const g = new THREE.BufferGeometry();
      for (const name of Object.keys(geometry.attributes)) g.setAttribute(name, geometry.getAttribute(name));
      g.setIndex(new THREE.BufferAttribute(new Uint32Array(lists[side]), 1));
      g.boundingSphere = geometry.boundingSphere;
      out[side].push({ kind, geometry: g });
    }
  }
  return out;
};
const ground = new Map<boolean, Record<Side, Part[]>>();
let apron: Record<Side, Part[]> | undefined;
const partsOf = (meshes: ReturnType<typeof buildMeshes>): Part[] => meshes.parts.map(({ 种类: kind, geometry }) => ({ kind, geometry }));
const groundParts = (wide: boolean) => { let g = ground.get(wide); if (!g) ground.set(wide, (g = cutInTwo(partsOf(fieldMeshes(false)), wide))); return g; };
/** 往外翻折：超出 [lo, hi) 的坐标在 [hi − back, hi) 里来回走 */
const fold = (v: number, hi: number, back: number) => { if (v < hi) return v; const p = back * 2, t = (v - hi) % p; return t < back ? hi - 1 - t : hi - back + (t - back); };
const apronParts = () => {
  if (apron) return apron;
  const field = buildField(false), b = new Builder([slab.x0, groundY - 1, shown.z0], [slab.x1, bounds.max[1], shown.z1]), [x0, , z0] = bounds.min, [x1, y1, z1] = bounds.max;
  for (let z = shown.z0; z < shown.z1; z++)
    for (let x = slab.x0; x < slab.x1; x++) {
      if (x >= x0 && x < x1 && z >= z0 && z < z1) continue;
      const fx = fold(x, x1, 60), fz = z < z0 ? 2 * z0 - 1 - z : fold(z, z1, 36);
      for (let y = groundY - 1; y < y1; y++) { const s = field.get(fx, y, fz); if (s) b.put(x, y, z, s, 'ground'); }
    }
  return (apron = cutInTwo(partsOf(buildMeshes({ grid: b })), true));
};

const meshOf = ({ kind, geometry }: Part) => {
  const m = new THREE.Mesh(geometry, baseMaterial(kind));
  m.castShadow = kind !== '半透明';
  m.receiveShadow = true;
  if (kind === '镂空') m.customDepthMaterial = cutoutDepth();
  return m;
};

/** 半边世界：剖面、地面，children 是跟着这半边走的别的东西（教堂、人） */
export const WorldHalf: React.FC<{ side: Side; pose: HalfPose; look: SlabLook; cave: () => Builder; /** 大全景才要：地面往外多接一圈 */ wide?: boolean; children?: React.ReactNode }> = ({ side, pose, look, cave, wide = false, children }) => {
  const mesh = useMemo(() => { const m = new THREE.Mesh(bodyGeometry(cave)[side], slabMaterial()); m.scale.setScalar(positionScale); m.frustumCulled = false; return m; }, [side]);
  const top = useMemo(() => groundParts(wide)[side].map(meshOf), [side, wide]), more = useMemo(() => (wide ? apronParts()[side].map(meshOf) : []), [side, wide]);
  applyLook(mesh.material, look);
  const { move, pivot, roll, pitch, yaw } = pose;
  return (
    <group position={[pivot[0] + move[0], pivot[1] + move[1], pivot[2] + move[2]]} rotation={[rad(roll), rad(pitch), rad(yaw), 'ZYX']}>
      <group position={[-pivot[0], -pivot[1], -pivot[2]]}>
        <primitive object={mesh} />
        {[...top, ...more].map((m, i) => <primitive key={i} object={m} />)}
        {children}
      </group>
    </group>
  );
};
/** 半边世界里的一点挪到哪了 */
export const carried = (p: V3, { move, pivot, roll, pitch, yaw }: HalfPose): V3 => {
  const v = new THREE.Vector3(p[0] - pivot[0], p[1] - pivot[1], p[2] - pivot[2]).applyEuler(new THREE.Euler(rad(roll), rad(pitch), rad(yaw), 'ZYX'));
  return [v.x + pivot[0] + move[0], v.y + pivot[1] + move[1], v.z + pivot[2] + move[2]];
};
