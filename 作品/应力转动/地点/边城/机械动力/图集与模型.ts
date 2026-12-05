// 边城机械动力共用底座的资产加载与 GPU 缓存层：
// 1. 统一读取「边城机械动力块」（110 件）与「边城机械动力补块」（83 件）共计 193 种 Create 6.0.8 + 原版真实方块模型；
// 2. 运行时同步从这两张锁定图集里拼出 Layer 1 整格世界平铺图集（8×16 网格、mipmap 防远景摩尔纹、原版面明暗与风化变体哈希）；
// 3. 统一缓存 7 个 Create 真 OBJ 网格（5m 大水车、3m 小水车、黄铜飞轮、chain_conveyor 机壳/链轮/中心轴/导链口）；
// 4. 统一缓存 4 张无缝连通玻璃窗 CTM 贴图与 1 张铁链贴图。
import * as THREE from 'three';
import type { BlockModelData } from '@engine/model/方块模型.tsx';
import { makeTexture } from '@engine/model/方块场景.tsx';
import { objGeometry, type ObjModel } from '@engine/model/OBJ网格.tsx';
import { entityTexture } from '@engine/model/贴图方盒.tsx';
import { png, type Png } from '@engine/model/贴图.ts';
import { selfLight } from '@engine/light/光照配比.ts';
import { patchWaterShader } from '@engine/voxel/水面.ts';
import { defaultBlockTable, faceStride } from '@engine/voxel/真实方块表.ts';
import blockTableTexUri from 'asset:贴图/场景/关键帧/方块表';
import baseBlocksRaw from 'asset:模型/场景/边城机械动力块';
import baseBlocksPng from 'asset:贴图/场景/边城机械动力块';
import extraBlocksRaw from 'asset:模型/场景/边城机械动力补块';
import extraBlocksPng from 'asset:贴图/场景/边城机械动力补块';
import largeWheelRaw from 'asset:模型/场景/边城大水车';
import largeWheelPng from 'asset:贴图/场景/边城大水车';
import smallWheelRaw from 'asset:模型/场景/边城小水车';
import smallWheelPng from 'asset:贴图/场景/边城小水车';
import flywheelRaw from 'asset:模型/场景/边城飞轮';
import flywheelPng from 'asset:贴图/场景/边城飞轮';
import chainCasingRaw from 'asset:模型/场景/边城链轮壳';
import chainCasingPng from 'asset:贴图/场景/边城链轮壳';
import chainWheelRaw from 'asset:模型/场景/边城链轮';
import chainWheelPng from 'asset:贴图/场景/边城链轮';
import chainShaftRaw from 'asset:模型/场景/边城链轮轴';
import chainShaftPng from 'asset:贴图/场景/边城链轮轴';
import chainPortsRaw from 'asset:模型/场景/边城链轮口';
import chainPortsPng from 'asset:贴图/场景/边城链轮口';
import ornateConnPng from 'asset:贴图/场景/边城无缝窗/装饰铁窗连通';
import industrialConnPng from 'asset:贴图/场景/边城无缝窗/工业铁窗连通';
import framedConnPng from 'asset:贴图/场景/边城无缝窗/镶框玻璃连通';
import ironChainPng from 'asset:贴图/场景/边城无缝窗/铁链';
import waterStillPng from 'asset:贴图/场景/边城/水面';
import { MECH_BLOCK_DEFS } from './体素.ts';
import type { ConnectedWindowStyle, MechPartName, ObjWheelKind, StaticObjKind } from './类型.ts';

type PackRef = { model: BlockModelData; atlas: Png };
let basePackCache: PackRef | null = null;
let extraPackCache: PackRef | null = null;

const getBasePack = (): PackRef => {
  if (!basePackCache) basePackCache = { model: baseBlocksRaw as unknown as BlockModelData, atlas: png(baseBlocksPng) };
  return basePackCache;
};
const getExtraPack = (): PackRef => {
  if (!extraPackCache) extraPackCache = { model: extraBlocksRaw as unknown as BlockModelData, atlas: png(extraBlocksPng) };
  return extraPackCache;
};

