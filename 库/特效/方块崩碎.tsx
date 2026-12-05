// 方块崩碎的画（计划、坐标、时间见 方块崩碎计划.ts 文件头）：`<BlockBreaks plan sec />` 放进场景坐标（Z 朝上）的组里，和方块网格同一套坐标。
// 画六样，都合批：
// - 洞壁和还没碎到的格：计划算好的面（`plan.faces`）一个网格，每面带 [from, until) 时间窗，顶点着色器按 sec 把窗外的面收掉，每帧只改一个 uniform；
// - 整块碎块和小碎渣：一个 InstancedMesh，单位方盒每面按实例取贴图号（真实方块表），每帧只写实例矩阵（缩没了的写 0 缩放）；
// - 破坏粒子：方块破坏粒子.tsx 的 `BreakParticleQuads`（受场景光，颜色见计划里的 particleShade）；
// - 烟尘：烟尘团.tsx 的 `DustPuffs`（计划里的 dust：碎格冒的尘、碎块落地再碎扬的尘，受灯）；原版 explosion、poof（smoke，默认不出）照旧用 `VanillaParticles`；
// - 拖亮线的碎渣（计划里的 trails）：光片.tsx 的亮线 + 泛光光片.tsx 的柔光（画布挂着 NightfallBloom 才有柔光）。
// 材质照方块网格.tsx 的实心层：MeshStandardMaterial（粗糙 0.95）、贴图 × 顶点色，自发光 = 同一个颜色 × selfLight（光照配比.ts 那个 uniform，跟着画布的灯走），
// 不烤面朝向的明暗（导出网格也不烤，见 方块网格补面.ts 量的顶点色），洞壁的面带原版平滑光照的环境光遮蔽（计划里算）；画布给了 DebrisFaceShade 时碎块另乘原版面明暗。
// 贴图是真实方块图集（真实方块图集.ts，原版贴图、自己生成的多级纹理），贴图级别照 体素/材质.ts 按每像素盖几个贴图像素在着色器里算、封顶到 1×1 那级。
import React, { useContext, useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { selfLight } from '../../engine/light/光照配比.ts';
import { blockAtlas, blockAtlasGlsl } from '../../engine/voxel/真实方块图集.ts';
import { BreakParticleQuads } from './方块破坏粒子.tsx';
import { VanillaParticles } from './原版粒子.tsx';
import { DustPuffs } from './烟尘团.tsx';
import { GlowQuads } from './光片.tsx';
import { BloomGlowQuads } from './泛光光片.tsx';
import { breakParticlesAt, breakTrailGlows, debrisPoseAt, type BreakPlan } from './方块崩碎计划.ts';
import { ParticleNearFade } from './粒子面片.tsx';
import type { Particle } from './粒子物理.ts';

export {
  cellBrokenAt,
  hideBoxesAt,
  MOUNTAIN_BREAK_PRESETS,
  mountainPresetCommon,
  mountainSonicTrench,
  mountainSphereBreak,
  mountainWallBreach,
  planBreaks,
  type BreakEvent,
  type BreakPlan,
  type BreakScaleMode,
  type BreakTrailOptions,
  type BreakWorld,
  type MountainBreakPreset,
  type RimTiltCell,
  type RimTiltOptions,
} from './方块崩碎计划.ts';

// 贴图取样（两种材质共用）：贴图号 → 图集里那一格，级别按格内坐标的导数算，镂空处丢像素
const sampleGlsl = (cell: number) => `
${blockAtlasGlsl()}
vec4 breakSample(sampler2D atlasTex, float layer, vec2 local, float lod) {
  return textureLod(atlasTex, atlasUv(layer, clamp(local, 0.0, 0.99999)), lod);
}
float breakLod(vec2 local) {
  vec2 tc = local * ${cell}.0;
  return clamp(log2(max(max(length(dFdx(tc)), length(dFdy(tc))), 1e-6)), 0.0, ${Math.log2(cell)}.0);
}`;

type Uniforms = { uSec: { value: number }; breakAtlas: { value: THREE.Texture }; uNear: { value: THREE.Vector2 }; uFaceShade: { value: number }; uCap: { value: number } };
/** 碎块乘原版面明暗（顶 1、南北 0.8、东西 0.6、底 0.5，按碎块这一刻在场景里的朝向插着算）：自发光的羊毛白碎块不乘就是一片片平白方片，
 *  整块羊毛乘了、碎块没乘也对不上（复看丙 12-03）。画布里给 true 才乘，不给和原来一样 */
export const DebrisFaceShade = React.createContext(false);
/** 碎块在画面上（对角线）超过画高的这么多就绕自己中心缩没（到 1.5 倍缩完）；0 = 不管，和原来一样。镜头跟着人穿过一团刚飞起来的整块碎块时，
 *  离镜头两三米的整块放大成半屏一块、一帧一换（6-风矢借道「冲」头，第三版三看甲 中 2）；按离镜头多远淡（ParticleNearFade）管不住：3 米外的整块也占半屏 */
export const DebrisScreenCap = React.createContext(0);

// 洞壁、还没碎到的格：顶点带贴图号、叠加层、染色、环境光遮蔽、时间窗
const staticMaterial = (u: Uniforms) => {
  const cell = blockAtlas().cell;
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.95, emissive: '#ffffff' });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uSec = u.uSec;
    sh.uniforms.breakAtlas = u.breakAtlas;
    sh.uniforms.selfLight = selfLight;
    sh.vertexShader =
      'attribute vec2 bUv;\nattribute vec3 bTex;\nattribute vec3 bTint;\nattribute float bAo;\nattribute vec2 bWin;\nuniform float uSec;\nvarying vec2 vBUv;\nvarying vec3 vBTex;\nvarying vec3 vBTint;\nvarying float vBAo;\n' +
      sh.vertexShader
        .replace('#include <uv_vertex>', '#include <uv_vertex>\n\tvBUv = bUv; vBTex = bTex; vBTint = bTint; vBAo = bAo;')
        // 时间窗外的面：四个角挪到同一个裁剪空间外的点，整面不画
        .replace('#include <project_vertex>', '#include <project_vertex>\n\tif (uSec < bWin.x || uSec >= bWin.y) gl_Position = vec4(0.0, 0.0, 2.0, 1.0);');
    sh.fragmentShader =
      'uniform sampler2D breakAtlas;\nuniform float selfLight;\nvarying vec2 vBUv;\nvarying vec3 vBTex;\nvarying vec3 vBTint;\nvarying float vBAo;\n' +
      sampleGlsl(cell) +
      '\n' +
      sh.fragmentShader
        .replace(
          '#include <map_fragment>',
          [
            '{',
            '\tif (breakSample(breakAtlas, vBTex.x, vBUv, 0.0).a < 0.5) discard;',
            '\tfloat lod = breakLod(vBUv);',
            '\tvec3 c = breakSample(breakAtlas, vBTex.x, vBUv, lod).rgb;',
            '\tif (vBTex.z > 0.5) c *= vBTint;',
            '\tif (vBTex.y > -0.5) {',
            '\t\tfloat ok = step(0.5, breakSample(breakAtlas, vBTex.y, vBUv, 0.0).a);',
            '\t\tc = mix(c, breakSample(breakAtlas, vBTex.y, vBUv, lod).rgb * vBTint, ok);',
            '\t}',
            '\tdiffuseColor.rgb *= c * vBAo;',
            '}',
          ].join('\n'),
        )
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = diffuseColor.rgb * selfLight;');
  };
  mat.customProgramCacheKey = () => 'block-breaks-static';
  return mat;
};

