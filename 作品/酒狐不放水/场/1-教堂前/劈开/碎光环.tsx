// 裂口里慢慢漂着的：她头后那只眼形光环碎成的十几片、帽上的两根羽毛。人在哪不交代（用户 12-23：直接表现她生死未知），只留这几样。
// 光环是贴图上 47×19 像素的一块，一像素一个小方块拼成片：先从正中（刀口）断成左右两半，再各自按最近的散点分成碎片，边是像素边。
import React, { useMemo } from 'react';
import * as THREE from 'three';
import { mulberry32 } from '@engine/core/数学.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { boneGeometry } from '@engine/model/基岩模型.tsx';
import { entityTexture } from '@engine/model/贴图方盒.tsx';
import { GirlYaBoLunCreature } from '@库/角色/亚波伦/娘化亚波伦.tsx';

/** 光环在贴图上的位置（像素）、每像素多大（格）：模型里一像素宽 4/3 */
const patch = { u: 206, v: 386, w: 47, h: 19 } as const, px = (4 / 3) * (0.7 / 16);
type Piece = { geometry: THREE.BufferGeometry; at: V3; v: V3; turn: V3; spin: V3 };
const pieces = (): Piece[] => {
  const { w, px: rgba } = GirlYaBoLunCreature.getModel().texture, rand = mulberry32(77);
  const seeds = Array.from({ length: 17 }, (_, i) => ({ side: i % 2, x: (i % 2) * 23.5 + rand() * 23.5, y: rand() * patch.h }));
  const bins = seeds.map(() => [] as [number, number, number][]);
  for (let y = 0; y < patch.h; y++) for (let x = 0; x < patch.w; x++) {
    const o = ((patch.v + y) * w + patch.u + x) * 4;
    if (rgba[o + 3]! < 26) continue;
    let best = 0, near = Infinity;
    seeds.forEach((s, i) => { if (s.side !== (x + 0.5 > 23.5 ? 1 : 0)) return; const d = (x + 0.5 - s.x) ** 2 + ((y + 0.5 - s.y) * 1.6) ** 2; if (d < near) { near = d; best = i; } });
    bins[best]!.push([x, y, o]);
  }
  const cube = new THREE.BoxGeometry(px, px * 0.8, px), base = cube.getAttribute('position').array, normals = cube.getAttribute('normal').array, faces = cube.getIndex()!.array, color = new THREE.Color();
  return bins.filter((b) => b.length > 1).map((cells) => {
    const mid = [0, 1].map((k) => cells.reduce((s, c) => s + c[k]! + 0.5, 0) / cells.length) as [number, number], pos: number[] = [], nor: number[] = [], col: number[] = [], idx: number[] = [];
    for (const [x, y, o] of cells) {
      const start = pos.length / 3, cx = (x + 0.5 - mid[0]) * px, cz = (mid[1] - y - 0.5) * px;
      color.setRGB(rgba[o]! / 255, rgba[o + 1]! / 255, rgba[o + 2]! / 255, THREE.SRGBColorSpace);
      for (let i = 0; i < base.length; i += 3) { pos.push(base[i]! + cx, base[i + 1]!, base[i + 2]! + cz); nor.push(normals[i]!, normals[i + 1]!, normals[i + 2]!); col.push(color.r, color.g, color.b); }
      for (const f of faces) idx.push(start + f);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geometry.setIndex(idx);
    const at: V3 = [(mid[0] - patch.w / 2) * px, 0, (patch.h / 2 - mid[1]) * px], s = Math.sign(at[0]) || 1;
    return { geometry, at, v: [s * (0.05 + 0.16 * rand()), (rand() - 0.5) * 0.3, (rand() - 0.55) * 0.2], turn: [(rand() - 0.5) * 1.5, (rand() - 0.5) * 1.6, (rand() - 0.5) * 1.2], spin: [(rand() - 0.5) * 0.7, (rand() - 0.5) * 0.7, (rand() - 0.5) * 0.6] };
  });
};
let made: Piece[] | undefined;
/** 帽上的羽毛：都在 bone100 这根骨骼上，连着五个方盒是一根（共三根，再往后是根上的结） */
const plumeOf = (nth: number) => {
  const m = GirlYaBoLunCreature.getModel(), bone = m.bones.find((b) => b.name === 'bone100');
  const g = bone?.cubes?.length && boneGeometry({ ...bone, cubes: bone.cubes.slice(nth * 5, nth * 5 + 5) }, m.texW, m.texH);
  if (!g) throw new Error('亚波伦的模型里没有帽上的羽毛 bone100');
  g.center();
  return g;
};
const plumes = [{ nth: 1, at: [0.62, 0.25, 0.5], turn: [0.5, 0.3, 0.9], v: [0.05, -0.05, -0.02] }, { nth: 0, at: [-0.95, -0.2, -0.1], turn: [1.2, -0.4, -0.6], v: [-0.08, 0.02, 0.05] }] as const;

/** at 这一堆的正中；yaw 光环原来朝哪（度，0 = 正面朝南）；age 碎了几秒；spread 散开多大；bright 还剩多亮（断了线，慢慢熄） */
export const BrokenHalo: React.FC<{ at: V3; yaw: number; age: number; spread?: number; scale?: number; bright?: number }> = ({ at, yaw, age, spread = 1, scale = 1, bright = 1 }) => {
  const list = (made ??= pieces()), feathers = useMemo(() => plumes.map((p) => plumeOf(p.nth)), []);
  const [ember, vane] = useMemo(() => [new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }), new THREE.MeshStandardMaterial({ map: entityTexture(GirlYaBoLunCreature.getModel().texture), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 1, emissive: '#ffffff', emissiveMap: entityTexture(GirlYaBoLunCreature.getModel().texture), emissiveIntensity: 0.35 })], []);
  // 先崩开，再越漂越慢；一片片轻轻闪
  const go = 1.1 * (1 - Math.exp(-age / 1.1)) + 0.25 * age;
  return (
    <group position={at} rotation={[0, 0, (yaw * Math.PI) / 180]} scale={scale}>
      {list.map((p, i) => (
        <mesh key={i} geometry={p.geometry} rotation={[p.turn[0] * go + p.spin[0] * age, p.turn[1] * go + p.spin[1] * age, p.turn[2] * go + p.spin[2] * age]} position={[p.at[0] * (1 + 0.55 * go * spread) + p.v[0] * go * 3 * spread, p.at[1] + p.v[1] * go * 4 * spread, p.at[2] * (1 + 0.7 * go * spread) + p.v[2] * go * 3 * spread]}>
          <primitive object={ember} attach="material" />
        </mesh>
      ))}
      <Dim material={ember} k={bright} />
      {plumes.map((p, i) => (
        <group key={p.nth} position={[p.at[0] + p.v[0] * age * 3 + 0.12 * Math.sin(age * 1.3 + i), p.at[1] + p.v[1] * age * 3, p.at[2] + p.v[2] * age * 3 + 0.1 * Math.cos(age * 1.1 + i * 2)]} rotation={[p.turn[0] + 0.5 * Math.sin(age * 1.2 + i), p.turn[1] + age * 0.35, p.turn[2] + 0.4 * Math.sin(age * 0.9 + i * 2)]} scale={0.7 / 16}>
          <mesh geometry={feathers[i]!} material={vane} />
        </group>
      ))}
    </group>
  );
};
const Dim: React.FC<{ material: THREE.MeshBasicMaterial; k: number }> = ({ material, k }) => {
  material.color.setScalar(k);
  return null;
};