const resolvePartPack = (part: MechPartName): { pack: PackRef; partData: BlockModelData['parts'][string] } => {
  const base = getBasePack();
  const inBase = base.model.parts[part];
  if (inBase) return { pack: base, partData: inBase };
  const extra = getExtraPack();
  const inExtra = extra.model.parts[part];
  if (inExtra) return { pack: extra, partData: inExtra };
  throw new Error(`边城机械动力底座 缺少方块模型部件「${part}」`);
};

// ---------- 一、Layer 1 世界坐标平铺图集（运行时从锁定图集拼成 16×16 像素格网，零额外外部文件） ----------

const CELL_PX = 16;
const ATLAS_COLS = 16;

type ResolvedBlockTiles = {
  xTile: number;
  yTile: number;
  topTile: number;
  bottomTile: number;
  rotMask: number;
  alt: [number, number, number, number];
};

type Layer1AtlasBundle = {
  texture: THREE.DataTexture;
  rows: number;
  blocks: ResolvedBlockTiles[];
};

let layer1Cache: Layer1AtlasBundle | null = null;

/** 把单张或多层叠加的 16/32 像素贴图合成到 16×16 RGBA 缓冲区（草方块侧面自动叠加绿边） */
const samplePartFacePixels = (part: MechPartName, face: 'x' | 'y' | 'top' | 'bottom'): Uint8Array => {
  const { pack, partData } = resolvePartPack(part);
  const matching: number[] = [];
  for (const quad of partData.quads) {
    const nx = quad[21]!;
    const ny = quad[22]!;
    const nz = quad[23]!;
    const ok =
      (face === 'top' && nz > 0.5) ||
      (face === 'bottom' && nz < -0.5) ||
      (face === 'x' && Math.abs(nx) > 0.5) ||
      (face === 'y' && Math.abs(ny) > 0.5);
    if (ok) {
      const ti = quad[0]!;
      if (!matching.includes(ti)) matching.push(ti);
    }
  }
  if (matching.length === 0 && partData.quads.length > 0) matching.push(partData.quads[0]![0]!);

  const out = new Uint8Array(CELL_PX * CELL_PX * 4);
  for (const ti of matching) {
    const t = pack.model.textures[ti]!;
    const srcW = pack.atlas.w;
    const scale = Math.max(1, Math.floor(t.size / CELL_PX));
    for (let dy = 0; dy < CELL_PX; dy++) {
      for (let dx = 0; dx < CELL_PX; dx++) {
        // 若源贴图是 32×32，按 2×2 盒滤降采样到 16×16 保持色彩准确
        let r = 0;
        let g = 0;
        let b = 0;
        let a = 0;
        const count = scale * scale;
        for (let sy = 0; sy < scale; sy++) {
          for (let sx = 0; sx < scale; sx++) {
            const px = t.x + dx * scale + sx;
            const py = t.y + dy * scale + sy;
            const off = (py * srcW + px) * 4;
            r += pack.atlas.px[off]!;
            g += pack.atlas.px[off + 1]!;
            b += pack.atlas.px[off + 2]!;
            a += pack.atlas.px[off + 3]!;
          }
        }
        const sr = r / count;
        const sg = g / count;
        const sb = b / count;
        const sa = a / count / 255;
        const dst = (dy * CELL_PX + dx) * 4;
        if (out[dst + 3]! === 0) {
          out[dst] = Math.round(sr);
          out[dst + 1] = Math.round(sg);
          out[dst + 2] = Math.round(sb);
          out[dst + 3] = Math.round(sa * 255);
        } else if (sa > 0) {
          out[dst] = Math.round(sr * sa + out[dst]! * (1 - sa));
          out[dst + 1] = Math.round(sg * sa + out[dst + 1]! * (1 - sa));
          out[dst + 2] = Math.round(sb * sa + out[dst + 2]! * (1 - sa));
          out[dst + 3] = Math.min(255, Math.round((sa + (out[dst + 3]! / 255) * (1 - sa)) * 255));
        }
      }
    }
  }
  return out;
};

let globalBlockStripCache: Png | null = null;
const getGlobalBlockStrip = (): Png => {
  if (!globalBlockStripCache) globalBlockStripCache = png(blockTableTexUri);
  return globalBlockStripCache;
};

