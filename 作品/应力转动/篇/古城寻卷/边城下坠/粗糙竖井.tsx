// B4 粗糙不平整塌陷竖井渲染模块：
// 1. RoughShaftWallsMesh：合并单次 draw call 的粗糙地质分层井壁（blockAtlas + 原版 4 邻域体素角 AO + 四向面明暗，零塑料感），
//    精确扣除被 11364 连块压斜地壳接管的表层格，与 PressedBlocks 的 cavityFaces 零共面零 z-fighting；
// 2. RoughShaftDynamic：挂于 ShaftFill 内随物理秒 w 驱动——
//    - 直接复用 @库/特效/受压方块.tsx（11364 clusterMode='slab' 连块压斜石砖地壳 + 深暗断缝 + 原版 destroy_stage 裂纹）；
//    - 4 块震起厚石板承托台（精确承托 Guard 0/7/8 与黄叛起跳点 +0.5 高度）与真实塌口实心沿半埋斜插石块；
//    - 塌口内部剥落台阶原版 destroy_stage 表面裂纹；
//    - 地下断面（dz = -1 .. -3）露头的 Create 断裂铜管与扭曲金属桁架（锤底砸穿至对应深度时显现）。
import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { clamp, clamp01, easeOutCubic, lerp, rad, smoothstep01 } from '@engine/core/数学.ts';
import { selfLight } from '@engine/light/光照配比.ts';
import { png } from '@engine/model/贴图.ts';
import { blockGridOf } from '@engine/voxel/方块格.ts';
import { blockAtlas, blockAtlasGlsl } from '@engine/voxel/真实方块图集.ts';
import { defaultBlockTable, faceStride } from '@engine/voxel/真实方块表.ts';
import {
  PressedBlocks,
  planPressedBlocks,
  type PressedBlockPlan,
  type PressedBlockWorld,
} from '@库/特效/受压方块.tsx';
import {
  ROUGH_SHAFT_SPEC,
  SHAFT_MATERIALS,
  SHAFT_MATERIAL_STATE,
  buildRoughShaftPlan,
  roughShaftPressedImpact,
  type BenchCrackSpec,
  type BrokenConduitSpec,
  type HeavedPedestalSpec,
  type RimWedgeSpec,
  type RoughShaftPlan,
  type ShaftMaterialKind,
} from '../../../地点/边城/布局/竖井几何.ts';
import { getMechPartGeos } from '../../../地点/边城/机械动力/图集与模型.ts';
import type { MechPartName } from '../../../地点/边城/机械动力/类型.ts';
import { impactTime } from './时间线.ts';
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

