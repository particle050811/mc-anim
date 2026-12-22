// 体素小物的几何和材质：小到一颗牙、一根触须，大到神果，都按格子记颜色，只画露在外面的面，放多大都是硬边像素块，不会糊。
// 坐标是场景坐标（Z 朝上），单位米。每个顶点带 glow（自发光倍数）：受光和发光在同一份材质里算，亮暗面还看得出来，泛光由画布统一做。
// 颜色都写 0xRRGGBB（sRGB 数值）。
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { lerp, mod, srgbToLinear } from '@engine/core/数学.ts';
import { simplex2 } from '@engine/core/噪声.ts';
import type { Png } from '@engine/model/贴图.ts';

export const blendHex = (a: number, b: number, t: number) => {
  const channel = (shift: number) => Math.round(lerp((a >> shift) & 255, (b >> shift) & 255, t)) << shift;
  return channel(16) | channel(8) | channel(0);
};
export const scaleHex = (c: number, k: number) => {
  const channel = (shift: number) => Math.min(255, Math.max(0, Math.round(((c >> shift) & 255) * k))) << shift;
  return channel(16) | channel(8) | channel(0);
};
/** 贴图上一个像素的颜色，坐标超出就绕回来；透明的给 null */
export const texelHex = (image: Png, x: number, y: number) => {
  const i = (mod(Math.floor(y), image.h) * image.w + mod(Math.floor(x), image.w)) * 4;
  return image.px[i + 3]! < 128 ? null : (image.px[i]! << 16) | (image.px[i + 1]! << 8) | image.px[i + 2]!;
};

/** 三维连续噪声 −1～1：三个平面的二维噪声叠起来，盒子的几个面接缝处花纹连得上 */
export const noise3 = (seed: number) => {
  const a = simplex2(seed), b = simplex2(seed + 101), c = simplex2(seed + 211);
  return (x: number, y: number, z: number) => (a(x + 3.1, y - 7.7) + b(y + 5.3, z + 1.9) + c(z - 2.6, x + 9.4)) / 2.1;
};

// ---------- 网格缓冲 ----------
export type SolidBuffer = { pos: number[]; nor: number[]; col: number[]; glow: number[]; idx: number[] };
export const solidBuffer = (): SolidBuffer => ({ pos: [], nor: [], col: [], glow: [], idx: [] });
/** 一个四边形，四个角从外面看逆时针 */
export const pushQuad = (out: SolidBuffer, corners: readonly (readonly number[])[], normal: readonly number[], color: number, glow = 0) => {
  const base = out.pos.length / 3;
  const [r, g, b] = [srgbToLinear(((color >> 16) & 255) / 255), srgbToLinear(((color >> 8) & 255) / 255), srgbToLinear((color & 255) / 255)];
  for (const p of corners) {
    out.pos.push(p[0]!, p[1]!, p[2]!);
    out.nor.push(normal[0]!, normal[1]!, normal[2]!);
    out.col.push(r, g, b);
    out.glow.push(glow);
  }
  out.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
};
export const solidGeometry = (out: SolidBuffer) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(out.pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(out.nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(out.col, 3));
  g.setAttribute('glow', new THREE.Float32BufferAttribute(out.glow, 1));
  g.setIndex(out.idx);
  return g;
};

// 六个面：法线，单位格里的四个角（从外面看逆时针）
export const cubeFaces: readonly (readonly [readonly [number, number, number], readonly (readonly [number, number, number])[]])[] = [
  [[1, 0, 0], [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]]],
  [[-1, 0, 0], [[0, 1, 0], [0, 0, 0], [0, 0, 1], [0, 1, 1]]],
  [[0, 1, 0], [[1, 1, 0], [0, 1, 0], [0, 1, 1], [1, 1, 1]]],
  [[0, -1, 0], [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]]],
  [[0, 0, 1], [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]]],
  [[0, 0, -1], [[0, 1, 0], [1, 1, 0], [1, 0, 0], [0, 0, 0]]],
];
export const faceXp = 0, faceXn = 1, faceYp = 2, faceYn = 3, faceZp = 4, faceZn = 5;

/** 颜色盒子（米）：at 是中心 */
export const pushColorBox = (out: SolidBuffer, at: readonly number[], size: readonly number[], color: number, glow = 0) => {
  for (const [normal, corners] of cubeFaces) {
    pushQuad(out, corners.map((c) => c.map((v, i) => at[i]! + (v - 0.5) * size[i]!)), normal, color, glow);
  }
};

