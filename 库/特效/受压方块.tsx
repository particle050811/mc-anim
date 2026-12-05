// 受压倾斜方块与原版挖掘裂纹的渲染组件 `<PressedBlocks plan sec />`（计划见 受压方块计划.ts）：
// 挂在场景坐标（Z 朝上）的组里，与方块网格、方块崩碎同一套坐标系。
// 合批画三层：
// 1. 受压倾斜整格方块与坑沿半埋碎块（InstancedMesh）：真实方块图集（blockAtlas）+ 原版面明暗 + 同遍片元融绘原版 destroy_stage_0..9 像素裂纹（零 z-fighting）；
// 2. 洞壁与坑底补面（BufferGeometry）：冲击瞬间补全被压斜/下陷格新露出来的邻格面，杜绝缝隙露虚空；
// 3. 外圈未翻起地面与碎坑底面的原版 destroy_stage 像素裂纹贴片（BufferGeometry，几何微抬 +0.008 防对数深度 z-fighting）。
import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { selfLight } from '../../engine/light/光照配比.ts';
import { png } from '../../engine/model/贴图.ts';
import { blockAtlas, blockAtlasGlsl } from '../../engine/voxel/真实方块图集.ts';
import { pressedPiecePoseAt, type CavityFaces, type PressedBlockPlan, type SurfaceCrackPatch } from './受压方块计划.ts';
import crack0Png from 'asset:贴图/镜头/6-3-2/方块/裂纹0';
import crack1Png from 'asset:贴图/镜头/6-3-2/方块/裂纹1';
import crack2Png from 'asset:贴图/镜头/6-3-2/方块/裂纹2';
import crack3Png from 'asset:贴图/镜头/6-3-2/方块/裂纹3';
import crack4Png from 'asset:贴图/镜头/6-3-2/方块/裂纹4';
import crack5Png from 'asset:贴图/镜头/6-3-2/方块/裂纹5';
import crack6Png from 'asset:贴图/镜头/6-3-2/方块/裂纹6';
import crack7Png from 'asset:贴图/镜头/6-3-2/方块/裂纹7';
import crack8Png from 'asset:贴图/镜头/6-3-2/方块/裂纹8';
import crack9Png from 'asset:贴图/镜头/6-3-2/方块/裂纹9';

export {
  planPressedBlocks,
  pressedHideBoxes,
  pressedHideBoxesAt,
  pressedPiecePoseAt,
  type CavityFaces,
  type ClusterMode,
  type PressedBlockPiece,
  type PressedBlockPlan,
  type PressedBlockWorld,
  type PressedImpact,
  type PressedPiecePose,
  type SurfaceCrackPatch,
} from './受压方块计划.ts';

const CRACK_ASSETS = [
  crack0Png,
  crack1Png,
  crack2Png,
  crack3Png,
  crack4Png,
  crack5Png,
  crack6Png,
  crack7Png,
  crack8Png,
  crack9Png,
] as const;

// 10 张 16×16 原版 destroy_stage 横向拼成 160×16 最近邻图集（原始字节，不做 sRGB 转换，方便着色器精确区分深缝 61 与亮茬 155）
let crackAtlasCache: THREE.DataTexture | null = null;
const destroyStageAtlas = (): THREE.DataTexture => {
  if (crackAtlasCache) return crackAtlasCache;
  const decoded = CRACK_ASSETS.map((uri) => png(uri));
  const cellW = decoded[0]!.w;
  const cellH = decoded[0]!.h;
  const totalW = cellW * 10;
  const data = new Uint8Array(totalW * cellH * 4);
  for (let stage = 0; stage < 10; stage++) {
    const img = decoded[stage]!;
    for (let y = 0; y < cellH; y++) {
      const srcOff = y * cellW * 4;
      const dstOff = (y * totalW + stage * cellW) * 4;
      data.set(img.px.subarray(srcOff, srcOff + cellW * 4), dstOff);
    }
  }
  const tex = new THREE.DataTexture(data, totalW, cellH, THREE.RGBAFormat);
  tex.colorSpace = THREE.NoColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.flipY = false;
  tex.needsUpdate = true;
  crackAtlasCache = tex;
  return tex;
};