/** 从全局真实方块图集（minecraft:* / create:*）按方块状态串采样 16×16 RGBA 贴图 */
const sampleStateFacePixels = (state: string, face: 'x' | 'y' | 'top' | 'bottom'): Uint8Array => {
  const voxel = defaultBlockTable.voxelFromState(state);
  if (voxel <= 0) throw new Error(`边城机械动力底座：全局真实方块表缺少状态「${state}」`);
  const faces = defaultBlockTable.faceTable[voxel]!;
  let tid = -1;
  let any = 0;
  let side = -1;
  for (let f = 0; f < faces.length; f += faceStride) {
    const dir = faces[f]!;
    const t = faces[f + 2]!;
    if (any === 0 && t > 0) any = t;
    if (dir < 4 && side < 0) side = t;
    const match =
      (face === 'x' && (dir === 0 || dir === 1)) ||
      (face === 'y' && (dir === 2 || dir === 3)) ||
      (face === 'top' && dir === 4) ||
      (face === 'bottom' && dir === 5);
    if (match && tid < 0) tid = t;
  }
  const chosen = tid >= 0 ? tid : side >= 0 ? side : any;
  const strip = getGlobalBlockStrip();
  const cell = strip.w;
  const scale = Math.max(1, Math.floor(cell / CELL_PX));
  const baseY = chosen * cell;
  const out = new Uint8Array(CELL_PX * CELL_PX * 4);
  for (let dy = 0; dy < CELL_PX; dy++) {
    for (let dx = 0; dx < CELL_PX; dx++) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      const cnt = scale * scale;
      for (let sy = 0; sy < scale; sy++) {
        for (let sx = 0; sx < scale; sx++) {
          const px = dx * scale + sx;
          const py = baseY + dy * scale + sy;
          const off = (py * cell + px) * 4;
          r += strip.px[off]!;
          g += strip.px[off + 1]!;
          b += strip.px[off + 2]!;
          a += strip.px[off + 3]!;
        }
      }
      const dst = (dy * CELL_PX + dx) * 4;
      out[dst] = Math.round(r / cnt);
      out[dst + 1] = Math.round(g / cnt);
      out[dst + 2] = Math.round(b / cnt);
      out[dst + 3] = Math.round(a / cnt);
    }
  }
  return out;
};

const getLayer1Bundle = (): Layer1AtlasBundle => {
  if (layer1Cache) return layer1Cache;
  const tilePixels: Uint8Array[] = [];
  const tileByKey = new Map<string, number>();

  const registerFace = (source: MechPartName | string, face: 'x' | 'y' | 'top' | 'bottom', isState: boolean): number => {
    const key = `${isState ? 's:' : 'p:'}${source}|${face}`;
    const existing = tileByKey.get(key);
    if (existing !== undefined) return existing;
    const pixels = isState ? sampleStateFacePixels(source, face) : samplePartFacePixels(source as MechPartName, face);
    // 像素级去重（同面多方块共用同一瓦片，保持图集紧凑）
    const id = tilePixels.length;
    tilePixels.push(pixels);
    tileByKey.set(key, id);
    return id;
  };

  const blocks: ResolvedBlockTiles[] = MECH_BLOCK_DEFS.map((d) => {
    const useState = Boolean(d.state);
    const src = d.state ?? d.part!;
    const sideX = registerFace(src, 'x', useState);
    const sideY = registerFace(src, 'y', useState);
    const top = registerFace(src, 'top', useState);
    const bottom = registerFace(src, 'bottom', useState);

    let xTile = sideX;
    let yTile = sideY;
    let topTile = top;
    let bottomTile = bottom;
    let rotMask = 0;
    if (d.logAxis === 'x') {
      xTile = top;
      yTile = sideX;
      topTile = sideX;
      bottomTile = sideX;
      rotMask = 2 | 4;
    } else if (d.logAxis === 'y') {
      xTile = sideX;
      yTile = top;
      topTile = sideX;
      bottomTile = sideX;
      rotMask = 1;
    }

    const v0 = d.variants?.[0];
    const v1 = d.variants?.[1];
    const alt: [number, number, number, number] = [
      v0 ? registerFace(v0[0], 'x', v0[0].includes(':')) : -1,
      v1 ? registerFace(v1[0], 'x', v1[0].includes(':')) : -1,
      v0 ? v0[1] : 0,
      v1 ? v1[1] : 0,
    ];
    return { xTile, yTile, topTile, bottomTile, rotMask, alt };
  });

  // 图集高度向上补成 2 的幂次方便 mipmap
  const rawRows = Math.ceil(tilePixels.length / ATLAS_COLS);
  let rows = 1;
  while (rows < rawRows) rows *= 2;
  const w = ATLAS_COLS * CELL_PX;
  const h = rows * CELL_PX;
  const atlasBuf = new Uint8Array(w * h * 4);
  for (let id = 0; id < tilePixels.length; id++) {
    const cx = (id % ATLAS_COLS) * CELL_PX;
    const cy = Math.floor(id / ATLAS_COLS) * CELL_PX;
    const src = tilePixels[id]!;
    for (let y = 0; y < CELL_PX; y++) {
      const dstOff = ((cy + y) * w + cx) * 4;
      const srcOff = y * CELL_PX * 4;
      atlasBuf.set(src.subarray(srcOff, srcOff + CELL_PX * 4), dstOff);
    }
  }

  const texture = new THREE.DataTexture(atlasBuf, w, h, THREE.RGBAFormat);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;

  layer1Cache = { texture, rows, blocks };
  return layer1Cache;
};