const CRACK_URIS = [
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

let crackAtlasTex: THREE.DataTexture | null = null;
const getCrackAtlas = (): THREE.DataTexture => {
  if (crackAtlasTex) return crackAtlasTex;
  const imgs = CRACK_URIS.map((u) => png(u));
  const cw = imgs[0]!.w;
  const ch = imgs[0]!.h;
  const totalW = cw * 10;
  const data = new Uint8Array(totalW * ch * 4);
  for (let s = 0; s < 10; s++) {
    const img = imgs[s]!;
    for (let y = 0; y < ch; y++) {
      data.set(img.px.subarray(y * cw * 4, (y + 1) * cw * 4), (y * totalW + s * cw) * 4);
    }
  }
  const tex = new THREE.DataTexture(data, totalW, ch, THREE.RGBAFormat);
  tex.colorSpace = THREE.NoColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.flipY = false;
  tex.needsUpdate = true;
  crackAtlasTex = tex;
  return tex;
};

// 解析方块状态对应的 6 向贴图号（+x, -x, +y, -y, +z, -z）
const stateTexCache = new Map<string, [number, number, number, number, number, number]>();
export const cubeTexIdsForState = (state: string): [number, number, number, number, number, number] => {
  const hit = stateTexCache.get(state);
  if (hit) return hit;
  // smooth_stone_slab[type=bottom] 在方块表里是非 full 半砖，用 double 版本取完整 6 向贴图（顶平滑石 + 侧台阶双缝）
  const lookup = state.startsWith('minecraft:smooth_stone_slab') ? 'minecraft:smooth_stone_slab[type=double]' : state;
  const voxel = defaultBlockTable.voxelFromState(lookup);
  const byDir = [-1, -1, -1, -1, -1, -1];
  let any = 0;
  let side = -1;
  if (voxel > 0) {
    const faces = defaultBlockTable.faceTable[voxel]!;
    for (let f = 0; f < faces.length; f += faceStride) {
      const dir = faces[f]!;
      const tid = faces[f + 2]!;
      if (any === 0 && tid > 0) any = tid;
      if (dir < 4 && side < 0) side = tid;
      if (dir < 6 && byDir[dir]! < 0) byDir[dir] = tid;
    }
  }
  const fb = side >= 0 ? side : any;
  const out = byDir.map((t, d) =>
    t >= 0 ? t : d >= 4 ? (byDir[d ^ 1]! >= 0 ? byDir[d ^ 1]! : fb) : fb,
  ) as [number, number, number, number, number, number];
  stateTexCache.set(state, out);
  return out;
};

const srgbToLin = (v: number) => Math.pow(clamp01(v), 2.2);
const AO_LEVELS = [1.0, 0.82, 0.66, 0.50].map(srgbToLin);
const FACE_SHADE = [0.6, 0.6, 0.8, 0.8, 1.0, 0.5] as const;

type RoughShaftBundle = {
  plan: RoughShaftPlan;
  impactSec: number;
  pressedPlan: PressedBlockPlan;
  pressedRimSet: Set<string>;
  heavedSet: Set<string>;
};

let bundleCache: RoughShaftBundle | null = null;

/** 共享的粗糙竖井计划与 11364 连块压斜地壳计划（同一实例供静态井壁扣除与动态渲染严格对齐） */
export const getRoughShaftBundle = (): RoughShaftBundle => {
  if (bundleCache) return bundleCache;
  const plan = buildRoughShaftPlan();
  const imp = impactTime();
  const entries = plan.rimGridEntries.map((e) => ({
    at: [e.dx, e.layer === 0 ? 9 : 8, -e.dy] as [number, number, number],
    state: e.state,
  }));
  const grid = blockGridOf(entries);
  const world: PressedBlockWorld = {
    grid,
    origin: [0.5, -0.5, 0.5],
    biome: 'minecraft:plains',
  };
  const impact = roughShaftPressedImpact(imp, [0, 0, ROUGH_SHAFT_SPEC.groundTopZ], 63601, {
    excludeCells: plan.rimExcludedCells.map(([dx, dy]) => [dx, 9, -dy]),
    extraSurfaceCracks: plan.rimExtraCracks.map(({ dx, dy, stage }) => ({ game: [dx, 9, -dy], stage })),
  });
  const pressedPlan = planPressedBlocks(world, [impact]);

  const pressedRimSet = new Set<string>();
  for (const p of pressedPlan.pieces) {
    if (p.isWedge) continue;
    pressedRimSet.add(`${p.game[0]},${-p.game[2]}`);
  }
  const heavedSet = new Set<string>(plan.heavedPedestals.map((h) => `${h.dx},${h.dy}`));

  bundleCache = { plan, impactSec: imp, pressedPlan, pressedRimSet, heavedSet };
  return bundleCache;
};

// ---------- 一、静态粗糙地质分层井壁（1 次 draw call，blockAtlas + MC 4 邻域角 AO） ----------

const buildRoughWallGeometry = (bundle: RoughShaftBundle): THREE.BufferGeometry => {
  const { plan, pressedRimSet, heavedSet } = bundle;
  const hw = plan.halfWidth;
  const span = hw * 2 + 1;
  const minDz = plan.minDz;
  const strideZ = span * span;
  const grid = plan.voxelGrid;

  const matTexTable = SHAFT_MATERIALS.map((m) => cubeTexIdsForState(SHAFT_MATERIAL_STATE[m]));
  const inBounds = (dx: number, dy: number, dz: number) =>
    dx >= -hw && dx <= hw && dy >= -hw && dy <= hw && dz >= minDz && dz <= 0;
  const codeAt = (dx: number, dy: number, dz: number): number => {
    if (dz > 0 || dz < minDz) return 0;
    if (dx < -hw || dx > hw || dy < -hw || dy > hw) return 1; // 柱体外部为实心岩体
    return grid[(dz - minDz) * strideZ + (dy + hw) * span + (dx + hw)]!;
  };
  const isOccluding = (dx: number, dy: number, dz: number): boolean => {
    if (dz > 0 || dz < minDz) return false;
    if (dx < -hw || dx > hw || dy < -hw || dy > hw) return true;
    const c = grid[(dz - minDz) * strideZ + (dy + hw) * span + (dx + hw)]!;
    if (c === 0) return false;
    // 被压斜连块接管的表层格已经掀开，不再遮挡邻格环境光
    if (dz === 0 && (pressedRimSet.has(`${dx},${dy}`) || heavedSet.has(`${dx},${dy}`))) return false;
    return true;
  };

  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const tex: number[] = [];
  const aoAttr: number[] = [];
  const shadeAttr: number[] = [];
  const idx: number[] = [];

  const pushQuad = (
    p0: readonly [number, number, number],
    p1: readonly [number, number, number],
    p2: readonly [number, number, number],
    p3: readonly [number, number, number],
    n: readonly [number, number, number],
    uv0: readonly [number, number],
    uv1: readonly [number, number],
    uv2: readonly [number, number],
    uv3: readonly [number, number],
    tid: number,
    aos: readonly [number, number, number, number],
    shade: number,
  ) => {
    const base = pos.length / 3;
    pos.push(
      p0[0], p0[1], p0[2],
      p1[0], p1[1], p1[2],
      p2[0], p2[1], p2[2],
      p3[0], p3[1], p3[2],
    );
    for (let k = 0; k < 4; k++) {
      nor.push(n[0], n[1], n[2]);
      tex.push(tid);
      shadeAttr.push(shade);
    }
    uv.push(uv0[0], uv0[1], uv1[0], uv1[1], uv2[0], uv2[1], uv3[0], uv3[1]);
    aoAttr.push(aos[0], aos[1], aos[2], aos[3]);
    // 标准 MC 对角线选择，避免平滑 AO 折痕
    if (aos[0] + aos[2] > aos[1] + aos[3]) {
      idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    } else {
      idx.push(base + 1, base + 2, base + 3, base + 1, base + 3, base);
    }
  };

  const cornerAo = (
    dx: number,
    dy: number,
    dz: number,
    nx: number,
    ny: number,
    nz: number,
    u1: readonly [number, number, number],
    u2: readonly [number, number, number],
  ): number => {
    const bx = dx + nx;
    const by = dy + ny;
    const bz = dz + nz;
    const s1 = isOccluding(bx + u1[0], by + u1[1], bz + u1[2]);
    const s2 = isOccluding(bx + u2[0], by + u2[1], bz + u2[2]);
    const c = isOccluding(bx + u1[0] + u2[0], by + u1[1] + u2[1], bz + u1[2] + u2[2]);
    const occ = s1 && s2 ? 3 : (s1 ? 1 : 0) + (s2 ? 1 : 0) + (c ? 1 : 0);
    return AO_LEVELS[occ]!;
  };

  // 6 面定义：法线、切向 U（朝右）、切向 V（朝上，对应屏幕竖向 +Z 或 +Y）
  const FACES: {
    d: number;
    n: readonly [number, number, number];
    u: readonly [number, number, number];
    v: readonly [number, number, number];
  }[] = [
    { d: 0, n: [1, 0, 0], u: [0, 1, 0], v: [0, 0, 1] },
    { d: 1, n: [-1, 0, 0], u: [0, -1, 0], v: [0, 0, 1] },
    { d: 2, n: [0, 1, 0], u: [-1, 0, 0], v: [0, 0, 1] },
    { d: 3, n: [0, -1, 0], u: [1, 0, 0], v: [0, 0, 1] },
    { d: 4, n: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0] },
    { d: 5, n: [0, 0, -1], u: [1, 0, 0], v: [0, -1, 0] },
  ];

  for (const vox of plan.wallVoxels) {
    const { dx, dy, dz, material } = vox;
    const k2 = `${dx},${dy}`;
    const isPressedCol = pressedRimSet.has(k2);
    const isHeavedCol = heavedSet.has(k2);

    // 表层被压斜连块或震起石台接管的格，跳过静态 dz = 0 避免重影
    if (dz === 0 && (isPressedCol || isHeavedCol)) continue;

    const matIdx = SHAFT_MATERIALS.indexOf(material);
    const texIds = matTexTable[matIdx]!;

    const x0 = dx - 0.5;
    const x1 = dx + 0.5;
    const y0 = dy - 0.5;
    const y1 = dy + 0.5;
    // dz = 0 为城面石半砖 [10.0, 10.5]；被压斜格正下方的 dz = -1 截到 [9.0, 9.5] 严接 PressedBlocks 的 cavityFaces 底面 9.5
    const z0 = dz === 0 ? 10.0 : 10.0 + dz;
    const z1 = dz === 0 ? 10.5 : dz === -1 && isPressedCol ? 9.5 : 11.0 + dz;
    const isHalfHeight = z1 - z0 < 0.75;

    for (const face of FACES) {
      const [nx, ny, nz] = face.n;
      const nbrX = dx + nx;
      const nbrY = dy + ny;
      const nbrZ = dz + nz;

      // 井柱最外侧 4 面贴着周围主世界/古城岩体，无需生成外向侧面
      if (face.d < 4 && !inBounds(nbrX, nbrY, nbrZ)) continue;

      const nbrKey2 = `${nbrX},${nbrY}`;
      const nbrIsPressed = pressedRimSet.has(nbrKey2);
      const nbrIsHeaved = heavedSet.has(nbrKey2);

      // 判断该面是否被邻格严密遮挡
      if (face.d === 4) {
        // +z 顶面：被压斜格下方的 dz = -1 顶面（z = 9.5）由 PressedBlocks 的 cavityFaces 独家绘制，跳过防共面
        if (dz === -1 && isPressedCol) continue;
        // 若正上方 dz + 1 有实心格且不是被压斜/震起挪走的格，则顶面被盖住
        if (dz < 0) {
          const aboveCode = codeAt(dx, dy, dz + 1);
          if (aboveCode > 0 && !(dz === -1 && (isPressedCol || isHeavedCol))) continue;
        }
      } else if (face.d === 5) {
        // -z 底面：只有下方为空洞或打穿到最底面（dz === minDz）才画
        if (dz > minDz && codeAt(dx, dy, dz - 1) > 0) continue;
      } else {
        // 4 个水平侧面
        const nbrCode = codeAt(nbrX, nbrY, nbrZ);
        if (dz === 0) {
          // 完好平街面朝向压斜格的 [10.0, 10.5] 侧壁由 cavityFaces [9.5, 10.5] 独家绘制，跳过防共面
          if (nbrIsPressed) continue;
          if (nbrCode > 0 && !nbrIsHeaved) continue;
        } else if (dz === -1) {
          // 压斜格下方截断的 [9.0, 9.5] 侧壁：只有邻格在 dz = -1 为空洞时才画（补严 0.5m 塌口断面）
          if (isPressedCol) {
            if (nbrCode > 0) continue;
          } else {
            // 完好平地格的 dz = -1 [9.0, 10.0] 朝向压斜格时：上半 [9.5, 10.0] 由 cavityFaces 画，下半 [9.0, 9.5] 紧贴压斜格底柱，都无需重画
            if (nbrIsPressed) continue;
            if (nbrCode > 0) continue;
          }
        } else {
          if (nbrCode > 0) continue;
        }
      }

      const tid = texIds[face.d]!;
      const shade = FACE_SHADE[face.d]!;
      const vTop = isHalfHeight && face.d < 4 ? 0.5 : 0.0;
      const vBot = 1.0;

      // 构造 4 角（从面外看逆时针：左下、右下、右上、左上）
      let p0: [number, number, number];
      let p1: [number, number, number];
      let p2: [number, number, number];
      let p3: [number, number, number];
      if (face.d === 0) {
        p0 = [x1, y0, z0]; p1 = [x1, y1, z0]; p2 = [x1, y1, z1]; p3 = [x1, y0, z1];
      } else if (face.d === 1) {
        p0 = [x0, y1, z0]; p1 = [x0, y0, z0]; p2 = [x0, y0, z1]; p3 = [x0, y1, z1];
      } else if (face.d === 2) {
        p0 = [x1, y1, z0]; p1 = [x0, y1, z0]; p2 = [x0, y1, z1]; p3 = [x1, y1, z1];
      } else if (face.d === 3) {
        p0 = [x0, y0, z0]; p1 = [x1, y0, z0]; p2 = [x1, y0, z1]; p3 = [x0, y0, z1];
      } else if (face.d === 4) {
        p0 = [x0, y0, z1]; p1 = [x1, y0, z1]; p2 = [x1, y1, z1]; p3 = [x0, y1, z1];
      } else {
        p0 = [x0, y1, z0]; p1 = [x1, y1, z0]; p2 = [x1, y0, z0]; p3 = [x0, y0, z0];
      }

      const [ux, uy, uz] = face.u;
      const [vx, vy, vz] = face.v;
      const nu: [number, number, number] = [-ux, -uy, -uz];
      const nv: [number, number, number] = [-vx, -vy, -vz];
      // 外圈 dz = 0 完好街面顶面强制无暗角，保证与外部 SlabFloor / BorderTown 严丝合缝零接缝色差
      const aos: [number, number, number, number] =
        dz === 0 && face.d === 4
          ? [1, 1, 1, 1]
          : [
              cornerAo(dx, dy, dz, nx, ny, nz, nu, nv),
              cornerAo(dx, dy, dz, nx, ny, nz, face.u, nv),
              cornerAo(dx, dy, dz, nx, ny, nz, face.u, face.v),
              cornerAo(dx, dy, dz, nx, ny, nz, nu, face.v),
            ];

      pushQuad(
        p0, p1, p2, p3,
        face.n,
        [0, vBot], [1, vBot], [1, vTop], [0, vTop],
        tid,
        aos,
        shade,
      );
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('sUv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('sTex', new THREE.Float32BufferAttribute(tex, 1));
  geo.setAttribute('sAo', new THREE.Float32BufferAttribute(aoAttr, 1));
  geo.setAttribute('sShade', new THREE.Float32BufferAttribute(shadeAttr, 1));
  geo.setIndex(idx);
  geo.computeBoundingSphere();
  return geo;
};

let roughWallMatCache: THREE.MeshStandardMaterial | null = null;
const getRoughWallMaterial = (): THREE.MeshStandardMaterial => {
  if (roughWallMatCache) return roughWallMatCache;
  const atlas = blockAtlas();
  const cell = atlas.cell;
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.95, emissive: '#ffffff' });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uBlockAtlas = { value: atlas.original };
    sh.uniforms.selfLight = selfLight;
    sh.vertexShader =
      'attribute vec2 sUv;\nattribute float sTex;\nattribute float sAo;\nattribute float sShade;\nvarying vec2 vSUv;\nvarying float vSTex;\nvarying float vSAo;\nvarying float vSShade;\n' +
      sh.vertexShader.replace(
        '#include <uv_vertex>',
        '#include <uv_vertex>\n\tvSUv = sUv; vSTex = sTex; vSAo = sAo; vSShade = sShade;',
      );
    sh.fragmentShader =
      `uniform sampler2D uBlockAtlas;\nuniform float selfLight;\nvarying vec2 vSUv;\nvarying float vSTex;\nvarying float vSAo;\nvarying float vSShade;\n${blockAtlasGlsl()}\n` +
      `vec4 shaftSample(float layer, vec2 local) {\n  vec2 tc = local * ${cell}.0;\n  float lod = clamp(log2(max(max(length(dFdx(tc)), length(dFdy(tc))), 1e-6)), 0.0, ${Math.log2(cell)}.0);\n  return textureLod(uBlockAtlas, atlasUv(layer, clamp(local, 0.0, 0.99999)), lod);\n}\n` +
      sh.fragmentShader
        .replace(
          '#include <map_fragment>',
          '{\n\tvec4 tc = shaftSample(vSTex, vSUv);\n\tif (tc.a < 0.5) discard;\n\tdiffuseColor.rgb *= tc.rgb * vSAo;\n}',
        )
        .replace('#include <opaque_fragment>', '\toutgoingLight *= vSShade;\n#include <opaque_fragment>')
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = diffuseColor.rgb * selfLight;');
  };
  mat.customProgramCacheKey = () => 'rough-shaft-walls';
  roughWallMatCache = mat;
  return mat;
};

