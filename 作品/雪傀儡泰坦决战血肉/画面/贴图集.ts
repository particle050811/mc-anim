// 本作品全部贴图同步加载与像素风材质缓存：用 @engine/model/贴图.ts 同步解码 asset: PNG，保证 Remotion 逐帧渲染不漏帧、最近邻采样锐利无糊边。
import * as THREE from 'three';
import { png, type Png } from '@engine/model/贴图.ts';

import snowUri from 'asset:贴图/雪原方块/snow';
import powderSnowUri from 'asset:贴图/雪原方块/powder_snow';
import iceUri from 'asset:贴图/雪原方块/ice';
import packedIceUri from 'asset:贴图/雪原方块/packed_ice';
import blueIceUri from 'asset:贴图/雪原方块/blue_ice';
import carvedPumpkinUri from 'asset:贴图/雪原方块/carved_pumpkin';
import jackOLanternUri from 'asset:贴图/雪原方块/jack_o_lantern';
import pumpkinSideUri from 'asset:贴图/雪原方块/pumpkin_side';
import pumpkinTopUri from 'asset:贴图/雪原方块/pumpkin_top';
import spruceLogUri from 'asset:贴图/雪原方块/spruce_log';
import spruceLeavesUri from 'asset:贴图/雪原方块/spruce_leaves';
import grassBlockSnowUri from 'asset:贴图/雪原方块/grass_block_snow';
import dirtUri from 'asset:贴图/雪原方块/dirt';
import cryingObsidianUri from 'asset:贴图/雪原方块/crying_obsidian';
import snowGolemUri from 'asset:贴图/雪原方块/snow_golem';
import zombieUri from 'asset:贴图/雪原方块/zombie';
import netherStarUri from 'asset:贴图/雪原方块/nether_star';
import iconsUri from 'asset:贴图/雪原方块/icons';

import malignantFleshUri from 'asset:贴图/血肉方块/malignant_flesh';
import malignantVeinsUri from 'asset:贴图/血肉方块/malignant_flesh_veins';
import primalFleshUri from 'asset:贴图/血肉方块/primal_flesh';
import porousPrimalFleshUri from 'asset:贴图/血肉方块/porous_primal_flesh';
import smoothPrimalFleshUri from 'asset:贴图/血肉方块/smooth_primal_flesh';
import fleshUri from 'asset:贴图/血肉方块/flesh';
import packedFleshUri from 'asset:贴图/血肉方块/packed_flesh';
import fibrousFleshUri from 'asset:贴图/血肉方块/fibrous_flesh';
import fleshSpikesUri from 'asset:贴图/血肉方块/flesh_spikes';
import primalOrificeLeakingUri from 'asset:贴图/血肉方块/primal_orifice_leaking';
import primalOrificeFullUri from 'asset:贴图/血肉方块/primal_orifice_full';
import acidFlatUri from 'asset:贴图/血肉方块/acid_flat';
import fleshBlobHostileUri from 'asset:贴图/血肉方块/flesh_blob_hostile';
import fleshBlobWatcherUri from 'asset:贴图/血肉方块/flesh_blob_watcher';

import pleasantFlowerUri from 'asset:贴图/泰坦/怡人花';
import pleasantCropUri from 'asset:贴图/泰坦/怡人花植株';
import malgrumFruitUri from 'asset:贴图/泰坦/阴郁果';
import malgrumCropUri from 'asset:贴图/泰坦/阴郁果植株';
import titanBarUri from 'asset:贴图/泰坦/雪傀儡泰坦血条';

export const rawUris = {
  snow: snowUri,
  powderSnow: powderSnowUri,
  ice: iceUri,
  packedIce: packedIceUri,
  blueIce: blueIceUri,
  carvedPumpkin: carvedPumpkinUri,
  jackOLantern: jackOLanternUri,
  pumpkinSide: pumpkinSideUri,
  pumpkinTop: pumpkinTopUri,
  spruceLog: spruceLogUri,
  spruceLeaves: spruceLeavesUri,
  grassBlockSnow: grassBlockSnowUri,
  dirt: dirtUri,
  cryingObsidian: cryingObsidianUri,
  snowGolem: snowGolemUri,
  zombie: zombieUri,
  netherStar: netherStarUri,
  icons: iconsUri,
  malignantFlesh: malignantFleshUri,
  malignantVeins: malignantVeinsUri,
  primalFlesh: primalFleshUri,
  porousPrimalFlesh: porousPrimalFleshUri,
  smoothPrimalFlesh: smoothPrimalFleshUri,
  flesh: fleshUri,
  packedFlesh: packedFleshUri,
  fibrousFlesh: fibrousFleshUri,
  fleshSpikes: fleshSpikesUri,
  primalOrificeLeaking: primalOrificeLeakingUri,
  primalOrificeFull: primalOrificeFullUri,
  acidFlat: acidFlatUri,
  fleshBlobHostile: fleshBlobHostileUri,
  fleshBlobWatcher: fleshBlobWatcherUri,
  pleasantFlower: pleasantFlowerUri,
  pleasantCrop: pleasantCropUri,
  malgrumFruit: malgrumFruitUri,
  malgrumCrop: malgrumCropUri,
  titanBar: titanBarUri,
} as const;