const sampleBlockGlsl = (cell: number) => `
${blockAtlasGlsl()}
vec4 pressedBlockSample(sampler2D atlasTex, float layer, vec2 local, float lod) {
  return textureLod(atlasTex, atlasUv(layer, clamp(local, 0.0, 0.99999)), lod);
}
float pressedBlockLod(vec2 local) {
  vec2 tc = local * ${cell}.0;
  return clamp(log2(max(max(length(dFdx(tc)), length(dFdy(tc))), 1e-6)), 0.0, ${Math.log2(cell)}.0);
}`;

const sampleCrackGlsl = `
vec2 pressedRotUv(vec2 uv, float rotQ) {
  if (rotQ < 0.5) return uv;
  if (rotQ < 1.5) return vec2(1.0 - uv.y, uv.x);
  if (rotQ < 2.5) return vec2(1.0 - uv.x, 1.0 - uv.y);
  return vec2(uv.y, 1.0 - uv.x);
}
vec4 pressedCrackSample(sampler2D crackAtlas, float stage, vec2 uv, float rotQ) {
  vec2 ruv = pressedRotUv(clamp(uv, 0.0, 0.9999), rotQ);
  float s = clamp(floor(stage + 0.5), 0.0, 9.0);
  return texture2D(crackAtlas, vec2((s + ruv.x) / 10.0, ruv.y));
}`;

type SharedUniforms = {
  uSec: { value: number };
  uBlockAtlas: { value: THREE.Texture };
  uCrackAtlas: { value: THREE.Texture };
  uFaceShade: { value: number };
};