// 碎块：单位方盒，每面一个面号（0～5 = 场景 +x −x +y −y +z −z），贴图号、染色、碎渣取的那一小块按实例给
const debrisMaterial = (u: Uniforms) => {
  const cell = blockAtlas().cell;
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.95, emissive: '#ffffff' });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.breakAtlas = u.breakAtlas;
    sh.uniforms.selfLight = selfLight;
    sh.uniforms.uNear = u.uNear;
    sh.uniforms.uFaceShade = u.uFaceShade;
    sh.uniforms.uCap = u.uCap;
    sh.vertexShader =
      'attribute vec2 bUv;\nattribute float bFace;\nattribute vec3 iTexA;\nattribute vec3 iTexB;\nattribute vec3 iTint;\nattribute float iMask;\nattribute vec3 iUvRect;\nuniform vec2 uNear;\nuniform float uFaceShade;\nuniform float uCap;\nvarying vec2 vBUv;\nvarying float vTexId;\nvarying vec3 vTintC;\nvarying float vTinted;\nvarying float vShade;\n' +
      sh.vertexShader
        // 面明暗按场景坐标（Z 朝上，碎块网格就在场景组里，实例矩阵到场景）里的朝向：竖着的面南北 0.8、东西 0.6，朝上往 1、朝下往 0.5 插
        .replace(
          '#include <beginnormal_vertex>',
          [
            '#include <beginnormal_vertex>',
            '\tvec3 shadeN = normalize(mat3(instanceMatrix) * objectNormal);',
            '\tfloat shadeSide = mix(0.8, 0.6, abs(shadeN.x) / max(1e-4, abs(shadeN.x) + abs(shadeN.y)));',
            '\tvShade = mix(1.0, shadeN.z >= 0.0 ? mix(shadeSide, 1.0, shadeN.z) : mix(shadeSide, 0.5, -shadeN.z), uFaceShade);',
          ].join('\n'),
        )
        // 画布给了 ParticleNearFade：离镜头近的碎块绕自己中心缩没（同粒子：中心离镜头的距离减半对角线，起～止之间渐显）。一块碎块飞到镜头跟前会放大成一两帧的整块平涂色（复看丙 12-03）
        // 给了 DebrisScreenCap：半对角线投到画面上（× 投影矩阵的 [1][1]、÷ 深度 = 对角线占画高几成）超过 uCap 也缩，到 1.5 倍缩完
        .replace(
          '#include <begin_vertex>',
          [
            '#include <begin_vertex>',
            '\tif (uNear.y > 0.0 || uCap > 0.0) {',
            '\t\tvec4 nearC = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);',
            '\t\tfloat nearR = 0.866 * max(length(instanceMatrix[0].xyz), max(length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz)));',
            '\t\tif (uNear.y > 0.0) transformed *= smoothstep(uNear.x, uNear.y, length(nearC.xyz) - nearR);',
            '\t\tif (uCap > 0.0) transformed *= 1.0 - smoothstep(uCap, 1.5 * uCap, nearR * projectionMatrix[1][1] / max(-nearC.z, 1e-3));',
            '\t}',
          ].join('\n'),
        )
        .replace(
          '#include <uv_vertex>',
          [
            '#include <uv_vertex>',
            '\tvTexId = bFace < 0.5 ? iTexA.x : bFace < 1.5 ? iTexA.y : bFace < 2.5 ? iTexA.z : bFace < 3.5 ? iTexB.x : bFace < 4.5 ? iTexB.y : iTexB.z;',
            '\tvBUv = iUvRect.xy + bUv * iUvRect.z;',
            '\tvTinted = mod(floor(iMask / exp2(floor(bFace + 0.5))), 2.0);',
            '\tvTintC = iTint;',
          ].join('\n'),
        );
    sh.fragmentShader =
      'uniform sampler2D breakAtlas;\nuniform float selfLight;\nvarying vec2 vBUv;\nvarying float vTexId;\nvarying vec3 vTintC;\nvarying float vTinted;\nvarying float vShade;\n' +
      sampleGlsl(cell) +
      '\n' +
      sh.fragmentShader
        .replace('#include <opaque_fragment>', '\toutgoingLight *= vShade;\n#include <opaque_fragment>')
        .replace(
          '#include <map_fragment>',
          [
            '{',
            '\tif (breakSample(breakAtlas, vTexId, vBUv, 0.0).a < 0.5) discard;',
            '\tvec3 c = breakSample(breakAtlas, vTexId, vBUv, breakLod(vBUv)).rgb;',
            '\tif (vTinted > 0.5) c *= vTintC;',
            '\tdiffuseColor.rgb *= c;',
            '}',
          ].join('\n'),
        )
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = diffuseColor.rgb * selfLight;');
  };
  mat.customProgramCacheKey = () => 'block-breaks-debris';
  return mat;
};