let layer1MatCache: THREE.MeshStandardMaterial | null = null;
export const getMechCuboidMaterial = (): THREE.MeshStandardMaterial => {
  if (layer1MatCache) return layer1MatCache;
  const bundle = getLayer1Bundle();
  const material = new THREE.MeshStandardMaterial({ roughness: 0.94, metalness: 0, emissive: '#ffffff' });
  material.onBeforeCompile = (sh) => {
    sh.uniforms.mechAtlas = { value: bundle.texture };
    sh.vertexShader = sh.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute vec4 aTiles; attribute vec4 aAlt; attribute float aSwap;
varying vec3 vMP; varying vec3 vMN;
flat varying vec4 vTiles; flat varying vec4 vAlt; flat varying float vSwap;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
  vMP = (instanceMatrix * vec4(position, 1.0)).xyz;
  vMN = normal; vTiles = aTiles; vAlt = aAlt; vSwap = aSwap;`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform sampler2D mechAtlas;
varying vec3 vMP; varying vec3 vMN;
flat varying vec4 vTiles; flat varying vec4 vAlt; flat varying float vSwap;
vec3 mechSample(float tile, vec2 p) {
  vec2 grid = vec2(${ATLAS_COLS}.0, ${bundle.rows}.0);
  vec2 cell = vec2(mod(tile, grid.x), floor(tile / grid.x));
  vec2 uv = (cell + fract(p) * vec2(1.0, -1.0) + vec2(0.0, 1.0)) / grid;
  vec2 tc = p * ${CELL_PX}.0;
  float rho = max(length(dFdx(tc)), length(dFdy(tc)));
  return textureLod(mechAtlas, uv, clamp(log2(max(rho, 1e-6)), 0.0, 4.0)).rgb;
}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
  {
    vec3 n = normalize(vMN);
    vec3 a = abs(n);
    float tile; vec2 p; float sh; float bit;
    if (a.z > max(a.x, a.y)) { tile = n.z > 0.0 ? vTiles.z : vTiles.w; p = vMP.xy; sh = n.z > 0.0 ? 1.0 : 0.5; bit = 4.0; }
    else if (a.y > a.x) { tile = vTiles.y; p = vMP.xz; sh = 0.8; bit = 2.0; }
    else { tile = vTiles.x; p = vMP.yz; sh = 0.6; bit = 1.0; }
    if (mod(floor(vSwap / bit), 2.0) > 0.5) p = p.yx;
    if (vAlt.z + vAlt.w > 0.0) {
      ivec3 b = ivec3(floor(vMP - n * 0.5));
      uint h = uint(b.x + 4096) * 73856093u ^ uint(b.y + 4096) * 19349663u ^ uint(b.z + 4096) * 83492791u;
      h = (h ^ (h >> 13u)) * 1274126177u;
      float u = float((h ^ (h >> 16u)) & 65535u) / 65536.0;
      if (u < vAlt.z) tile = vAlt.x;
      else if (u < vAlt.z + vAlt.w) tile = vAlt.y;
    }
    diffuseColor.rgb *= mechSample(tile, p) * pow(sh, 2.2);
  }`,
      )
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = diffuseColor.rgb * 0.4;');
  };
  material.customProgramCacheKey = () => '边城机械动力长方体';
  layer1MatCache = material;
  return material;
};

