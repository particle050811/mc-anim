// 无尽拔刀剑「万物终结.无尽星空」：用户 12-22 指定 BV1Sf4y1u7aF 里那把，模型、贴图照原样（endless_sword:infinity_sb，yuoFT，MIT）。
// obj 沿 X 躺着，刀尖在 −X；这里换成 刀位.ts 的出鞘坐标（握点原点、刀身 +Z、刃口 −Y，单位模型像素），缩放同双刀：原模组网格 × 0.0744。
// 三组：刀身、发光的（blade_luminous，原模组满亮叠加）、鞘。发光那组里有贴着刀刃的一层亮边和四圈符文；符文能单独按角度转，亮边一直贴着刀。
import React, { useMemo } from 'react';
import * as THREE from 'three';
import { objGeometry, type ObjGroup, type ObjModel } from '@engine/model/OBJ网格.tsx';
import { png } from '@engine/model/贴图.ts';
import raw from 'asset:模型/物品/无尽拔刀剑';
import skin from 'asset:贴图/物品/无尽拔刀剑';

const model = raw as unknown as ObjModel;
const unit = 0.0744;
/** 镡贴着柄那面在 obj 的 x ≈ 0，离握点 2 像素 */
const guardZ = 2.2;
const toBlade = new THREE.Matrix4().makeTranslation(0, 0, guardZ).multiply(new THREE.Matrix4().makeRotationY(Math.PI / 2)).multiply(new THREE.Matrix4().makeScale(unit, unit, unit));
/** 出鞘坐标里刀尖、刀根的 Z（像素） */
export const infinityBlade = { tip: guardZ + 293.7 * unit, root: guardZ + 1 } as const;

/** 发光那组里的符文环贴的是贴图 v 在 0.28 以下的那一块，刀刃的亮边在上面 */
const luminous = (rings: boolean): ObjGroup => {
  const { pos, uv } = model.groups.blade_luminous!, out: ObjGroup = { pos: [], uv: [] };
  for (let f = 0; f * 6 < uv.length; f++) if (uv[f * 6 + 1]! < 0.28 === rings) { out.pos.push(...pos.slice(f * 9, f * 9 + 9)); out.uv.push(...uv.slice(f * 6, f * 6 + 6)); }
  return out;
};
let shared: { blade: THREE.BufferGeometry; edge: THREE.BufferGeometry; runes: THREE.BufferGeometry; sheath: THREE.BufferGeometry; texture: THREE.DataTexture } | undefined;
const parts = () => {
  if (shared) return shared;
  const image = png(skin), texture = new THREE.DataTexture(image.px, image.w, image.h, THREE.RGBAFormat);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return (shared = { blade: objGeometry(model.groups.blade!, toBlade), edge: objGeometry(luminous(false), toBlade), runes: objGeometry(luminous(true), toBlade), sheath: objGeometry(model.groups.sheath!, toBlade), texture });
};

export type InfinityBladeProps = { /** 只画这个平面（世界坐标）正面那一侧：拼刀时刀身一格格长出来 */ clip?: THREE.Plane; runes?: number; runeTurn?: number; sheath?: boolean; blade?: boolean; glow?: number };
export const InfinityBlade: React.FC<InfinityBladeProps> = ({ clip, runes = 1, runeTurn = 0, sheath = false, blade = true, glow = 1 }) => {
  const p = parts();
  const materials = useMemo(() => {
    const body = new THREE.MeshStandardMaterial({ map: p.texture, roughness: 0.42, metalness: 0.15, emissive: '#ffffff', emissiveMap: p.texture, emissiveIntensity: 0.5, side: THREE.DoubleSide });
    const light = new THREE.MeshBasicMaterial({ map: p.texture, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false });
    return { body, light };
  }, [p]);
  materials.body.emissiveIntensity = 0.25 + 0.5 * glow;
  materials.light.opacity = Math.min(1, runes);
  materials.body.clippingPlanes = clip ? [clip] : null;
  return (
    <>
      {blade && <mesh geometry={p.blade} material={materials.body} />}
      {sheath && <mesh geometry={p.sheath} material={materials.body} />}
      {runes > 0 && (
        <>
          <mesh geometry={p.edge} material={materials.light} renderOrder={20} />
          <mesh geometry={p.runes} material={materials.light} renderOrder={20} rotation={[0, 0, runeTurn]} />
        </>
      )}
    </>
  );
};
