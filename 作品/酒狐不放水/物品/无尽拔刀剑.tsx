// 无尽拔刀剑「万物终结.无尽星空」：用户 12-22 指定 BV1Sf4y1u7aF 里那把，模型、贴图照原样（endless_sword:infinity_sb，yuoFT，MIT）。
// obj 沿 X 躺着，刀尖在 −X；这里换成 刀位.ts 的出鞘坐标（握点原点、刀身 +Z、刃口 −Y，单位模型像素），缩放同双刀：原模组网格 × 0.0744。
// 三组：刀身、发光的（blade_luminous，原模组满亮叠加）、鞘。发光那组里有贴着刀刃的一层亮边和四圈符文；符文能单独按角度转，亮边一直贴着刀。
// 原模型的鞘套不到刀尖，外边还斜着绑了一把蓝柄的短刀，都照原样。
import React, { useMemo } from 'react';
import * as THREE from 'three';
import { objGeometry, type ObjGroup, type ObjModel } from '@engine/model/OBJ网格.tsx';
import { png } from '@engine/model/贴图.ts';
import type { Rgb } from '@库/特效/命中火花状态.ts';
import raw from 'asset:模型/物品/无尽拔刀剑';
import skin from 'asset:贴图/物品/无尽拔刀剑';

const model = raw as unknown as ObjModel;
const unit = 0.0744;
/** 镡贴着柄那面在 obj 的 x ≈ 0，离握点 2 像素 */
const guardZ = 2.2;
const toBlade = new THREE.Matrix4().makeTranslation(0, 0, guardZ).multiply(new THREE.Matrix4().makeRotationY(Math.PI / 2)).multiply(new THREE.Matrix4().makeScale(unit, unit, unit));
/** 出鞘坐标里（像素）：柄头、刀根、刀尖，套在刀上的鞘从哪到哪 */
export const infinityBlade = { pommel: guardZ - 62 * unit, root: guardZ + 1, tip: guardZ + 293.7 * unit, sheath: [guardZ + 40.5 * unit, guardZ + 221.6 * unit] } as const;

/** 发光那组里的符文环贴的是贴图 v 在 0.28 以下的那一块，刀刃的亮边在上面 */
const luminous = (rings: boolean): ObjGroup => {
  const { pos, uv } = model.groups.blade_luminous!, out: ObjGroup = { pos: [], uv: [] };
  for (let f = 0; f * 6 < uv.length; f++) if (uv[f * 6 + 1]! < 0.28 === rings) { out.pos.push(...pos.slice(f * 9, f * 9 + 9)); out.uv.push(...uv.slice(f * 6, f * 6 + 6)); }
  return out;
};
/** 鞘那一组里前这么多个面是套在刀上的鞘，后面的是绑在外边的那把短刀，连它自己的鞘 */
const ownFaces = 274;
const faces = ({ pos, uv }: ObjGroup, from: number, to?: number): ObjGroup => ({ pos: pos.slice(from * 9, to && to * 9), uv: uv.slice(from * 6, to && to * 6) });
let shared: { blade: THREE.BufferGeometry; edge: THREE.BufferGeometry; runes: THREE.BufferGeometry; sheath: THREE.BufferGeometry; own: THREE.BufferGeometry; twin: THREE.BufferGeometry; texture: THREE.DataTexture } | undefined;
export const parts = () => {
  if (shared) return shared;
  const image = png(skin), texture = new THREE.DataTexture(image.px, image.w, image.h, THREE.RGBAFormat), sheath = model.groups.sheath!;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return (shared = {
    blade: objGeometry(model.groups.blade!, toBlade), edge: objGeometry(luminous(false), toBlade), runes: objGeometry(luminous(true), toBlade),
    sheath: objGeometry(sheath, toBlade), own: objGeometry(faces(sheath, 0, ownFaces), toBlade), twin: objGeometry(faces(sheath, ownFaces), toBlade), texture,
  });
};
const bodySkin = (map: THREE.Texture) => new THREE.MeshStandardMaterial({ map, roughness: 0.42, metalness: 0.15, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.5, side: THREE.DoubleSide });
const lightSkin = (map: THREE.Texture) => new THREE.MeshBasicMaterial({ map, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false });