export const getMechBlockTileInfo = (blockIdx: number): ResolvedBlockTiles => getLayer1Bundle().blocks[blockIdx]!;

// ---------- 二、Layer 2/3 方块模型几何缓存（支持 193 种 Create + 原版部件） ----------

export type GeoMat = { geo: THREE.BufferGeometry; mat: THREE.Material };
const MODEL_CENTER = [0.5, -0.5, 0.5] as const;
const partGeoCache = new Map<MechPartName, GeoMat[]>();

export const getMechPartGeos = (part: MechPartName): GeoMat[] => {
  const cached = partGeoCache.get(part);
  if (cached) return cached;
  const { pack, partData } = resolvePartPack(part);
  const byTex = new Map<number, { pos: number[]; nor: number[]; uv: number[]; idx: number[] }>();
  for (const quad of partData.quads) {
    let bucket = byTex.get(quad[0]!);
    if (!bucket) byTex.set(quad[0]!, (bucket = { pos: [], nor: [], uv: [], idx: [] }));
    const base = bucket.pos.length / 3;
    for (let k = 0; k < 4; k++) {
      bucket.pos.push(quad[1 + k * 3]! - MODEL_CENTER[0], quad[2 + k * 3]! - MODEL_CENTER[1], quad[3 + k * 3]! - MODEL_CENTER[2]);
      bucket.uv.push(quad[13 + k * 2]!, quad[14 + k * 2]!);
      bucket.nor.push(quad[21]!, quad[22]!, quad[23]!);
    }
    bucket.idx.push(base, base + 2, base + 1, base, base + 3, base + 2);
  }
  const out = [...byTex.entries()].map(([ti, bucket]) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(bucket.pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(bucket.nor, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(bucket.uv, 2));
    geo.setIndex(bucket.idx);
    const t = pack.model.textures[ti]!;
    const map = makeTexture(pack.atlas, t);
    const mat = new THREE.MeshStandardMaterial({
      map,
      alphaTest: t.cutout ? 0.5 : 0,
      side: t.cutout ? THREE.DoubleSide : THREE.FrontSide,
      roughness: 0.92,
      emissive: '#ffffff',
      emissiveMap: map,
      emissiveIntensity: 0.4,
    });
    return { geo, mat };
  });
  partGeoCache.set(part, out);
  return out;
};

// ---------- 三、7 种 Create 真 OBJ 资产缓存 ----------

export type ObjAssetKey = ObjWheelKind | StaticObjKind;
export type ObjAssetBundle = { geos: THREE.BufferGeometry[]; mat: THREE.MeshStandardMaterial };

const OBJ_CENTER = new THREE.Matrix4().makeTranslation(-0.5, -0.5, -0.5);
const objBundleCache = new Map<ObjAssetKey, ObjAssetBundle>();

const OBJ_SOURCES: Record<ObjAssetKey, { raw: unknown; uri: string; roughness: number; metalness: number }> = {
  largeWater: { raw: largeWheelRaw, uri: largeWheelPng, roughness: 0.88, metalness: 0 },
  smallWater: { raw: smallWheelRaw, uri: smallWheelPng, roughness: 0.88, metalness: 0 },
  flywheel: { raw: flywheelRaw, uri: flywheelPng, roughness: 0.55, metalness: 0.25 },
  chainCasing: { raw: chainCasingRaw, uri: chainCasingPng, roughness: 0.72, metalness: 0.18 },
  chainWheel: { raw: chainWheelRaw, uri: chainWheelPng, roughness: 0.65, metalness: 0.22 },
  chainShaft: { raw: chainShaftRaw, uri: chainShaftPng, roughness: 0.68, metalness: 0.2 },
  chainPorts: { raw: chainPortsRaw, uri: chainPortsPng, roughness: 0.72, metalness: 0.18 },
};