// 单位方盒：每面四个角从外面看逆时针（three 的正面）；贴图 u 朝右、v 朝下（侧面上朝 +z，顶面上朝北），同 MC 方块贴图
const cubeGeometry = () => {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], face: number[] = [], idx: number[] = [];
  const dirs: [number[], number[], number[]][] = [
    // 法线、u（贴图右）、v（贴图下）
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
      pos.push(...[0, 1, 2].map((k) => n[k]! * 0.5 + u[k]! * su * 0.5 + v[k]! * sv * 0.5));
      nor.push(...n);
      uv.push((su + 1) / 2, (sv + 1) / 2);
      face.push(d);
    }
    // u × v 和法线同向时 0-1-2 是逆时针，反向就倒过来
    const cross = [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!];
    const ccw = cross[0]! * n[0]! + cross[1]! * n[1]! + cross[2]! * n[2]! > 0;
    if (ccw) idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    else idx.push(base, base + 2, base + 1, base, base + 3, base + 2);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('bUv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('bFace', new THREE.Float32BufferAttribute(face, 1));
  g.setIndex(idx);
  return g;
};

const lin = (v: number) => Math.pow(v, 2.2);

type Built = { uniforms: Uniforms; walls: THREE.Mesh | null; debris: THREE.InstancedMesh | null; active: Uint8Array; dispose: () => void };
const build = (plan: BreakPlan): Built => {
  const atlas = blockAtlas();
  const uniforms: Uniforms = { uSec: { value: 0 }, breakAtlas: { value: atlas.original }, uNear: { value: new THREE.Vector2(0, 0) }, uFaceShade: { value: 0 }, uCap: { value: 0 } };
  const disposables: { dispose: () => void }[] = [];
  let walls: THREE.Mesh | null = null;
  const f = plan.faces;
  if (f.faceCount) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(f.pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(f.nor, 3));
    g.setAttribute('bUv', new THREE.BufferAttribute(f.uv, 2));
    g.setAttribute('bTex', new THREE.BufferAttribute(f.tex, 3));
    g.setAttribute('bTint', new THREE.BufferAttribute(f.tint, 3));
    g.setAttribute('bAo', new THREE.BufferAttribute(f.ao, 1));
    g.setAttribute('bWin', new THREE.BufferAttribute(f.win, 2));
    g.setIndex(new THREE.BufferAttribute(f.index, 1));
    g.computeBoundingSphere();
    const m = staticMaterial(uniforms);
    walls = new THREE.Mesh(g, m);
    disposables.push(g, m);
  }
  let debris: THREE.InstancedMesh | null = null;
  const n = plan.debris.length;
  const active = new Uint8Array(n);
  if (n) {
    const g = cubeGeometry();
    const texA = new Float32Array(n * 3), texB = new Float32Array(n * 3), tint = new Float32Array(n * 3), mask = new Float32Array(n), rect = new Float32Array(n * 3);
    plan.debris.forEach((d, i) => {
      texA.set([d.tex[0]!, d.tex[1]!, d.tex[2]!], i * 3);
      texB.set([d.tex[3]!, d.tex[4]!, d.tex[5]!], i * 3);
      tint.set(d.tint.map(lin), i * 3);
      mask[i] = d.tintMask;
      rect.set(d.uvRect, i * 3);
    });
    g.setAttribute('iTexA', new THREE.InstancedBufferAttribute(texA, 3));
    g.setAttribute('iTexB', new THREE.InstancedBufferAttribute(texB, 3));
    g.setAttribute('iTint', new THREE.InstancedBufferAttribute(tint, 3));
    g.setAttribute('iMask', new THREE.InstancedBufferAttribute(mask, 1));
    g.setAttribute('iUvRect', new THREE.InstancedBufferAttribute(rect, 3));
    const m = debrisMaterial(uniforms);
    debris = new THREE.InstancedMesh(g, m, n);
    debris.frustumCulled = false; // 实例散在各处，单位方盒的包围球不对
    debris.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    (debris.instanceMatrix.array as Float32Array).fill(0);
    disposables.push(g, m);
  }
  return { uniforms, walls, debris, active, dispose: () => disposables.forEach((d) => d.dispose()) };
};

