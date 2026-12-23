// 4-03、5-01、5-02 的无尽材料：催化剂从终端里一颗接一颗蹦出来围着酒狐，44 颗并成 4 个锭；锭和催化剂化成光点飞进刀胚，刀身从刀柄往刀尖一格格长出来。
// 拼法照《天堂陨落长弓》：材料飞到位、咬住、闪一下，一拍一格。
import React, { useMemo } from 'react';
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, easeOutCubic, lerp, mulberry32, smoothstep01 } from '@engine/core/数学.ts';
import { png } from '@engine/model/贴图.ts';
import { JIUHU } from '@库/角色/九胡.tsx';
import type { GlowItem } from '@库/特效/命中火花状态.ts';
import catalystPng from 'asset:贴图/物品/无尽/infinity_catalyst';
import ingotPng from 'asset:贴图/物品/无尽/infinity_ingot';
import { groundY } from '../../地点/教堂外/战场.ts';
import { InfinityBlade, infinityBlade } from '../../物品/无尽拔刀剑.tsx';
import { foxBladeScale } from '../../物品/双刀/握刀.tsx';
import { b, foxAt } from './走位.ts';
import { forge } from './镜头.ts';

const frames = 9;
/** 会动的物品贴图一帧一张材质 */
const spriteMaterials = new Map<string, THREE.MeshBasicMaterial[]>();
const spriteMaterial = (file: string, frame: number) => {
  let list = spriteMaterials.get(file);
  if (!list) {
    const image = png(file), size = image.w;
    list = Array.from({ length: image.h / size }, (_, i) => {
      const px = new Uint8Array(size * size * 4);
      for (let y = 0; y < size; y++) px.set(image.px.subarray((i * size + y) * size * 4, (i * size + y + 1) * size * 4), (size - 1 - y) * size * 4);
      const map = new THREE.DataTexture(px, size, size, THREE.RGBAFormat);
      map.colorSpace = THREE.SRGBColorSpace;
      map.magFilter = map.minFilter = THREE.NearestFilter;
      map.needsUpdate = true;
      return new THREE.MeshBasicMaterial({ map, alphaTest: 0.1, side: THREE.DoubleSide, toneMapped: false });
    });
    spriteMaterials.set(file, list);
  }
  return list[Math.floor(frame) % list.length]!;
};
/** 掉落物那样立着慢转的物品片 */
const ItemCard: React.FC<{ file: string; at: V3; turn: number; size: number; frame: number }> = ({ file, at, turn, size, frame }) => (
  <group position={at} rotation={[0, 0, turn]} scale={size}>
    {[-0.03, -0.015, 0, 0.015, 0.03].map((d) => (
      <mesh key={d} position={[0, d, 0]} rotation={[Math.PI / 2, 0, 0]} material={spriteMaterial(file, frame)}><planeGeometry args={[1, 1]} /></mesh>
    ))}
  </group>
);

const count = 44;
const bornAt = (i: number) => b(24, 0.15) + ((b(25, 2.4) - b(24, 0.15)) * i) / (count - 1);
const mergeAt = b(25, 3);
/** 出来几颗了、并成锭几秒了（给界面那一格） */
export const catalystCount = (t: number) => (t < bornAt(0) ? 0 : Math.min(count, 1 + Math.floor((t - bornAt(0)) / (bornAt(1) - bornAt(0)))));
export const mergedFor = (t: number) => Math.max(0, t - mergeAt);

const ring = (t: number, i: number, n: number, r: number, h: number): V3 => {
  const p = foxAt(t), a = (i / n) * Math.PI * 2 + t * 2.4;
  return [p[0] + Math.cos(a) * r, p[1] + Math.sin(a) * r, p[2] + h + 0.16 * Math.sin(t * 5 + i)];
};
export const Catalysts: React.FC<{ t: number }> = ({ t }) => {
  if (t < bornAt(0) || t >= b(26, 2.2)) return null;
  const items: React.ReactNode[] = [], gather = smoothstep01(clamp01((t - (mergeAt - 0.22)) / 0.22));
  if (t < mergeAt)
    for (let i = 0; i < count; i++) {
      const age = t - bornAt(i);
      if (age < 0) continue;
      const rand = mulberry32(i * 31 + 5), a = rand() * Math.PI * 2, near = foxAt(bornAt(i)), up = 3.4 + rand() * 1.6, r = 0.5 + rand() * 1.3;
      // 先从终端里弹起来，落到身边的圈上跟着跑
      const hop: V3 = [near[0] + Math.cos(a) * r * age * 2, near[1] + Math.sin(a) * r * age * 2, near[2] + 1.2 + up * age * 1.5 - 9 * age * age], orbit = ring(t, i, count, 1.5 + (i % 3) * 0.35, 0.5 + (i % 5) * 0.36);
      const k = smoothstep01(clamp01(age / 0.42)), g = foxAt(t), at: V3 = [0, 1, 2].map((j) => lerp(lerp(hop[j]!, orbit[j]!, k), g[j]! + (j === 2 ? 2.4 : 0), gather)) as unknown as V3;
      items.push(<ItemCard key={i} file={catalystPng} at={at} turn={t * 4 + i} size={0.34 * easeOutCubic(clamp01(age / 0.1))} frame={(t * 10 + i) % frames} />);
    }
  else
    for (let i = 0; i < 4; i++) items.push(<ItemCard key={`g${i}`} file={ingotPng} at={ring(t, i, 4, 0.95, 1.7)} turn={t * 5 + i} size={0.46 + 0.4 * Math.exp(-(t - mergeAt) * 10)} frame={(t * 10) % frames} />);
  return <>{items}</>;
};