export type TextureKey = keyof typeof rawUris;

const texCache = new Map<string, THREE.DataTexture>();

/** 把同步解码的 Png 转成最近邻、sRGB 的 DataTexture（Y 轴翻转使顶部对齐 UV v=1） */
export const pngToTexture = (img: Png, repeatX = 1, repeatY = 1): THREE.DataTexture => {
  const flipped = new Uint8Array(img.w * img.h * 4);
  const rowBytes = img.w * 4;
  for (let y = 0; y < img.h; y++) {
    const src = (img.h - 1 - y) * rowBytes;
    flipped.set(img.px.subarray(src, src + rowBytes), y * rowBytes);
  }
  const tex = new THREE.DataTexture(flipped, img.w, img.h, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  } else {
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
  }
  tex.needsUpdate = true;
  return tex;
};

export const getPixelTexture = (key: TextureKey, repeatX = 1, repeatY = 1): THREE.DataTexture => {
  const cacheKey = `${key}:${repeatX}x${repeatY}`;
  let t = texCache.get(cacheKey);
  if (!t) {
    t = pngToTexture(png(rawUris[key]), repeatX, repeatY);
    texCache.set(cacheKey, t);
  }
  return t;
};

/** 裁出动画贴图的第一帧（原版/Biomancy 部分方块如 crying_obsidian、acid_flat 可能是竖条动画帧） */
export const getSquareFrameTexture = (key: TextureKey, frameIndex = 0, repeatX = 1, repeatY = 1): THREE.DataTexture => {
  const cacheKey = `sq:${key}:${frameIndex}:${repeatX}x${repeatY}`;
  let t = texCache.get(cacheKey);
  if (!t) {
    const img = png(rawUris[key]);
    const size = img.w;
    const frameCount = Math.max(1, Math.floor(img.h / size));
    const idx = ((frameIndex % frameCount) + frameCount) % frameCount;
    const sub = new Uint8Array(size * size * 4);
    const rowBytes = size * 4;
    for (let y = 0; y < size; y++) {
      const src = (idx * size + y) * rowBytes;
      sub.set(img.px.subarray(src, src + rowBytes), y * rowBytes);
    }
    t = pngToTexture({ w: size, h: size, px: sub }, repeatX, repeatY);
    texCache.set(cacheKey, t);
  }
  return t;
};

export type BlockMatOptions = {
  color?: string;
  emissive?: string;
  emissiveIntensity?: number;
  transparent?: boolean;
  opacity?: number;
  alphaTest?: number;
  side?: THREE.Side;
  roughness?: number;
  repeatX?: number;
  repeatY?: number;
  squareFrame?: number;
};

const matCache = new Map<string, THREE.MeshStandardMaterial>();

export const getBlockMaterial = (key: TextureKey, opts: BlockMatOptions = {}): THREE.MeshStandardMaterial => {
  const mk = `${key}|${JSON.stringify(opts)}`;
  let mat = matCache.get(mk);
  if (!mat) {
    const map =
      opts.squareFrame !== undefined
        ? getSquareFrameTexture(key, opts.squareFrame, opts.repeatX ?? 1, opts.repeatY ?? 1)
        : getPixelTexture(key, opts.repeatX ?? 1, opts.repeatY ?? 1);
    mat = new THREE.MeshStandardMaterial({
      map,
      color: opts.color ?? '#ffffff',
      emissive: opts.emissive ? new THREE.Color(opts.emissive) : new THREE.Color('#000000'),
      emissiveIntensity: opts.emissiveIntensity ?? 0,
      transparent: opts.transparent ?? false,
      opacity: opts.opacity ?? 1,
      alphaTest: opts.alphaTest ?? 0,
      side: opts.side ?? THREE.FrontSide,
      roughness: opts.roughness ?? 0.85,
      metalness: 0.04,
    });
    matCache.set(mk, mat);
  }
  return mat;
};
