// 齐着一个面切东西 `CutAway`：从裂缝里进出的人和刀，过了洞面的那半截不在这边。画布要开 localClippingEnabled。
// 模型的材质是全片共用的，所以不动原来那份：要切的时候换成自己的一份，不切了换回来。一帧里能有几组各切各的（人从地上那道掉进去，同时从背后那道出来）。
// 换材质放在 useFrame 里、赶在出图前头（屏幕AO 是 1）：那边开画前要往每份材质上挂东西，画到一半才换就漏了。
import { useFrame } from '@react-three/fiber';
import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { sceneToThree } from '@engine/core/three换算.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { KATANA_BLOOM_LAYER } from '@库/物品/拔刀剑泛光.tsx';

/** 从哪个面切开（场景坐标）：留下 normal 朝着的那一侧。一道裂缝（裂缝项.ts 的 Rift）直接当它用 */
export type CutPlane = { at: V3; normal: V3 };
export const planeOf = ({ at, normal }: CutPlane) => new THREE.Plane().setFromNormalAndCoplanarPoint(sceneToThree(normal).normalize(), sceneToThree(at));

/** 一张网格上的材质：一份，或者按三角形分组的几份（裙子的布和围裙） */
type Skin = THREE.Mesh['material'];
/** 换上去的 → 原来的 */
const originals = new WeakMap<Skin, Skin>();
type Lit = THREE.Material & { color?: THREE.Color; emissive?: THREE.Color; emissiveIntensity?: number };
const copyOf = (source: Lit): Lit => {
  const copy = source.clone();
  // clone 不带这两样
  copy.onBeforeCompile = source.onBeforeCompile;
  copy.customProgramCacheKey = source.customProgramCacheKey;
  copy.clipShadows = true;
  return copy;
};
/** 每帧会变的几样跟着原来那份走 */
const follow = (copy: Lit, source: Lit) => {
  copy.opacity = source.opacity;
  if (source.color) copy.color!.copy(source.color);
  if (source.emissive) copy.emissive!.copy(source.emissive);
  if (source.emissiveIntensity !== undefined) copy.emissiveIntensity = source.emissiveIntensity;
};

/** by 不给就原样画 */
export const CutAway: React.FC<{ by?: CutPlane; children: React.ReactNode }> = ({ by, children }) => {
  const group = useRef<THREE.Group>(null), copies = useMemo(() => new Map<THREE.Material, Lit>(), []), plane = by && planeOf(by);
  /** 切着的时候关掉了泛光的那几件，不切了还给它 */
  const dimmed = useMemo(() => new Set<THREE.Mesh>(), []);
  useEffect(() => () => { for (const m of copies.values()) m.dispose(); }, [copies]);
  useFrame(() => {
    if (!plane && !copies.size) return;
    const cut = (source: Lit): THREE.Material => {
      // 自己写着色器的没接裁切的片段，切不了
      if ((source as Partial<THREE.ShaderMaterial>).isShaderMaterial) return source;
      let copy = copies.get(source);
      if (!copy) copies.set(source, (copy = copyOf(source)));
      follow(copy, source);
      copy.clippingPlanes = [plane!];
      return copy;
    };
    group.current?.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh) return;
      const source = originals.get(mesh.material) ?? mesh.material, skin = !plane ? source : Array.isArray(source) ? source.map(cut) : cut(source);
      mesh.material = skin;
      if (skin === source) { if (dimmed.delete(mesh)) mesh.layers.enable(KATANA_BLOOM_LAYER); return; }
      originals.set(skin, source);
      // 刀的泛光不认裁切，会照着切掉的那截描一把刀
      if (mesh.layers.isEnabled(KATANA_BLOOM_LAYER)) dimmed.add(mesh);
      mesh.layers.disable(KATANA_BLOOM_LAYER);
    });
  }, -6);
  return <group ref={group}>{children}</group>;
};