/** 刀身长到哪：一拍一格，共十二格；每格头 0.09 秒咬进去 */
const steps = 12, first = b(26, 0), last = b(29, 0);
const stepAt = (i: number) => lerp(first, last, i / steps);
export const grownAt = (t: number) => {
  if (t >= last) return 1;
  const i = Math.floor(clamp01((t - first) / (last - first)) * steps + 1e-6);
  return clamp01((i + clamp01((t - stepAt(i)) / 0.09) * 0.999) / steps);
};
/** 刀飞进手里：成刀以后立起来，(30,0) 落到右手 */
export const forgePose = (t: number): { at: V3; turn: number; lift: number } => {
  const k = smoothstep01(clamp01((t - b(29, 1.4)) / (b(30, 0) - b(29, 1.4)))), hand = foxAt(b(30, 0));
  return { at: [lerp(forge.at[0], hand[0] + 0.35, k), lerp(forge.at[1], hand[1] - 0.1, k), lerp(forge.at[2] + 0.05 * Math.sin(t * 3), groundY + 2.1, k)], turn: k * 1.35, lift: k };
};
const pixel = JIUHU.scale * foxBladeScale;
/** 刀胚在半空：刀尖朝东、刃口朝下 */
export const ForgedBlade: React.FC<{ t: number }> = ({ t }) => {
  const clip = useMemo(() => new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0), []);
  if (t < first || t >= b(30, 0)) return null;
  const { at, turn } = forgePose(t), grown = grownAt(t), lit = smoothstep01(clamp01((t - b(29, 0)) / 0.5));
  clip.constant = at[0] - forge.half + grown * (forge.half * 2 + 0.3);
  return (
    <group position={at} rotation={[0, -turn, 0]}>
      <group position={[-forge.half, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
        <group rotation={[0, 0, Math.PI / 2]} scale={pixel}>
          <InfinityBlade runes={lit} runeTurn={(t - b(29, 0)) * 2.4} clip={grown < 1 ? clip : undefined} glow={1 + 1.6 * Math.exp(-((t - first) % ((last - first) / steps)) * 12)} />
        </group>
      </group>
    </group>
  );
};
/** 刀身一半长（格），机位用 */
export const bladeHalf = ((infinityBlade.tip - infinityBlade.root) * pixel) / 2;

/** 飞进刀口的光点、每咬住一格溅的火星 */
export const forgeGlows = (t: number): GlowItem[] => {
  if (t < b(25, 3.4) || t >= last + 0.4) return [];
  const out: GlowItem[] = [];
  for (let i = 0; i < steps; i++) {
    const hit = stepAt(i), x = forge.at[0] - forge.half + ((i + 0.5) / steps) * forge.half * 2, z = forge.at[2];
    for (let j = 0; j < 14; j++) {
      const rand = mulberry32(i * 97 + j * 13 + 3), start = hit - 0.34 - rand() * 0.16, u = (t - start) / (hit - start);
      if (u > 0 && u < 1) {
        const a = rand() * Math.PI * 2, r = (1.6 + rand() * 1.4) * (1 - u) ** 1.3, swirl = a + u * 2.6, hue = rand();
        const at = (k: number): V3 => { const rr = (1.6 + rand() * 0) * 0 + r * (1 + k * 0.12); return [x + Math.sin(a * 3) * 0.7 * (1 - u) - k * 0.04, forge.at[1] + Math.cos(swirl + k * 0.1) * rr, z + Math.sin(swirl + k * 0.1) * rr]; };
        out.push({ a: at(0), b: at(1.4), w: 0.022, color: hue < 0.34 ? [1, 0.45, 0.85] : hue < 0.67 ? [0.45, 0.8, 1] : [1, 0.92, 0.55], alpha: Math.min(1, u * 3), hot: 0.5 });
      }
    }
    const age = t - hit;
    if (age >= 0 && age < 0.26) {
      const rand = mulberry32(i * 57 + 11), k = 1 - age / 0.26;
      out.push({ a: [x, forge.at[1] - 0.02, z], w: 0.2 * k + 0.05, color: [0.85, 0.8, 1], alpha: 0.65 * k, hot: 1 });
      for (let j = 0; j < 12; j++) {
        const a = rand() * Math.PI * 2, v = 2.4 + rand() * 4, d = v * age * (1 - age), dir: V3 = [(rand() - 0.5) * 0.9, Math.cos(a), Math.sin(a)];
        out.push({ a: [x + dir[0] * d, forge.at[1] + dir[1] * d, z + dir[2] * d - 3 * age * age], b: [x + dir[0] * (d + 0.1), forge.at[1] + dir[1] * (d + 0.1), z + dir[2] * (d + 0.1) - 3 * age * age], w: 0.012, color: [1, 0.86, 0.95], alpha: k, hot: 0.7 });
      }
    }
  }
  return out;
};