let cachedWallGeo: THREE.BufferGeometry | null = null;
export const RoughShaftWallsMesh: React.FC = () => {
  const geo = useMemo(() => {
    if (!cachedWallGeo) cachedWallGeo = buildRoughWallGeometry(getRoughShaftBundle());
    return cachedWallGeo;
  }, []);
  const mat = useMemo(() => getRoughWallMaterial(), []);
  return <mesh geometry={geo} material={mat} castShadow receiveShadow />;
};

// ---------- 二、震起石台 + 塌口实心沿半埋碎块（同源 blockAtlas + destroy_stage 裂纹片元着色器） ----------

const buildUnitCubeGeo = (): THREE.BufferGeometry => {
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
    if (cross[0]! * n[0]! + cross[1]! * n[1]! + cross[2]! * n[2]! > 0) {
      idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    } else {
      idx.push(base, base + 2, base + 1, base, base + 3, base + 2);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('pUv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('pFace', new THREE.Float32BufferAttribute(face, 1));
  g.setIndex(idx);
  return g;
};

let extraCubeMatCache: THREE.MeshStandardMaterial | null = null;
const getExtraCubeMaterial = (): THREE.MeshStandardMaterial => {
  if (extraCubeMatCache) return extraCubeMatCache;
  const atlas = blockAtlas();
  const cell = atlas.cell;
  const crackAtlas = getCrackAtlas();
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.95, emissive: '#ffffff' });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uBlockAtlas = { value: atlas.original };
    sh.uniforms.uCrackAtlas = { value: crackAtlas };
    sh.uniforms.selfLight = selfLight;
    sh.vertexShader =
      'attribute vec2 pUv;\nattribute float pFace;\nattribute vec3 iTexA;\nattribute vec3 iTexB;\nattribute vec2 iCrack;\nvarying vec2 vPUv;\nvarying float vPFace;\nvarying float vTexId;\nvarying float vShade;\nvarying vec2 vCrack;\n' +
      sh.vertexShader
        .replace(
          '#include <beginnormal_vertex>',
          [
            '#include <beginnormal_vertex>',
            '\tvec3 pShadeN = normalize(mat3(instanceMatrix) * objectNormal);',
            '\tfloat pShadeSide = mix(0.8, 0.6, abs(pShadeN.x) / max(1e-4, abs(pShadeN.x) + abs(pShadeN.y)));',
            '\tvShade = pShadeN.z >= 0.0 ? mix(pShadeSide, 1.0, pShadeN.z) : mix(pShadeSide, 0.5, -pShadeN.z);',
          ].join('\n'),
        )
        .replace(
          '#include <uv_vertex>',
          [
            '#include <uv_vertex>',
            '\tvTexId = pFace < 0.5 ? iTexA.x : pFace < 1.5 ? iTexA.y : pFace < 2.5 ? iTexA.z : pFace < 3.5 ? iTexB.x : pFace < 4.5 ? iTexB.y : iTexB.z;',
            '\tvPUv = pUv; vPFace = pFace; vCrack = iCrack;',
          ].join('\n'),
        );
    sh.fragmentShader =
      `uniform sampler2D uBlockAtlas;\nuniform sampler2D uCrackAtlas;\nuniform float selfLight;\nvarying vec2 vPUv;\nvarying float vPFace;\nvarying float vTexId;\nvarying float vShade;\nvarying vec2 vCrack;\n${blockAtlasGlsl()}\n` +
      `vec2 shaftRotUv(vec2 uv, float rotQ) { if (rotQ < 0.5) return uv; if (rotQ < 1.5) return vec2(1.0 - uv.y, uv.x); if (rotQ < 2.5) return vec2(1.0 - uv.x, 1.0 - uv.y); return vec2(uv.y, 1.0 - uv.x); }\n` +
      sh.fragmentShader
        .replace('#include <opaque_fragment>', '\toutgoingLight *= vShade;\n#include <opaque_fragment>')
        .replace(
          '#include <map_fragment>',
          [
            '{',
            `\tvec2 tc = vPUv * ${cell}.0;`,
            `\tfloat lod = clamp(log2(max(max(length(dFdx(tc)), length(dFdy(tc))), 1e-6)), 0.0, ${Math.log2(cell)}.0);`,
            '\tvec4 texel = textureLod(uBlockAtlas, atlasUv(vTexId, clamp(vPUv, 0.0, 0.99999)), lod);',
            '\tif (texel.a < 0.5) discard;',
            '\tvec3 c = texel.rgb;',
            '\tif (vCrack.x >= 0.0 && vPFace < 4.5) {',
            '\t\tfloat st = vPFace > 3.5 ? vCrack.x : max(0.0, vCrack.x - 1.0);',
            '\t\tvec2 ruv = shaftRotUv(clamp(vPUv, 0.0, 0.9999), vCrack.y);',
            '\t\tvec4 ck = texture2D(uCrackAtlas, vec2((clamp(floor(st + 0.5), 0.0, 9.0) + ruv.x) / 10.0, ruv.y));',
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
  mat.customProgramCacheKey = () => 'rough-shaft-extra-blocks';
  extraCubeMatCache = mat;
  return mat;
};

const RoughShaftExtrasMesh: React.FC<{
  pedestals: readonly HeavedPedestalSpec[];
  wedges: readonly RimWedgeSpec[];
  impactSec: number;
  sec: number;
}> = ({ pedestals, wedges, impactSec, sec }) => {
  const total = pedestals.length + wedges.length;
  const built = useMemo(() => {
    if (total === 0) return null;
    const g = buildUnitCubeGeo();
    const texA = new Float32Array(total * 3);
    const texB = new Float32Array(total * 3);
    const crack = new Float32Array(total * 2);
    let idx = 0;
    for (const p of pedestals) {
      const t = cubeTexIdsForState(p.state);
      texA.set([t[0], t[1], t[2]], idx * 3);
      texB.set([t[3], t[4], t[5]], idx * 3);
      crack[idx * 2] = -1;
      crack[idx * 2 + 1] = p.crackRot;
      idx++;
    }
    for (const w of wedges) {
      const t = cubeTexIdsForState(w.state);
      texA.set([t[0], t[1], t[2]], idx * 3);
      texB.set([t[3], t[4], t[5]], idx * 3);
      crack[idx * 2] = -1;
      crack[idx * 2 + 1] = w.crackRot;
      idx++;
    }
    g.setAttribute('iTexA', new THREE.InstancedBufferAttribute(texA, 3));
    g.setAttribute('iTexB', new THREE.InstancedBufferAttribute(texB, 3));
    const crackAttr = new THREE.InstancedBufferAttribute(crack, 2);
    crackAttr.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iCrack', crackAttr);
    const mesh = new THREE.InstancedMesh(g, getExtraCubeMaterial(), total);
    mesh.frustumCulled = false;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    return { mesh, geo: g, crackAttr };
  }, [pedestals, wedges, total]);

  useEffect(() => () => built?.geo.dispose(), [built]);

  if (!built) return null;
  const dummy = new THREE.Object3D();
  const ckArr = built.crackAttr.array as Float32Array;
  const popSec = 0.16;

  let i = 0;
  for (const p of pedestals) {
    const dt = sec - (impactSec + p.delaySec);
    const r = Math.hypot(p.dx, p.dy) || 1;
    const ux = p.dx / r;
    const uy = p.dy / r;
    const axis = new THREE.Vector3(uy, -ux, 0).normalize();
    if (dt <= 0) {
      // 冲击波未达前平齐街面 [9.5, 10.5]
      dummy.position.set(p.dx, p.dy, ROUGH_SHAFT_SPEC.groundTopZ - 0.5);
      dummy.quaternion.identity();
      dummy.scale.set(1, 1, 1);
      ckArr[i * 2] = -1;
    } else {
      const k = clamp01(dt / popSec);
      const liftK = k < 0.55 ? easeOutCubic(k / 0.55) : 1;
      const overshoot = k < 0.55 ? Math.sin((k / 0.55) * Math.PI * 0.5) * 0.08 : (1 - smoothstep01((k - 0.55) / 0.45)) * 0.08;
      // 最终顶面中心精确落在 p.topZ (= 11.0)，承托 +0.5 卫兵与起跳点
      const zCenter = lerp(ROUGH_SHAFT_SPEC.groundTopZ - 0.5, p.topZ - 0.5, liftK) + overshoot;
      dummy.position.set(p.dx, p.dy, zCenter);
      dummy.quaternion.setFromAxisAngle(axis, rad(p.tiltDeg) * liftK);
      dummy.scale.set(1, 1, 1);
      ckArr[i * 2] = clamp(Math.round(lerp(Math.max(0, p.crackStage - 4), p.crackStage, clamp01(dt / 0.09))), 0, 9);
    }
    dummy.updateMatrix();
    built.mesh.setMatrixAt(i, dummy.matrix);
    i++;
  }

  for (const w of wedges) {
    const dt = sec - (impactSec + w.delaySec);
    if (dt <= 0) {
      dummy.position.set(0, 0, -9999);
      dummy.scale.set(0, 0, 0);
      ckArr[i * 2] = -1;
    } else {
      const k = easeOutCubic(clamp01(dt / 0.14));
      const pop = Math.sin(clamp01(dt / 0.18) * Math.PI) * 0.12;
      dummy.position.set(w.pos[0], w.pos[1], w.pos[2] - (1 - k) * 0.25 + pop);
      dummy.quaternion.set(w.quat[0], w.quat[1], w.quat[2], w.quat[3]).normalize();
      dummy.scale.set(w.size[0] * k, w.size[1] * k, w.size[2] * k);
      ckArr[i * 2] = w.crackStage;
    }
    dummy.updateMatrix();
    built.mesh.setMatrixAt(i, dummy.matrix);
    i++;
  }

  built.mesh.instanceMatrix.needsUpdate = true;
  built.crackAttr.needsUpdate = true;
  return <primitive object={built.mesh} />;
};

// ---------- 三、塌口内部剥落台阶顶面（z = 10.0 / 9.0）的原版 destroy_stage 表面裂纹 ----------

const BENCH_CRACK_VERT = /* glsl */ `
#include <common>
#include <fog_pars_vertex>
#include <logdepthbuf_pars_vertex>
uniform float uSec;
attribute vec2 aUv;
attribute vec4 aMeta; // startSec, growSec, stage, rotQ
varying vec2 vUv;
varying vec4 vMeta;
void main() {
  vUv = aUv;
  vMeta = aMeta;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  if (uSec < aMeta.x) gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
  else gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
  #include <fog_vertex>
}`;

const BENCH_CRACK_FRAG = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
uniform float uSec;
uniform sampler2D uCrackAtlas;
varying vec2 vUv;
varying vec4 vMeta;
vec2 bRotUv(vec2 uv, float rotQ) {
  if (rotQ < 0.5) return uv;
  if (rotQ < 1.5) return vec2(1.0 - uv.y, uv.x);
  if (rotQ < 2.5) return vec2(1.0 - uv.x, 1.0 - uv.y);
  return vec2(uv.y, 1.0 - uv.x);
}
void main() {
  #include <logdepthbuf_fragment>
  float age = uSec - vMeta.x;
  if (age < 0.0) discard;
  float k = clamp(age / max(0.01, vMeta.y), 0.0, 1.0);
  float st = mix(max(0.0, vMeta.z - 3.0), vMeta.z, k);
  vec2 ruv = bRotUv(clamp(vUv, 0.0, 0.9999), vMeta.w);
  vec4 ck = texture2D(uCrackAtlas, vec2((clamp(floor(st + 0.5), 0.0, 9.0) + ruv.x) / 10.0, ruv.y));
  if (ck.a < 0.1) discard;
  if (ck.r < 0.4) gl_FragColor = vec4(0.004, 0.005, 0.007, 0.86);
  else gl_FragColor = vec4(0.32, 0.35, 0.38, 0.28);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

const BenchCracksMesh: React.FC<{ cracks: readonly BenchCrackSpec[]; impactSec: number; sec: number }> = ({
  cracks,
  impactSec,
  sec,
}) => {
  const built = useMemo(() => {
    if (cracks.length === 0) return null;
    const pos: number[] = [];
    const uv: number[] = [];
    const meta: number[] = [];
    const idx: number[] = [];
    for (const c of cracks) {
      const base = pos.length / 3;
      const cz = c.topZ + 0.008;
      pos.push(
        c.dx - 0.5, c.dy - 0.5, cz,
        c.dx + 0.5, c.dy - 0.5, cz,
        c.dx + 0.5, c.dy + 0.5, cz,
        c.dx - 0.5, c.dy + 0.5, cz,
      );
      uv.push(0, 1, 1, 1, 1, 0, 0, 0);
      for (let k = 0; k < 4; k++) meta.push(impactSec + c.delaySec, 0.06, c.stage, c.rot);
      idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aUv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('aMeta', new THREE.Float32BufferAttribute(meta, 4));
    g.setIndex(idx);
    g.computeBoundingSphere();
    const m = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([
        THREE.UniformsLib.fog,
        { uSec: { value: 0 }, uCrackAtlas: { value: getCrackAtlas() } },
      ]),
      vertexShader: BENCH_CRACK_VERT,
      fragmentShader: BENCH_CRACK_FRAG,
      fog: true,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    return { geo: g, mat: m };
  }, [cracks, impactSec]);

  useEffect(
    () => () => {
      built?.geo.dispose();
      built?.mat.dispose();
    },
    [built],
  );

  if (!built || sec < impactSec - 1e-6) return null;
  (built.mat.uniforms.uSec as { value: number }).value = sec;
  return <mesh geometry={built.geo} material={built.mat} renderOrder={3} />;
};

// ---------- 四、地下断面断裂铜管与扭曲工业金属桁架（按砸穿深度显现，绝不上街面） ----------

const BrokenConduitsBatch: React.FC<{
  part: MechPartName;
  items: readonly { spec: BrokenConduitSpec; revealSec: number }[];
  sec: number;
}> = ({ part, items, sec }) => {
  const meshes = useMemo(
    () =>
      getMechPartGeos(part).map(({ geo, mat }) => {
        const mesh = new THREE.InstancedMesh(geo, mat, items.length);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.frustumCulled = false;
        return mesh;
      }),
    [part, items],
  );

  const dummy = new THREE.Object3D();
  for (const mesh of meshes) {
    let count = 0;
    for (const { spec, revealSec } of items) {
      if (sec < revealSec) continue;
      // 格 (dx, dy, dz) 的格心在 (dx, dy, 10.5 + dz)
      dummy.position.set(spec.dx, spec.dy, 10.5 + spec.dz);
      dummy.rotation.set(spec.rx ?? 0, spec.ry ?? 0, spec.rz ?? 0, 'ZYX');
      dummy.scale.setScalar(spec.scale ?? 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(count++, dummy.matrix);
    }
    mesh.count = count;
    mesh.instanceMatrix.needsUpdate = true;
  }

  return (
    <group>
      {meshes.map((m, i) => (
        <primitive key={i} object={m} />
      ))}
    </group>
  );
};

const BrokenConduitsLayer: React.FC<{
  conduits: readonly BrokenConduitSpec[];
  sec: number;
  breakSecAt: (topZ: number) => number;
}> = ({ conduits, sec, breakSecAt }) => {
  const byPart = useMemo(() => {
    const map = new Map<MechPartName, { spec: BrokenConduitSpec; revealSec: number }[]>();
    for (const spec of conduits) {
      let list = map.get(spec.part);
      if (!list) map.set(spec.part, (list = []));
      list.push({ spec, revealSec: breakSecAt(spec.revealTopZ) });
    }
    return [...map.entries()];
  }, [conduits, breakSecAt]);

  if (byPart.length === 0) return null;
  return (
    <group>
      {byPart.map(([part, items]) => (
        <BrokenConduitsBatch key={part} part={part} items={items} sec={sec} />
      ))}
    </group>
  );
};

// ---------- 五、统一动态挂载入口（自动驱动 6-举锤砸穿 / 6-二人登场 / 6-追进竖井 / 7-回城报告） ----------

export const RoughShaftDynamic: React.FC<{
  w: number;
  breakSecAt: (topZ: number) => number;
}> = ({ w, breakSecAt }) => {
  const bundle = useMemo(() => getRoughShaftBundle(), []);
  return (
    <group>
      <PressedBlocks plan={bundle.pressedPlan} sec={w} faceShade />
      <RoughShaftExtrasMesh
        pedestals={bundle.plan.heavedPedestals}
        wedges={bundle.plan.rimWedges}
        impactSec={bundle.impactSec}
        sec={w}
      />
      <BenchCracksMesh cracks={bundle.plan.benchCracks} impactSec={bundle.impactSec} sec={w} />
      <BrokenConduitsLayer conduits={bundle.plan.brokenConduits} sec={w} breakSecAt={breakSecAt} />
    </group>
  );
};

// ---------- 六、供 ShaftFill 使用的单次 draw call blockAtlas 填块网格（GPU 按 uPhysSec 逐格剔除，零错位、零逐帧上传） ----------

const createRoughFillMaterial = (uPhysSec: { value: number }): THREE.MeshStandardMaterial => {
  const atlas = blockAtlas();
  const cell = atlas.cell;
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.95, emissive: '#ffffff' });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uBlockAtlas = { value: atlas.original };
    sh.uniforms.uPhysSec = uPhysSec;
    sh.uniforms.selfLight = selfLight;
    sh.vertexShader =
      'attribute vec2 pUv;\nattribute float pFace;\nattribute vec3 iTexA;\nattribute vec3 iTexB;\nattribute float iBreakSec;\nuniform float uPhysSec;\nvarying vec2 vPUv;\nvarying float vTexId;\nvarying float vShade;\n' +
      sh.vertexShader
        .replace(
          '#include <beginnormal_vertex>',
          [
            '#include <beginnormal_vertex>',
            '\tfloat fSide = mix(0.8, 0.6, abs(objectNormal.x) / max(1e-4, abs(objectNormal.x) + abs(objectNormal.y)));',
            '\tvShade = objectNormal.z >= 0.0 ? mix(fSide, 1.0, objectNormal.z) : mix(fSide, 0.5, -objectNormal.z);',
          ].join('\n'),
        )
        .replace(
          '#include <uv_vertex>',
          [
            '#include <uv_vertex>',
            '\tvTexId = pFace < 0.5 ? iTexA.x : pFace < 1.5 ? iTexA.y : pFace < 2.5 ? iTexA.z : pFace < 3.5 ? iTexB.x : pFace < 4.5 ? iTexB.y : iTexB.z;',
            '\tvPUv = pUv;',
          ].join('\n'),
        )
        .replace(
          '#include <project_vertex>',
          '#include <project_vertex>\n\tif (iBreakSec <= uPhysSec + 1e-9) gl_Position = vec4(0.0, 0.0, 2.0, 1.0);',
        );
    sh.fragmentShader =
      `uniform sampler2D uBlockAtlas;\nuniform float selfLight;\nvarying vec2 vPUv;\nvarying float vTexId;\nvarying float vShade;\n${blockAtlasGlsl()}\n` +
      sh.fragmentShader
        .replace('#include <opaque_fragment>', '\toutgoingLight *= vShade;\n#include <opaque_fragment>')
        .replace(
          '#include <map_fragment>',
          [
            '{',
            `\tvec2 tc = vPUv * ${cell}.0;`,
            `\tfloat lod = clamp(log2(max(max(length(dFdx(tc)), length(dFdy(tc))), 1e-6)), 0.0, ${Math.log2(cell)}.0);`,
            '\tvec4 texel = textureLod(uBlockAtlas, atlasUv(vTexId, clamp(vPUv, 0.0, 0.99999)), lod);',
            '\tif (texel.a < 0.5) discard;',
            '\tdiffuseColor.rgb *= texel.rgb;',
            '}',
          ].join('\n'),
        )
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = diffuseColor.rgb * selfLight;');
  };
  mat.customProgramCacheKey = () => 'rough-shaft-fill-cells';
  return mat;
};

export type RoughFillRenderItem = {
  dx: number;
  dy: number;
  bottomZ: number;
  topZ: number;
  material: ShaftMaterialKind;
  breakSec: number;
};

export const RoughShaftFillMesh: React.FC<{ items: readonly RoughFillRenderItem[]; w: number }> = ({ items, w }) => {
  const built = useMemo(() => {
    const count = items.length;
    if (count === 0) return null;
    const g = buildUnitCubeGeo();
    const texA = new Float32Array(count * 3);
    const texB = new Float32Array(count * 3);
    const breakSecs = new Float32Array(count);
    let maxBreakSec = -Infinity;
    const uPhysSec = { value: 0 };
    const mat = createRoughFillMaterial(uPhysSec);
    const mesh = new THREE.InstancedMesh(g, mat, count);
    const dummy = new THREE.Object3D();
    items.forEach((cell, i) => {
      const t = cubeTexIdsForState(SHAFT_MATERIAL_STATE[cell.material]);
      texA.set([t[0], t[1], t[2]], i * 3);
      texB.set([t[3], t[4], t[5]], i * 3);
      breakSecs[i] = cell.breakSec;
      if (Number.isFinite(cell.breakSec) && cell.breakSec > maxBreakSec) maxBreakSec = cell.breakSec;
      const h = cell.topZ - cell.bottomZ;
      dummy.position.set(cell.dx, cell.dy, (cell.bottomZ + cell.topZ) / 2);
      dummy.scale.set(1, 1, h);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    g.setAttribute('iTexA', new THREE.InstancedBufferAttribute(texA, 3));
    g.setAttribute('iTexB', new THREE.InstancedBufferAttribute(texB, 3));
    g.setAttribute('iBreakSec', new THREE.InstancedBufferAttribute(breakSecs, 1));
    mesh.instanceMatrix.needsUpdate = true;
    mesh.frustumCulled = false;
    mesh.receiveShadow = true;
    return { mesh, geo: g, mat, uPhysSec, maxBreakSec };
  }, [items]);

  useEffect(
    () => () => {
      built?.geo.dispose();
      built?.mat.dispose();
    },
    [built],
  );

  // 所有填块均已碎完（6-二人登场 / 6-追进竖井 / 7-回城报告）时跳过绘制
  if (!built || w > built.maxBreakSec + 1e-6) return null;
  built.uPhysSec.value = w;
  return <primitive object={built.mesh} />;
};
