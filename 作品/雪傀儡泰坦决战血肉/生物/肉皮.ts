// 几种肉皮贴图横排成一张，给半米、四分之一米的体素大件用（大肉块、肉柱、地缝里的烂肉）：贴图按世界里 16 像素 = 1 米铺，块再大也不糊。
import * as THREE from 'three';
import { png, type Png } from '@engine/model/贴图.ts';
import { joinTextures, pixelTexture } from '../角色/像素箱.ts';
import { blendHex, scaleHex } from './像素体.ts';

import dirt from 'asset:贴图/雪原方块/dirt';
import packedIce from 'asset:贴图/雪原方块/packed_ice';
import snow from 'asset:贴图/雪原方块/snow';
import malignantFlesh from 'asset:贴图/血肉方块/malignant_flesh';
import porousFlesh from 'asset:贴图/血肉方块/porous_primal_flesh';
import primalFlesh from 'asset:贴图/血肉方块/primal_flesh';
import smoothFlesh from 'asset:贴图/血肉方块/smooth_primal_flesh';

/** 贴图号：原始血肉、多孔、光滑（唇、牙龈）、恶性、褶缝里的暗肉、喉咙深处 */
export const tileOf = { primal: 0, porous: 1, smooth: 2, malignant: 3, throat: 4, deep: 5 };
export const tileCount = 6;

const tinted = (image: Png, k: number, toward: number, amount: number): Png => {
  const px = new Uint8Array(image.px);
  for (let i = 0; i < px.length; i += 4) {
    const c = blendHex(scaleHex((px[i]! << 16) | (px[i + 1]! << 8) | px[i + 2]!, k), toward, amount);
    px.set([c >> 16, (c >> 8) & 255, c & 255], i);
  }
  return { ...image, px };
};
let skin: THREE.MeshStandardMaterial | null = null;
export const fleshSkin = () => {
  if (!skin) {
    const primal = png(primalFlesh);
    skin = new THREE.MeshStandardMaterial({ map: pixelTexture(joinTextures([primal, png(porousFlesh), png(smoothFlesh), png(malignantFlesh), tinted(primal, 0.62, 0x5a0c1c, 0.35), tinted(primal, 0.34, 0x24040c, 0.4)])), roughness: 1 });
  }
  return skin;
};

/** 冻土断面的贴图号：冻土、暗冻土、浮冰、雪、暗冰 */
export const frostTile = { dirt: 0, darkDirt: 1, ice: 2, snow: 3, darkIce: 4 };
export const frostTileCount = 5;
let frost: THREE.MeshStandardMaterial | null = null;
export const frostSkin = () => {
  if (!frost) {
    const soil = png(dirt), ice = png(packedIce);
    frost = new THREE.MeshStandardMaterial({ map: pixelTexture(joinTextures([tinted(soil, 0.8, 0x4a5678, 0.35), tinted(soil, 0.5, 0x2a3350, 0.4), ice, png(snow), tinted(ice, 0.55, 0x223a78, 0.3)])), roughness: 1 });
  }
  return frost;
};
