// 断口上崩下来、漂在虚空里的方块：真贴图的小方块，成群分批画。位置、转角由调用的地方按时间给，这里只管画。
import React, { useMemo } from 'react';
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { crop, png } from '@engine/model/贴图.ts';
import { faceStride, faceTable, voxelFromState } from '@engine/voxel/真实方块表.ts';
import atlas from 'asset:贴图/场景/关键帧/方块表';

export type Shard = { state: string; at: V3; turn: V3; size: number };

const materials = new Map<string, THREE.MeshStandardMaterial>();
const materialOf = (state: string) => {
  let m = materials.get(state);
  if (m) return m;
  const image = png(atlas), faces = faceTable[voxelFromState(state)]!, side = Array.from({ length: faces.length / faceStride }, (_, i) => i * faceStride).find((q) => faces[q]! < 4) ?? 0, tex = faces[side + 2]!;
  const t = new THREE.DataTexture(crop(image, 0, tex * image.w, image.w), image.w, image.w, THREE.RGBAFormat);
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  m = new THREE.MeshStandardMaterial({ map: t, roughness: 1, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0.22 });
  materials.set(state, m);
  return m;
};
const box = new THREE.BoxGeometry(1, 1, 1);
const matrix = new THREE.Matrix4(), quaternion = new THREE.Quaternion(), euler = new THREE.Euler(), place = new THREE.Vector3(), scale = new THREE.Vector3();

const Batch: React.FC<{ state: string; items: readonly Shard[]; room: number }> = ({ state, items, room }) => {
  const mesh = useMemo(() => { const m = new THREE.InstancedMesh(box, materialOf(state), room); m.frustumCulled = false; m.castShadow = true; return m; }, [state, room]);
  items.forEach((s, i) => mesh.setMatrixAt(i, matrix.compose(place.set(...s.at), quaternion.setFromEuler(euler.set(...s.turn)), scale.setScalar(s.size))));
  mesh.count = items.length;
  mesh.instanceMatrix.needsUpdate = true;
  return <primitive object={mesh} />;
};
/** 同一批调用 items 的数目别变来变去：不要的给 size 0 */
export const Shards: React.FC<{ items: readonly Shard[] }> = ({ items }) => {
  const by = new Map<string, Shard[]>();
  for (const s of items) { const list = by.get(s.state); if (list) list.push(s); else by.set(s.state, [s]); }
  return <>{[...by].map(([state, list]) => <Batch key={state} state={state} items={list} room={list.length} />)}</>;
};