// 实例矩阵（列主序）：平移 × 旋转（四元数）× 缩放（大小 × 缩没的比例）
const writePose = (out: Float32Array, at: number, p: number[], q: number[], sx: number, sy: number, sz: number) => {
  const [x, y, z, w] = q as [number, number, number, number];
  const x2 = x + x, y2 = y + y, z2 = z + z;
  const xx = x * x2, xy = x * y2, xz = x * z2, yy = y * y2, yz = y * z2, zz = z * z2, wx = w * x2, wy = w * y2, wz = w * z2;
  out[at] = (1 - (yy + zz)) * sx;
  out[at + 1] = (xy + wz) * sx;
  out[at + 2] = (xz - wy) * sx;
  out[at + 3] = 0;
  out[at + 4] = (xy - wz) * sy;
  out[at + 5] = (1 - (xx + zz)) * sy;
  out[at + 6] = (yz + wx) * sy;
  out[at + 7] = 0;
  out[at + 8] = (xz + wy) * sz;
  out[at + 9] = (yz - wx) * sz;
  out[at + 10] = (1 - (xx + yy)) * sz;
  out[at + 11] = 0;
  out[at + 12] = p[0]!;
  out[at + 13] = p[1]!;
  out[at + 14] = p[2]!;
  out[at + 15] = 1;
};