// 单位方盒：6 个面外法线逆时针，贴图 u 朝右、v 朝下，面号 0..5 = 场景 +x −x +y −y +z −z
const buildUnitCubeGeometry = () => {
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const face: number[] = [];
  const idx: number[] = [];
  const dirs: [number[], number[], number[]][] = [
    [[1, 0, 0], [0, 1, 0], [0, 0, -1]],
    [[-1, 0, 0], [0, -1, 0], [0, 0, -1]],
    [[0, 1, 0], [-1, 0, 0], [0, 0, -1]],
    [[0, -1, 0], [1, 0, 0], [0, 0, -1]],
    [[0, 0, 1], [1, 0, 0], [0, -1, 0]],
    [[0, 0, -1], [1, 0, 0], [0, 1, 0]],
  ];
  dirs.forEach(([n, u, v], d) => {
    const base = pos.length / 3;
    for (const [su, sv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
      pos.push(
        n[0]! * 0.5 + u[0]! * su * 0.5 + v[0]! * sv * 0.5,
        n[1]! * 0.5 + u[1]! * su * 0.5 + v[1]! * sv * 0.5,
        n[2]! * 0.5 + u[2]! * su * 0.5 + v[2]! * sv * 0.5,
      );
      nor.push(n[0]!, n[1]!, n[2]!);
      uv.push((su + 1) * 0.5, (sv + 1) * 0.5);
      face.push(d);
    }
    const cross = [
      u[1]! * v[2]! - u[2]! * v[1]!,
      u[2]! * v[0]! - u[0]! * v[2]!,
      u[0]! * v[1]! - u[1]! * v[0]!,
    ];
    const ccw = cross[0]! * n[0]! + cross[1]! * n[1]! + cross[2]! * n[2]! > 0;
    if (ccw) idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    else idx.push(base, base + 2, base + 1, base, base + 3, base + 2);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('pUv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('pFace', new THREE.Float32BufferAttribute(face, 1));
  g.setIndex(idx);
  return g;
};

// 受压方块材质：真实方块图集 + 原版面明暗 + 同遍片元融合 destroy_stage_0..9 像素裂纹（零 z-fighting）
const createPieceMaterial = (u: SharedUniforms) => {
  const cell = blockAtlas().cell;
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.95, emissive: '#ffffff' });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uBlockAtlas = u.uBlockAtlas;
    sh.uniforms.uCrackAtlas = u.uCrackAtlas;
    sh.uniforms.uFaceShade = u.uFaceShade;
    sh.uniforms.selfLight = selfLight;
    sh.vertexShader =
      'attribute vec2 pUv;\nattribute float pFace;\nattribute vec3 iTexA;\nattribute vec3 iTexB;\nattribute vec3 iTint;\nattribute float iMask;\nattribute vec2 iCrack;\nuniform float uFaceShade;\nvarying vec2 vPUv;\nvarying float vPFace;\nvarying float vTexId;\nvarying vec3 vTintC;\nvarying float vTinted;\nvarying float vShade;\nvarying vec2 vCrack;\n' +
      sh.vertexShader
        .replace(
          '#include <beginnormal_vertex>',
          [
            '#include <beginnormal_vertex>',
            '\tvec3 pShadeN = normalize(mat3(instanceMatrix) * objectNormal);',
            '\tfloat pShadeSide = mix(0.8, 0.6, abs(pShadeN.x) / max(1e-4, abs(pShadeN.x) + abs(pShadeN.y)));',
            '\tvShade = mix(1.0, pShadeN.z >= 0.0 ? mix(pShadeSide, 1.0, pShadeN.z) : mix(pShadeSide, 0.5, -pShadeN.z), uFaceShade);',
          ].join('\n'),
        )
        .replace(
          '#include <uv_vertex>',
          [
            '#include <uv_vertex>',
            '\tvTexId = pFace < 0.5 ? iTexA.x : pFace < 1.5 ? iTexA.y : pFace < 2.5 ? iTexA.z : pFace < 3.5 ? iTexB.x : pFace < 4.5 ? iTexB.y : iTexB.z;',
            '\tvPUv = pUv;',
            '\tvPFace = pFace;',
            '\tvTinted = mod(floor(iMask / exp2(floor(pFace + 0.5))), 2.0);',
            '\tvTintC = iTint;',
            '\tvCrack = iCrack;',
          ].join('\n'),
        );
    sh.fragmentShader =
      'uniform sampler2D uBlockAtlas;\nuniform sampler2D uCrackAtlas;\nuniform float selfLight;\nvarying vec2 vPUv;\nvarying float vPFace;\nvarying float vTexId;\nvarying vec3 vTintC;\nvarying float vTinted;\nvarying float vShade;\nvarying vec2 vCrack;\n' +
      sampleBlockGlsl(cell) +
      sampleCrackGlsl +
      '\n' +
      sh.fragmentShader
        .replace('#include <opaque_fragment>', '\toutgoingLight *= vShade;\n#include <opaque_fragment>')
        .replace(
          '#include <map_fragment>',
          [
            '{',
            '\tif (pressedBlockSample(uBlockAtlas, vTexId, vPUv, 0.0).a < 0.5) discard;',
            '\tvec3 c = pressedBlockSample(uBlockAtlas, vTexId, vPUv, pressedBlockLod(vPUv)).rgb;',
            '\tif (vTinted > 0.5) c *= vTintC;',
            '\tif (vCrack.x >= 0.0 && vPFace < 4.5) {',
            '\t\tfloat st = vPFace > 3.5 ? vCrack.x : max(0.0, vCrack.x - 1.0);',
            '\t\tvec4 ck = pressedCrackSample(uCrackAtlas, st, vPUv, vCrack.y);',
            '\t\tif (ck.a >= 0.1) {',
            '\t\t\tif (ck.r < 0.4) c *= 0.05;',
            '\t\t\telse c = max(c * 1.32, c + vec3(0.022, 0.028, 0.034));',
            '\t\t}',
            '\t}',
            '\tdiffuseColor.rgb *= c;',
            '}',
          ].join('\n'),
        )
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = diffuseColor.rgb * selfLight;');
  };
  mat.customProgramCacheKey = () => 'pressed-blocks-pieces';
  return mat;
};

// 洞壁与坑底补面材质：与方块崩碎洞壁同口径，带时间窗裁剪（冲击前不画，冲击瞬间立即显现）
const createCavityMaterial = (u: SharedUniforms) => {
  const cell = blockAtlas().cell;
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.95, emissive: '#ffffff' });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uSec = u.uSec;
    sh.uniforms.uBlockAtlas = u.uBlockAtlas;
    sh.uniforms.selfLight = selfLight;
    sh.vertexShader =
      'attribute vec2 pUv;\nattribute vec3 pTex;\nattribute vec3 pTint;\nattribute float pAo;\nattribute vec2 pWin;\nuniform float uSec;\nvarying vec2 vPUv;\nvarying vec3 vPTex;\nvarying vec3 vPTint;\nvarying float vPAo;\n' +
      sh.vertexShader
        .replace('#include <uv_vertex>', '#include <uv_vertex>\n\tvPUv = pUv; vPTex = pTex; vPTint = pTint; vPAo = pAo;')
        .replace('#include <project_vertex>', '#include <project_vertex>\n\tif (uSec < pWin.x || uSec >= pWin.y) gl_Position = vec4(0.0, 0.0, 2.0, 1.0);');
    sh.fragmentShader =
      'uniform sampler2D uBlockAtlas;\nuniform float selfLight;\nvarying vec2 vPUv;\nvarying vec3 vPTex;\nvarying vec3 vPTint;\nvarying float vPAo;\n' +
      sampleBlockGlsl(cell) +
      '\n' +
      sh.fragmentShader
        .replace(
          '#include <map_fragment>',
          [
            '{',
            '\tif (pressedBlockSample(uBlockAtlas, vPTex.x, vPUv, 0.0).a < 0.5) discard;',
            '\tfloat lod = pressedBlockLod(vPUv);',
            '\tvec3 c = pressedBlockSample(uBlockAtlas, vPTex.x, vPUv, lod).rgb;',
            '\tif (vPTex.z > 0.5) c *= vPTint;',
            '\tif (vPTex.y > -0.5) {',
            '\t\tfloat ok = step(0.5, pressedBlockSample(uBlockAtlas, vPTex.y, vPUv, 0.0).a);',
            '\t\tc = mix(c, pressedBlockSample(uBlockAtlas, vPTex.y, vPUv, lod).rgb * vPTint, ok);',
            '\t}',
            '\tdiffuseColor.rgb *= c * vPAo;',
            '}',
          ].join('\n'),
        )
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = diffuseColor.rgb * selfLight;');
  };
  mat.customProgramCacheKey = () => 'pressed-blocks-cavity';
  return mat;
};