// ---------- 体素格子 ----------
const half = 1024, span = 2048;
const keyOf = (x: number, y: number, z: number) => ((x + half) * span + (y + half)) * span + (z + half);
export type Voxels = {
  set: (x: number, y: number, z: number, color: number, glow?: number) => void;
  drop: (x: number, y: number, z: number) => void;
  has: (x: number, y: number, z: number) => boolean;
  at: (x: number, y: number, z: number) => number | undefined;
  each: (visit: (x: number, y: number, z: number, color: number, glow: number) => void) => void;
  count: () => number;
  /** cell 一格多大（米），origin 是格 (0,0,0) 的最小角。paint 给了就按面另定颜色（贴图贴到各个面上） */
  geometry: (cell: number, origin?: V3, paint?: (x: number, y: number, z: number, face: number, color: number) => number) => THREE.BufferGeometry;
  /** 每格一张 16×16 方块贴图里的一角：color 当贴图号用，tiles 是横排几张。贴图按世界里 16 像素 = 1 米铺 */
  tileGeometry: (cell: number, origin: V3, tiles: number) => THREE.BufferGeometry;
};
export const makeVoxels = (): Voxels => {
  const cells = new Map<number, { x: number; y: number; z: number; color: number; glow: number }>();
  const has = (x: number, y: number, z: number) => cells.has(keyOf(x, y, z));
  return {
    set: (x, y, z, color, glow = 0) => void cells.set(keyOf(x, y, z), { x, y, z, color, glow }),
    drop: (x, y, z) => void cells.delete(keyOf(x, y, z)),
    has,
    at: (x, y, z) => cells.get(keyOf(x, y, z))?.color,
    each: (visit) => cells.forEach((v) => visit(v.x, v.y, v.z, v.color, v.glow)),
    count: () => cells.size,
    geometry: (cell, origin = [0, 0, 0], paint) => {
      const out = solidBuffer();
      for (const { x, y, z, color, glow } of cells.values()) {
        cubeFaces.forEach(([n, corners], face) => {
          if (has(x + n[0], y + n[1], z + n[2])) return;
          pushQuad(out, corners.map((c) => [origin[0] + (x + c[0]) * cell, origin[1] + (y + c[1]) * cell, origin[2] + (z + c[2]) * cell]), n, paint ? paint(x, y, z, face, color) : color, glow);
        });
      }
      return solidGeometry(out);
    },
    tileGeometry: (cell, origin, tiles) => {
      const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [];
      const e = 0.01, sheet = tiles * 16;
      for (const { x, y, z, color: tile } of cells.values()) {
        for (const [n, corners] of cubeFaces) {
          if (has(x + n[0], y + n[1], z + n[2])) continue;
          const base = pos.length / 3;
          // 面里横竖两个方向：竖面用（水平，z），顶底面用（x，y）
          const [ua, va] = n[2] !== 0 ? [0, 1] : [n[0] !== 0 ? 1 : 0, 2];
          const cellIndex = [x, y, z], texels = cell * 16;
          const u0 = mod(cellIndex[ua!]! * texels, 16), v0 = mod(cellIndex[va!]! * texels, 16);
          for (const c of corners) {
            pos.push(origin[0] + (x + c[0]) * cell, origin[1] + (y + c[1]) * cell, origin[2] + (z + c[2]) * cell);
            nor.push(...n);
            const u = u0 + (c[ua!]! ? texels - e : e), v = v0 + (c[va!]! ? texels - e : e);
            uv.push((tile * 16 + u) / sheet, 1 - v / 16);
          }
          idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx);
      return g;
    },
  };
};

// ---------- 材质 ----------
export type GlowMaterial = { material: THREE.MeshStandardMaterial; /** 全体自发光再乘几倍 */ glow: { value: number }; /** 自发光往这个颜色偏（线性），alpha 是偏多少 */ tint: { value: THREE.Vector4 } };
/** 体素小物的材质：顶点色受光，再加上 顶点色 × glow 的自发光 */
export const makeGlowMaterial = (strength = 1): GlowMaterial => {
  const glow = { value: strength }, tint = { value: new THREE.Vector4(1, 1, 1, 0) };
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.voxelGlow = glow;
    shader.uniforms.voxelTint = tint;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float glow;\nvarying float vVoxelGlow;').replace('#include <begin_vertex>', '#include <begin_vertex>\n  vVoxelGlow = glow;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vVoxelGlow;\nuniform float voxelGlow;\nuniform vec4 voxelTint;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += mix( diffuseColor.rgb, voxelTint.rgb, voxelTint.a ) * vVoxelGlow * voxelGlow;');
  };
  material.customProgramCacheKey = () => '生物-体素发光';
  return { material, glow, tint };
};
let common: GlowMaterial | null = null;
/** 不用单独调亮度的体素小物共用这一份 */
export const plainGlowMaterial = () => (common ??= makeGlowMaterial()).material;