// 破坏粒子交给 BreakParticleQuads 的形状；用类造（不用对象字面量）：页面的 V8 开着 DCHECK，字面量的字段先整数后小数会崩（粒子物理.ts 的 ParticlePhysics 同理）
class BreakQuad implements Particle {
  p: [number, number, number];
  half: number;
  uv: [number, number, number, number];
  color: [number, number, number];
  constructor(p: [number, number, number], half: number, uv: [number, number, number, number], color: [number, number, number]) {
    this.p = p;
    this.half = half;
    this.uv = uv;
    this.color = color;
  }
}

/** 方块崩碎：plan 是 planBreaks 的结果，sec 是同一个钟的这一刻；smokeSize 是烟尘放大（原版 1） */
export const BlockBreaks: React.FC<{ plan: BreakPlan; sec: number; smokeSize?: number }> = ({ plan, sec, smokeSize = 1.4 }) => {
  const built = useMemo(() => build(plan), [plan]);
  useEffect(() => () => built.dispose(), [built]);
  const nearFade = useContext(ParticleNearFade);
  const faceShade = useContext(DebrisFaceShade);
  const screenCap = useContext(DebrisScreenCap);
  built.uniforms.uSec.value = sec;
  built.uniforms.uFaceShade.value = faceShade ? 1 : 0;
  built.uniforms.uCap.value = screenCap;
  built.uniforms.uNear.value.set(nearFade?.[0] ?? 0, nearFade?.[1] ?? 0);
  if (built.debris) {
    const arr = built.debris.instanceMatrix.array as Float32Array;
    const active = built.active;
    const list = plan.debris;
    for (let i = 0; i < list.length; i++) {
      const d = list[i]!;
      if (sec < d.startSec || sec >= d.goneSec) {
        if (active[i]) {
          arr.fill(0, i * 16, i * 16 + 16);
          active[i] = 0;
        }
        continue;
      }
      const pose = debrisPoseAt(d, sec);
      if (!pose || pose.scale <= 0) {
        if (active[i]) {
          arr.fill(0, i * 16, i * 16 + 16);
          active[i] = 0;
        }
        continue;
      }
      writePose(arr, i * 16, pose.p, pose.q, d.size[0] * pose.scale, d.size[1] * pose.scale, d.size[2] * pose.scale);
      active[i] = 1;
    }
    built.debris.instanceMatrix.needsUpdate = true;
  }
  const atlas = blockAtlas();
  const items: Particle[] = [];
  for (const s of breakParticlesAt(plan, sec)) {
    const col = s.tex % atlas.cols, row = Math.floor(s.tex / atlas.cols);
    const du = 1 / atlas.cols / 4, dv = 1 / atlas.rows / 4;
    const u0 = col / atlas.cols, v0 = row / atlas.rows;
    // 原版 TerrainParticle：贴图里随机取 1/4 见方的一块，左右倒过来（方块破坏粒子轨迹.ts 同）
    items.push(new BreakQuad(s.p, s.half, [u0 + du * (s.uo + 1), v0 + dv * s.vo, u0 + du * s.uo, v0 + dv * (s.vo + 1)], s.color));
  }
  const trails = plan.trails.length ? breakTrailGlows(plan, sec) : null;
  return (
    <>
      {built.walls && <primitive object={built.walls} />}
      {built.debris && <primitive object={built.debris} />}
      {items.length > 0 && <BreakParticleQuads tex={atlas.original} items={items} lit />}
      {plan.dust.length > 0 && <DustPuffs puffs={plan.dust} sec={sec} />}
      {plan.perEvent.map((pe, i) => (pe.smoke.length ? <VanillaParticles key={i} spawns={pe.smoke} sec={sec} size={smokeSize} /> : null))}
      {trails && trails.glows.length > 0 && <GlowQuads items={trails.glows} nearFade={nearFade} />}
      {trails && trails.bloom.length > 0 && <BloomGlowQuads items={trails.bloom} nearFade={nearFade} />}
    </>
  );
};