// 外圈未翻起地面与碎坑底面的原版 destroy_stage 像素裂纹贴片（受场景光照与雾，纯像素风）
const SURFACE_VERT = /* glsl */ `
#include <common>
#include <fog_pars_vertex>
#include <logdepthbuf_pars_vertex>
uniform float uSec;
attribute vec2 aUv;
attribute vec4 aMeta; // x=startSec, y=growSec, z=stage, w=rotQ
varying vec2 vUv;
varying vec4 vMeta;
varying vec3 vNormal;
varying vec3 vViewPos;
void main() {
  vUv = aUv;
  vMeta = aMeta;
  vNormal = normalize(normalMatrix * vec3(0.0, 0.0, 1.0));
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  vViewPos = mvPosition.xyz;
  if (uSec < aMeta.x) {
    gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
  } else {
    gl_Position = projectionMatrix * mvPosition;
  }
  #include <logdepthbuf_vertex>
  #include <fog_vertex>
}`;

const SURFACE_FRAG = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <lights_pars_begin>
uniform float uSec;
uniform sampler2D uCrackAtlas;
varying vec2 vUv;
varying vec4 vMeta;
varying vec3 vNormal;
varying vec3 vViewPos;
${sampleCrackGlsl}
void main() {
  #include <logdepthbuf_fragment>
  float age = uSec - vMeta.x;
  if (age < 0.0) discard;
  float k = clamp(age / max(0.01, vMeta.y), 0.0, 1.0);
  float st = mix(max(0.0, vMeta.z - 3.0), vMeta.z, k);
  vec4 ck = pressedCrackSample(uCrackAtlas, st, vUv, vMeta.w);
  if (ck.a < 0.1) discard;
  if (ck.r < 0.4) {
    gl_FragColor = vec4(0.004, 0.005, 0.007, 0.86);
  } else {
    vec3 n = normalize(vNormal);
    vec3 irr = getAmbientLightIrradiance(ambientLightColor);
    #if NUM_HEMI_LIGHTS > 0
    #pragma unroll_loop_start
    for ( int i = 0; i < NUM_HEMI_LIGHTS; i ++ ) {
      irr += getHemisphereLightIrradiance( hemisphereLights[ i ], n );
    }
    #pragma unroll_loop_end
    #endif
    #if NUM_DIR_LIGHTS > 0
    #pragma unroll_loop_start
    for ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) {
      irr += directionalLights[ i ].color * max( 0.0, dot( n, directionalLights[ i ].direction ) );
    }
    #pragma unroll_loop_end
    #endif
    #if NUM_POINT_LIGHTS > 0
    #pragma unroll_loop_start
    for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) {
      {
        vec3 l = pointLights[ i ].position - vViewPos;
        float d = length( l );
        irr += pointLights[ i ].color * getDistanceAttenuation( d, pointLights[ i ].distance, pointLights[ i ].decay ) * max( 0.0, dot( n, l / max( d, 1e-4 ) ) );
      }
    }
    #pragma unroll_loop_end
    #endif
    vec3 rimCol = vec3(0.24, 0.29, 0.34) * (irr * RECIPROCAL_PI + vec3(0.14));
    gl_FragColor = vec4(rimCol, 0.32);
  }
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