export type InfinityBladeProps = { runes?: number; runeTurn?: number; sheath?: boolean; blade?: boolean; glow?: number };
export const InfinityBlade: React.FC<InfinityBladeProps> = ({ runes = 1, runeTurn = 0, sheath = false, blade = true, glow = 1 }) => {
  const p = parts(), materials = useMemo(() => ({ body: bodySkin(p.texture), light: lightSkin(p.texture) }), [p]);
  materials.body.emissiveIntensity = 0.25 + 0.5 * glow;
  materials.light.opacity = Math.min(1, runes);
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

// ── 拆开画 ──
const seatVertex = (source: string) => source.replace('#include <common>', '#include <common>\nvarying vec3 seat;').replace('#include <begin_vertex>', '#include <begin_vertex>\nseat=position;');
const cutGlsl = /* glsl */ `
varying vec3 seat;
uniform float upTo, side;
/** 离鞘的中线多远：中线从鞘口往鞘尾稍稍往刀背那边抬 */
float offMiddle(){ return seat.y-.15-.27*smoothstep(5.5,12.,seat.z); }
void cutAway(){ if(seat.z>upTo||side*offMiddle()<0.) discard; }
`;
export type InfinityPieceProps = {
  /** 刀身、套在刀上的鞘、绑在鞘外边的那把短刀 */
  piece: 'blade' | 'sheath' | 'twin';
  /** 从柄头往刀尖长到第几像素；不给就是整件 */
  upTo?: number;
  /** 沿中线剖开只画半片：1 = 刀背那边，−1 = 刃口那边 */
  half?: 1 | -1 | 0;
  /** 刚长出来的那一截有多烫（从长到的地方往回两三像素），烫成什么颜色 */
  heat?: number;
  tint?: Rgb;
  /** 剖口亮几成 */
  seam?: number;
  glow?: number;
};
/** 锻刀聚合时一块一块单独画：刀身一截截长出来，鞘先是两片再合上 */
export const InfinityPiece: React.FC<InfinityPieceProps> = ({ piece, upTo = 99, half = 0, heat = 0, tint = [1, 1, 1], seam = 0, glow = 1 }) => {
  const p = parts(), made = useMemo(() => {
    const uniforms = { upTo: { value: 0 }, side: { value: 0 }, heat: { value: 0 }, seam: { value: 0 }, tint: { value: new THREE.Vector3() } }, body = bodySkin(p.texture), light = lightSkin(p.texture);
    body.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = seatVertex(shader.vertexShader);
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\n${cutGlsl}\nuniform float heat, seam;\nuniform vec3 tint;`).replace('void main() {', 'void main() {\ncutAway();')
        .replace('#include <opaque_fragment>', `float fresh=heat*exp(-max(0.,upTo-seat.z)/1.9);
outgoingLight+=tint*fresh*1.6+vec3(1.)*fresh*fresh*1.4+vec3(.5,.85,1.3)*seam*exp(-abs(offMiddle())*11.);
#include <opaque_fragment>`);
    };
    light.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = seatVertex(shader.vertexShader);
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\n${cutGlsl}`).replace('void main() {', 'void main() {\ncutAway();');
    };
    body.customProgramCacheKey = () => 'infinityPiece';
    light.customProgramCacheKey = () => 'infinityPieceLight';
    return { uniforms, body, light };
  }, [p]);
  const u = made.uniforms;
  u.upTo.value = upTo;
  u.side.value = half;
  u.heat.value = heat;
  u.seam.value = seam;
  u.tint.value.set(...tint);
  made.body.emissiveIntensity = 0.25 + 0.5 * glow;
  return (
    <>
      <mesh geometry={piece === 'blade' ? p.blade : piece === 'sheath' ? p.own : p.twin} material={made.body} />
      {piece === 'blade' && <mesh geometry={p.edge} material={made.light} renderOrder={20} />}
    </>
  );
};
/** 柄上那四圈符文，单独画 */
export const InfinityRunes: React.FC<{ turn: number; lit: number }> = ({ turn, lit }) => {
  const p = parts(), light = useMemo(() => lightSkin(p.texture), [p]);
  light.opacity = Math.min(1, lit);
  return lit > 0.004 ? <mesh geometry={p.runes} material={light} renderOrder={20} rotation={[0, 0, turn]} /> : null;
};