export const getCreateObjBundle = (kind: ObjAssetKey): ObjAssetBundle => {
  const hit = objBundleCache.get(kind);
  if (hit) return hit;
  const spec = OBJ_SOURCES[kind];
  const raw = spec.raw as unknown as ObjModel;
  const map = entityTexture(png(spec.uri));
  const mat = new THREE.MeshStandardMaterial({
    map,
    roughness: spec.roughness,
    metalness: spec.metalness,
    emissive: '#ffffff',
    emissiveMap: map,
    emissiveIntensity: 0.4,
    side: THREE.DoubleSide,
    alphaTest: 0.5,
  });
  const geos = Object.values(raw.groups).map((g) => objGeometry(g, OBJ_CENTER));
  const bundle = { geos, mat };
  objBundleCache.set(kind, bundle);
  return bundle;
};

// ---------- 四、无缝连通玻璃窗贴图与链条 / 水面贴图缓存 ----------

const windowMatCache = new Map<ConnectedWindowStyle, THREE.MeshStandardMaterial>();
export const getConnectedWindowMaterial = (style: ConnectedWindowStyle): THREE.MeshStandardMaterial => {
  const hit = windowMatCache.get(style);
  if (hit) return hit;
  const uri = style === 'ornate' ? ornateConnPng : style === 'industrial' ? industrialConnPng : framedConnPng;
  const img = png(uri);
  const map = new THREE.DataTexture(img.px, img.w, img.h, THREE.RGBAFormat);
  map.colorSpace = THREE.SRGBColorSpace;
  map.magFilter = THREE.NearestFilter;
  map.minFilter = THREE.NearestFilter;
  map.generateMipmaps = false;
  map.flipY = false;
  map.needsUpdate = true;
  const mat = new THREE.MeshStandardMaterial({
    map,
    transparent: true,
    alphaTest: 0.12,
    roughness: 0.28,
    metalness: 0.12,
    side: THREE.DoubleSide,
    emissive: '#ffffff',
    emissiveMap: map,
    emissiveIntensity: 0.35,
  });
  windowMatCache.set(style, mat);
  return mat;
};

let chainTexCache: THREE.DataTexture | null = null;
export const getZipChainTexture = (): THREE.DataTexture => {
  if (chainTexCache) return chainTexCache;
  const img = png(ironChainPng);
  const tex = new THREE.DataTexture(img.px, img.w, img.h, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.flipY = false;
  tex.needsUpdate = true;
  chainTexCache = tex;
  return tex;
};

let canalFramesCache: THREE.DataTexture[] | null = null;
export const getCanalWaterFrames = (): THREE.DataTexture[] => {
  if (canalFramesCache) return canalFramesCache;
  const strip = png(waterStillPng);
  const size = strip.w;
  canalFramesCache = Array.from({ length: strip.h / size }, (_, k) => {
    const tex = new THREE.DataTexture(strip.px.slice(k * size * size * 4, (k + 1) * size * size * 4), size, size, THREE.RGBAFormat);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestMipmapLinearFilter;
    tex.generateMipmaps = true;
    tex.flipY = false;
    tex.needsUpdate = true;
    return tex;
  });
  return canalFramesCache;
};

let canalMatCache: THREE.MeshStandardMaterial | null = null;
export const getCanalWaterMaterial = (): THREE.MeshStandardMaterial => {
  if (canalMatCache) return canalMatCache;
  const mat = new THREE.MeshStandardMaterial({
    map: getCanalWaterFrames()[0],
    color: '#3F76E4',
    roughness: 0.1,
    metalness: 0,
    transparent: true,
    depthWrite: false,
    emissive: '#ffffff',
  });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.selfLight = selfLight;
    sh.fragmentShader = 'uniform float selfLight;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = diffuseColor.rgb * selfLight;');
    patchWaterShader(sh);
  };
  mat.customProgramCacheKey = () => '边城机械运河水';
  mat.userData.waterLevel = true;
  canalMatCache = mat;
  return mat;
};
