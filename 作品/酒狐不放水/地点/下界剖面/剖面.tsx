// 劈成两半的下界：底下那一整块（真存档取的剖面）和战场的地面，都按刀口分成北、南两份，各装进一个能挪能转的组。放在场景坐标那层。
// 战场的地面直接拿 战场景.tsx 建好的网格，按每个方块面的中心在哪一侧分三角形，不用裁剪；那边怎么改外观这里都跟着。
import React, { useMemo } from 'react';
import * as THREE from 'three';
import { rad } from '@engine/core/数学.ts';
import { png } from '@engine/model/贴图.ts';
import voxels from 'asset:数据/下界剖面/体素';
import { cutoutDepth } from '../基地/材质.ts';
import type { Builder } from '../基地/搭建.ts';
import type { MeshClass } from '../基地/网格.ts';
import { bounds, buildField, groundY } from '../教堂外/战场.ts';
import { fieldMeshes } from '../教堂外/战场景.tsx';
import { fieldMaterial } from '../教堂外/战场材质.ts';
import { applyLook, slabMaterial, type SlabLook } from './材质.ts';
import type { HalfPose, Side } from './姿态.ts';
import { readSlab, slab } from './体素.ts';
import { buildSlab, positionScale, type SlabGeometry } from './网格.ts';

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
/** 一份方块网格按刀口分成两份：共用顶点，各用各的索引。地面以下的面不要，由剖面那一块来画 */
const cutInTwo = (parts: readonly Part[]): Record<Side, Part[]> => {
  const out: Record<Side, Part[]> = { north: [], south: [] };
  for (const { kind, geometry } of parts) {
    const pos = geometry.getAttribute('position').array as Float32Array, nor = geometry.getAttribute('normal').array as Int8Array, quads = pos.length / 12, lists: Record<Side, number[]> = { north: [], south: [] };
    for (let q = 0; q < quads; q++) {
      const o = q * 12, top = Math.max(pos[o + 2]!, pos[o + 5]!, pos[o + 8]!, pos[o + 11]!), y = (pos[o + 1]! + pos[o + 4]! + pos[o + 7]! + pos[o + 10]!) / 4 + slab.cutZ, up = nor[q * 16 + 2]! > 60;
      if (top < groundY - 0.01 || (top < groundY + 0.001 && !up)) continue;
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
let ground: Record<Side, Part[]> | undefined;
const groundParts = () => (ground ??= cutInTwo(fieldMeshes(false).parts.map(({ 种类: kind, geometry }) => ({ kind, geometry }))));

/** 战场东西两头各取一条，镜像着一段接一段铺到天边：站在里面往哪头看，林子都没有尽头。只取刀口两边近处的，远处有 远地.tsx 的平地 */
const strips = { east: { lo: 128, hi: bounds.max[0] }, west: { lo: bounds.min[0], hi: -24 } } as const, beside = 96;
export type Way = keyof typeof strips;
const stripCache = new Map<Way, Record<Side, Part[]>>();
const stripParts = (way: Way) => {
  let out = stripCache.get(way);
  if (out) return out;
  const { lo, hi } = strips[way], from = groundParts();
  const clipped = ({ kind, geometry }: Part): Part => {
    const pos = geometry.getAttribute('position').array as Float32Array, old = geometry.getIndex()!.array as Uint32Array, keep: number[] = [];
    for (let i = 0; i < old.length; i += 6) {
      const o = Math.floor(old[i]! / 4) * 12, x = (pos[o]! + pos[o + 3]! + pos[o + 6]! + pos[o + 9]!) / 4, y = (pos[o + 1]! + pos[o + 4]! + pos[o + 7]! + pos[o + 10]!) / 4;
      if (x > lo && x < hi && Math.abs(y + slab.cutZ) < beside) for (let k = 0; k < 6; k++) keep.push(old[i + k]!);
    }
    const g = new THREE.BufferGeometry();
    for (const name of Object.keys(geometry.attributes)) g.setAttribute(name, geometry.getAttribute(name));
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(keep), 1));
    return { kind, geometry: g };
  };
  out = { north: from.north.map(clipped), south: from.south.map(clipped) };
  stripCache.set(way, out);
  return out;
};
/** 第 i 段接在哪：单数段照原样挪过去，双数段翻过来，接缝两边正好对上 */
const stripPlace = (way: Way, i: number): { x: number; flip: 1 | -1 } => {
  const { lo, hi } = strips[way], wide = hi - lo, out = way === 'east' ? 1 : -1, edge = way === 'east' ? hi : lo;
  return i % 2 === 0 ? { x: 2 * edge + out * i * wide, flip: -1 } : { x: out * (i + 1) * wide, flip: 1 };
};
/** 从战场边上往外接第 from～to 段 */
export const Endless: React.FC<{ side: Side; way: Way; from?: number; to: number }> = ({ side, way, from = 0, to }) => {
  const parts = useMemo(() => Array.from({ length: to - from }, (_, k) => { const { x, flip } = stripPlace(way, from + k); return stripParts(way)[side].map((p) => { const m = meshOf(p); m.position.x = x; m.scale.x = flip; m.frustumCulled = false; return m; }); }).flat(), [side, way, from, to]);
  return <>{parts.map((m, i) => <primitive key={i} object={m} />)}</>;
};

/** 用战场自己的材质：落花、裂缝、打过的痕迹都跟着自己那半边走 */
const meshOf = ({ kind, geometry }: Part) => {
  const m = new THREE.Mesh(geometry, fieldMaterial(kind));
  m.castShadow = kind !== '半透明';
  m.receiveShadow = true;
  if (kind === '镂空') m.customDepthMaterial = cutoutDepth();
  return m;
};

/** 跟着半边世界走的一组东西：里面写的还是没劈开时的场景坐标 */
export const Carry: React.FC<{ pose: HalfPose; children?: React.ReactNode }> = ({ pose: { move, pivot, roll, pitch, yaw }, children }) => (
  <group position={[pivot[0] + move[0], pivot[1] + move[1], pivot[2] + move[2]]} rotation={[rad(roll), rad(pitch), rad(yaw), 'ZYX']}>
    <group position={[-pivot[0], -pivot[1], -pivot[2]]}>{children}</group>
  </group>
);

/** 剖面那一块：按 at 给的几处各画一份，翻过来的那几份从东西两头接出去 */
const Body: React.FC<{ side: Side; look: SlabLook; cave: () => Builder; at: readonly (readonly [x: number, flip: 1 | -1])[] }> = ({ side, look, cave, at }) => {
  const meshes = useMemo(() => { const material = slabMaterial(); return at.map(([x, flip]) => { const m = new THREE.Mesh(bodyGeometry(cave)[side], material); m.position.x = x; m.scale.set(positionScale * flip, positionScale, positionScale); m.frustumCulled = false; return m; }); }, [side, at]);
  applyLook(meshes[0]!.material, look);
  return <>{meshes.map((m, i) => <primitive key={i} object={m} />)}</>;
};
const wideSpan = slab.x1 - slab.x0, once = [[0, 1]] as const;
/** 往西一直接到雾里 */
export const westward = [[0, 1], [2 * slab.x0, -1], [-2 * wideSpan, 1], [2 * slab.x0 - 2 * wideSpan, -1]] as const;

/** 半边世界：剖面、地面，children 是跟着这半边走的别的东西（教堂、人）。look 给 null 就不画剖面：断面还让星空整个盖着，后头什么都看不见 */
export const WorldHalf: React.FC<{ side: Side; pose: HalfPose; look: SlabLook | null; cave: () => Builder; at?: readonly (readonly [x: number, flip: 1 | -1])[]; children?: React.ReactNode }> = ({ side, pose, look, cave, at = once, children }) => {
  const top = useMemo(() => groundParts()[side].map(meshOf), [side]);
  return (
    <Carry pose={pose}>
      {look && <Body side={side} look={look} cave={cave} at={at} />}
      {top.map((m, i) => <primitive key={i} object={m} />)}
      {children}
    </Carry>
  );
};