const buildCavityGeometry = (f: CavityFaces) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(f.pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(f.nor, 3));
  g.setAttribute('pUv', new THREE.BufferAttribute(f.uv, 2));
  g.setAttribute('pTex', new THREE.BufferAttribute(f.tex, 3));
  g.setAttribute('pTint', new THREE.BufferAttribute(f.tint, 3));
  g.setAttribute('pAo', new THREE.BufferAttribute(f.ao, 1));
  g.setAttribute('pWin', new THREE.BufferAttribute(f.win, 2));
  g.setIndex(new THREE.BufferAttribute(f.index, 1));
  g.computeBoundingSphere();
  return g;
};

const buildSurfaceCrackGeometry = (patches: readonly SurfaceCrackPatch[]) => {
  const pos: number[] = [];
  const uv: number[] = [];
  const meta: number[] = [];
  const idx: number[] = [];
  for (const p of patches) {
    const base = pos.length / 3;
    const [cx, cy, cz] = p.center;
    const h = 0.5;
    // 场景 Z 朝上，逆时针正面朝 +Z
    pos.push(cx - h, cy - h, cz, cx + h, cy - h, cz, cx + h, cy + h, cz, cx - h, cy + h, cz);
    uv.push(0, 1, 1, 1, 1, 0, 0, 0);
    for (let k = 0; k < 4; k++) meta.push(p.startSec, p.growSec, p.stage, p.rot);
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aUv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aMeta', new THREE.Float32BufferAttribute(meta, 4));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
};

const writeInstanceMatrix = (
  out: Float32Array,
  offset: number,
  pos: readonly [number, number, number],
  quat: readonly [number, number, number, number],
  scale: readonly [number, number, number],
) => {
  const [x, y, z, w] = quat;
  const [sx, sy, sz] = scale;
  const x2 = x + x;
  const y2 = y + y;
  const z2 = z + z;
  const xx = x * x2;
  const xy = x * y2;
  const xz = x * z2;
  const yy = y * y2;
  const yz = y * z2;
  const zz = z * z2;
  const wx = w * x2;
  const wy = w * y2;
  const wz = w * z2;
  out[offset] = (1 - (yy + zz)) * sx;
  out[offset + 1] = (xy + wz) * sx;
  out[offset + 2] = (xz - wy) * sx;
  out[offset + 3] = 0;
  out[offset + 4] = (xy - wz) * sy;
  out[offset + 5] = (1 - (xx + zz)) * sy;
  out[offset + 6] = (yz + wx) * sy;
  out[offset + 7] = 0;
  out[offset + 8] = (xz + wy) * sz;
  out[offset + 9] = (yz - wx) * sz;
  out[offset + 10] = (1 - (xx + yy)) * sz;
  out[offset + 11] = 0;
  out[offset + 12] = pos[0];
  out[offset + 13] = pos[1];
  out[offset + 14] = pos[2];
  out[offset + 15] = 1;
};

const srgbToLin = (v: number) => Math.pow(v, 2.2);

type BuiltPressed = {
  uniforms: SharedUniforms;
  piecesMesh: THREE.InstancedMesh | null;
  crackAttr: THREE.InstancedBufferAttribute | null;
  cavityMesh: THREE.Mesh | null;
  surfaceMesh: THREE.Mesh | null;
  surfaceUniformSec: { value: number } | null;
  dispose: () => void;
};

const buildMeshes = (plan: PressedBlockPlan): BuiltPressed => {
  const atlas = blockAtlas();
  const crackAtlas = destroyStageAtlas();
  const uniforms: SharedUniforms = {
    uSec: { value: 0 },
    uBlockAtlas: { value: atlas.original },
    uCrackAtlas: { value: crackAtlas },
    uFaceShade: { value: 1 },
  };
  const disposables: { dispose: () => void }[] = [];

  let piecesMesh: THREE.InstancedMesh | null = null;
  let crackAttr: THREE.InstancedBufferAttribute | null = null;
  const count = plan.pieces.length;
  if (count > 0) {
    const g = buildUnitCubeGeometry();
    const texA = new Float32Array(count * 3);
    const texB = new Float32Array(count * 3);
    const tint = new Float32Array(count * 3);
    const mask = new Float32Array(count);
    const crack = new Float32Array(count * 2);
    plan.pieces.forEach((p, i) => {
      texA.set([p.tex[0], p.tex[1], p.tex[2]], i * 3);
      texB.set([p.tex[3], p.tex[4], p.tex[5]], i * 3);
      tint.set([srgbToLin(p.tint[0]), srgbToLin(p.tint[1]), srgbToLin(p.tint[2])], i * 3);
      mask[i] = p.tintMask;
      crack[i * 2] = -1;
      crack[i * 2 + 1] = p.crackRot;
    });
    g.setAttribute('iTexA', new THREE.InstancedBufferAttribute(texA, 3));
    g.setAttribute('iTexB', new THREE.InstancedBufferAttribute(texB, 3));
    g.setAttribute('iTint', new THREE.InstancedBufferAttribute(tint, 3));
    g.setAttribute('iMask', new THREE.InstancedBufferAttribute(mask, 1));
    crackAttr = new THREE.InstancedBufferAttribute(crack, 2);
    crackAttr.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iCrack', crackAttr);
    const m = createPieceMaterial(uniforms);
    piecesMesh = new THREE.InstancedMesh(g, m, count);
    piecesMesh.frustumCulled = false;
    piecesMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    disposables.push(g, m);
  }

  let cavityMesh: THREE.Mesh | null = null;
  if (plan.cavityFaces.faceCount > 0) {
    const g = buildCavityGeometry(plan.cavityFaces);
    const m = createCavityMaterial(uniforms);
    cavityMesh = new THREE.Mesh(g, m);
    disposables.push(g, m);
  }

  let surfaceMesh: THREE.Mesh | null = null;
  let surfaceUniformSec: { value: number } | null = null;
  if (plan.surfaceCracks.length > 0) {
    const g = buildSurfaceCrackGeometry(plan.surfaceCracks);
    const uSec = { value: 0 };
    const m = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([
        THREE.UniformsLib.lights,
        THREE.UniformsLib.fog,
        { uSec, uCrackAtlas: { value: crackAtlas } },
      ]),
      vertexShader: SURFACE_VERT,
      fragmentShader: SURFACE_FRAG,
      lights: true,
      fog: true,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    surfaceUniformSec = m.uniforms.uSec as { value: number };
    surfaceMesh = new THREE.Mesh(g, m);
    surfaceMesh.renderOrder = 3;
    disposables.push(g, m);
  }

  return {
    uniforms,
    piecesMesh,
    crackAttr,
    cavityMesh,
    surfaceMesh,
    surfaceUniformSec,
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
};

/**
 * MC 风格受压倾斜方块与原版挖掘裂纹渲染组件。
 * @param plan planPressedBlocks 生成的计划（同一个对象仅建一次 GPU 缓冲）
 * @param sec 当前时刻（与 plan.impacts[].sec 同钟）
 * @param faceShade 是否乘原版面明暗（顶 1、南北 0.8、东西 0.6、底 0.5），默认 true 增强倾斜方块立体感
 */
export const PressedBlocks: React.FC<{ plan: PressedBlockPlan; sec: number; faceShade?: boolean }> = ({
  plan,
  sec,
  faceShade = true,
}) => {
  const built = useMemo(() => buildMeshes(plan), [plan]);
  useEffect(() => () => built.dispose(), [built]);

  built.uniforms.uSec.value = sec;
  built.uniforms.uFaceShade.value = faceShade ? 1 : 0;
  if (built.surfaceUniformSec) built.surfaceUniformSec.value = sec;

  if (built.piecesMesh && built.crackAttr) {
    const matArr = built.piecesMesh.instanceMatrix.array as Float32Array;
    const ckArr = built.crackAttr.array as Float32Array;
    plan.pieces.forEach((p, i) => {
      const pose = pressedPiecePoseAt(p, sec);
      if (pose.scale[0] <= 0 && pose.scale[1] <= 0 && pose.scale[2] <= 0) {
        matArr.fill(0, i * 16, i * 16 + 16);
      } else {
        writeInstanceMatrix(matArr, i * 16, pose.pos, pose.quat, pose.scale);
      }
      ckArr[i * 2] = pose.crackStage;
    });
    built.piecesMesh.instanceMatrix.needsUpdate = true;
    built.crackAttr.needsUpdate = true;
  }

  return (
    <>
      {built.cavityMesh && <primitive object={built.cavityMesh} />}
      {built.piecesMesh && <primitive object={built.piecesMesh} />}
      {built.surfaceMesh && sec >= plan.firstSec - 1e-6 && <primitive object={built.surfaceMesh} />}
    </>
  );
};
