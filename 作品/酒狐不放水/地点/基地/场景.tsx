// 基地整座：方块网格 + 水，放在 <ZUp> 里用。网格每页只建一次（搭建加网格约两秒），各段共用。
// 灯照段里的 <环境>；屋里的方块光亮度、自发光、最低天光用 light 给，不同镜头不一样。
import React, { useMemo } from 'react';
import * as THREE from 'three';
import { buildBase, type Base } from './基地.ts';
import { BaseWater } from './湖面.tsx';
import { FusionCore } from './聚变芯.tsx';
import { buildHills, hillMaterial } from './远山.ts';
import { baseLight, baseMaterial, cutoutDepth } from './材质.ts';
import { buildMeshes, type BaseMeshes } from './网格.ts';

let base: Base | undefined;
/** 搭好的基地（方块和线路），每页只搭一次 */
export const baseData = () => (base ??= buildBase());
const built = new Map<number, BaseMeshes>();
export const baseMeshes = (cut = Infinity) => {
  let m = built.get(cut);
  if (!m) built.set(cut, (m = buildMeshes(baseData(), cut)));
  return m;
};
let hills: THREE.Mesh | null = null;
const farHills = () => (hills ??= new THREE.Mesh(buildHills(), hillMaterial()));

export type BaseLight = { /** 方块光 */ block?: number; /** 灯笼、屏幕这类满亮的面 */ glow?: number; /** 照不到天的地方最少留多少环境光 */ floor?: number };
export const BaseScene: React.FC<{ sec?: number; light?: BaseLight; /** 湖面照倒影，看不见湖的镜头关掉 */ mirror?: boolean; /** 画网格外的远山 */ far?: boolean; /** 高过这一层的方块不画：掀开屋顶看里面 */ cut?: number; /** 聚变堆开到几成 */ fusion?: number }> = ({ sec = 0, light = {}, mirror = true, far = true, cut = Infinity, fusion = 1 }) => {
  const meshes = useMemo(() => baseMeshes(cut), [cut]);
  const solids = useMemo(
    () =>
      meshes.parts.map(({ 种类: kind, geometry }) => {
        const m = new THREE.Mesh(geometry, baseMaterial(kind));
        m.name = `基地-${kind}`;
        m.castShadow = kind !== '半透明';
        m.receiveShadow = true;
        if (kind === '镂空') m.customDepthMaterial = cutoutDepth();
        if (kind === '半透明') m.renderOrder = 5;
        return m;
      }),
    [meshes],
  );
  baseLight.block.value = light.block ?? 3;
  baseLight.glow.value = light.glow ?? 1.6;
  baseLight.floor.value = light.floor ?? 0.02;
  return (
    <>
      {solids.map((m) => (
        <primitive key={m.name} object={m} />
      ))}
      <FusionCore sec={sec} power={fusion} />
      {far && <primitive object={farHills()} />}
      <BaseWater meshes={meshes} sec={sec} mirror={mirror} />
    </>
  );
};
