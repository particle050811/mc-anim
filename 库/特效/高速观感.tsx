// 超高速打斗观感渲染组件（场景坐标 Z 朝上）：3D 破风锥（WindConeFx，含马赫气罩、滑动气浪环、动能缎带、3D 速度流线）和起爆定向气爆推冲环（BoostShockRingFx）。
// 全部走柔和菲涅尔边缘加色 Shader 与 GlowQuads（测深度、不写深度、支持 nearFade 防止贴镜头爆闪），纯时间连续无逐帧跳变。
// 动态光用 boostRingLights 并入画布 FxLightPool，扭曲用 boostRingShocks 并入 ShockDistortion。
import React, { useContext, useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { GlowQuads } from './光片.tsx';
import { BloomGlowQuads } from './泛光光片.tsx';
import { ParticleNearFade } from './粒子面片.tsx';
import {
  boostRingGlows,
  boostRingSlicesAt,
  dashRibbonSamples,
  SPEED_STYLES,
  speedStreaksGlows,
  windConeStateAt,
  type BoostRingSlice,
  type BoostShockRingSpec,
  type RibbonSample,
  type SpeedDashSpec,
  type WindConeState,
} from './高速观感计划.ts';

export {
  boostRingGlows,
  boostRingLights,
  boostRingShocks,
  boostRingSlicesAt,
  dashKinematicsAt,
  dashRibbonSamples,
  HIGH_SPEED_AFTERIMAGE,
  rocketJumpFxSpec,
  SPEED_STYLES,
  speedStreaksGlows,
  windConeStateAt,
  type BoostShockRingSpec,
  type DashRibbonOptions,
  type SpeedDashSpec,
  type SpeedStreakOptions,
  type SpeedStyle,
  type WindConeOptions,
} from './高速观感计划.ts';

// ---- 破风锥着色器：沿局部 +Z 从锥尖(z=0)到锥底(z=1)，菲涅尔边缘锐利高亮、中心极通透不挡主体、轴向连续流纹 ----
const CONE_VERT = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
uniform vec2 uNear;
varying vec2 vUv;
varying float vFresnel;
varying float vNear;
void main() {
  vUv = uv;
  vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
  vec3 viewN = normalize(normalMatrix * normal);
  vec3 viewDir = normalize(-mvPos.xyz);
  vFresnel = 1.0 - abs(dot(viewN, viewDir));
  vNear = uNear.y > 0.0 ? smoothstep(uNear.x, uNear.y, -mvPos.z) : 1.0;
  gl_Position = projectionMatrix * mvPos;
  #include <logdepthbuf_vertex>
}`;

const CONE_FRAG = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uCore;
uniform vec3 uEdge;
uniform float uAlpha;
uniform float uPhase;
varying vec2 vUv;
varying float vFresnel;
varying float vNear;
void main() {
  #include <logdepthbuf_fragment>
  // vUv.y: 0 = 锥尖, 1 = 锥底
  float t = vUv.y;
  float tipFade = smoothstep(0.0, 0.14, t);
  float tailFade = pow(max(0.0, 1.0 - t), 1.45);
  // 边缘锐利菲涅尔壳，中心留极淡微光绝不遮脸
  float rim = pow(clamp(vFresnel, 0.0, 1.0), 1.65);
  float streak = 0.65 + 0.35 * sin(vUv.x * 6.2831853 * 10.0 + t * 5.0 - uPhase * 0.7) * cos(vUv.x * 6.2831853 * 6.0 - uPhase * 0.45);
  float wave = 0.72 + 0.28 * sin(t * 20.0 - uPhase * 2.2);
  float tipRing = exp(-pow((t - 0.12) / 0.09, 2.0)) * 0.55;
  float energy = (rim * 0.92 + 0.12) * streak * wave * tipFade * tailFade + tipRing * (0.45 + 0.55 * rim);
  float a = energy * uAlpha * vNear;
  if (a <= 0.002) discard;
  vec3 col = mix(uEdge, uCore, clamp(rim * 0.65 + tipRing + (1.0 - t) * 0.35, 0.0, 1.0));
  gl_FragColor = vec4(col * a, 0.0);
}`;

// ---- 气浪推冲环着色器（用于破风锥滑动气环 & 迫击炮定向推冲环）：径向锐利高亮边 + 连续高频气流纹 ----
const RING_VERT = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
uniform vec2 uNear;
varying vec2 vUv;
varying float vNear;
void main() {
  vUv = uv;
  vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
  vNear = uNear.y > 0.0 ? smoothstep(uNear.x, uNear.y, -mvPos.z) : 1.0;
  gl_Position = projectionMatrix * mvPos;
  #include <logdepthbuf_vertex>
}`;

const RING_FRAG = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uColor;
uniform vec3 uCore;
uniform float uAlpha;
uniform float uPhase;
varying vec2 vUv;
varying float vNear;
void main() {
  #include <logdepthbuf_fragment>
  // vUv.y: 0 = 内圈, 1 = 外圈
  float r = vUv.y;
  float prof = sin(r * 3.14159265);
  float edgeSharp = pow(clamp(r, 0.0, 1.0), 1.6) * smoothstep(1.0, 0.86, r);
  float ribs = 0.72 + 0.28 * sin(vUv.x * 6.2831853 * 16.0 + uPhase) * cos(vUv.x * 6.2831853 * 7.0 - uPhase * 0.6);
  float energy = (prof * prof * 0.65 + edgeSharp * 1.15) * ribs;
  float a = energy * uAlpha * vNear;
  if (a <= 0.002) discard;
  vec3 col = mix(uColor, uCore, clamp(edgeSharp * 1.2 + prof * 0.3, 0.0, 1.0));
  gl_FragColor = vec4(col * a, 0.0);
}`;

// ---- 轨迹动能缎带着色器：纵向流纹 + 边软中间亮 ----
const RIBBON_VERT = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute float aAlpha;
uniform vec2 uNear;
varying vec2 vUv;
varying float vAlpha;
varying float vNear;
void main() {
  vUv = uv;
  vAlpha = aAlpha;
  vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
  vNear = uNear.y > 0.0 ? smoothstep(uNear.x, uNear.y, -mvPos.z) : 1.0;
  gl_Position = projectionMatrix * mvPos;
  #include <logdepthbuf_vertex>
}`;

const RIBBON_FRAG = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uCore;
uniform vec3 uMid;
uniform float uPhase;
varying vec2 vUv;
varying float vAlpha;
varying float vNear;
void main() {
  #include <logdepthbuf_fragment>
  float across = 1.0 - abs(vUv.y * 2.0 - 1.0);
  float coreBand = pow(clamp(across, 0.0, 1.0), 1.8);
  float flow = 0.7 + 0.3 * sin(vUv.x * 16.0 - uPhase) * cos(vUv.y * 9.0 + uPhase * 0.5);
  float a = coreBand * flow * vAlpha * vNear * 0.55;
  if (a <= 0.002) discard;
  vec3 col = mix(uMid, uCore, pow(clamp(across, 0.0, 1.0), 2.5));
  gl_FragColor = vec4(col * a, 0.0);
}`;

// 共享的单位开口抛物破风锥几何（局部 +Z 为尾部方向：z=0 是锥尖，z=1 是半径 1 的锥底；轻微弧形收口像真实激波罩）
const makeMachConeGeo = (radialSegs = 40, heightSegs = 16) => {
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (let iy = 0; iy <= heightSegs; iy++) {
    const t = iy / heightSegs;
    // 抛物线轮廓 r(t) = t^0.68：前端圆锐过渡、后段舒展张开
    const r = Math.pow(t, 0.68);
    const dr = 0.68 * Math.pow(Math.max(0.02, t), -0.32);
    for (let ix = 0; ix <= radialSegs; ix++) {
      const u = ix / radialSegs;
      const a = u * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a);
      pos.push(ca * r, sa * r, t);
      const nLen = Math.hypot(1, dr) || 1;
      nor.push(ca / nLen, sa / nLen, -dr / nLen);
      uv.push(u, t);
    }
  }
  const stride = radialSegs + 1;
  for (let iy = 0; iy < heightSegs; iy++) {
    for (let ix = 0; ix < radialSegs; ix++) {
      const a = iy * stride + ix;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
};

// 单位环形几何（XY 平面，内半径 innerNorm、外半径 1，UV.x 绕圈、UV.y 从内到外 0→1）
const makeRingGeo = (innerNorm: number, segs = 48) => {
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    const a = u * Math.PI * 2;
    const ca = Math.cos(a), sa = Math.sin(a);
    pos.push(ca * innerNorm, sa * innerNorm, 0);
    uv.push(u, 0);
    pos.push(ca, sa, 0);
    uv.push(u, 1);
  }
  for (let i = 0; i < segs; i++) {
    const k = i * 2;
    idx.push(k, k + 1, k + 2, k + 2, k + 1, k + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
};

const addBlend = {
  transparent: true,
  depthTest: true,
  depthWrite: false,
  toneMapped: false,
  side: THREE.DoubleSide,
  blending: THREE.CustomBlending,
  blendEquation: THREE.AddEquation,
  blendSrc: THREE.OneFactor,
  blendDst: THREE.OneFactor,
  blendEquationAlpha: THREE.AddEquation,
  blendSrcAlpha: THREE.ZeroFactor,
  blendDstAlpha: THREE.OneFactor,
} as const;

const basisMatrix = (origin: readonly number[], xAxis: readonly number[], yAxis: readonly number[], zAxis: readonly number[], sx: number, sy: number, sz: number) => {
  const m = new THREE.Matrix4().makeBasis(new THREE.Vector3(...xAxis), new THREE.Vector3(...yAxis), new THREE.Vector3(...zAxis));
  m.setPosition(origin[0]!, origin[1]!, origin[2]!);
  return m.multiply(new THREE.Matrix4().makeScale(sx, sy, sz));
};

const WindConeMesh: React.FC<{ state: WindConeState; nearFade?: readonly [number, number] }> = ({ state, nearFade }) => {
  const pal = SPEED_STYLES[state.style];
  const { geo, ringGeo, matOuter, matInner, ringMats } = useMemo(() => {
    const g = makeMachConeGeo();
    const rg = makeRingGeo(0.68, 44);
    const makeConeMat = () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uCore: { value: new THREE.Color() },
          uEdge: { value: new THREE.Color() },
          uAlpha: { value: 0 },
          uPhase: { value: 0 },
          uNear: { value: new THREE.Vector2(0, 0) },
        },
        vertexShader: CONE_VERT,
        fragmentShader: CONE_FRAG,
        ...addBlend,
      });
    const makeRingMat = () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uColor: { value: new THREE.Color() },
          uCore: { value: new THREE.Color() },
          uAlpha: { value: 0 },
          uPhase: { value: 0 },
          uNear: { value: new THREE.Vector2(0, 0) },
        },
        vertexShader: RING_VERT,
        fragmentShader: RING_FRAG,
        ...addBlend,
      });
    return { geo: g, ringGeo: rg, matOuter: makeConeMat(), matInner: makeConeMat(), ringMats: [0, 1, 2, 3].map(makeRingMat) };
  }, []);
  useEffect(
    () => () => {
      geo.dispose();
      ringGeo.dispose();
      matOuter.dispose();
      matInner.dispose();
      ringMats.forEach((m) => m.dispose());
    },
    [geo, ringGeo, matOuter, matInner, ringMats],
  );
  const backDir = [-state.dir[0], -state.dir[1], -state.dir[2]] as const;
  const nearX = nearFade?.[0] ?? 0, nearY = nearFade?.[1] ?? 0;
  matOuter.uniforms.uCore!.value.setRGB(pal.core[0], pal.core[1], pal.core[2], THREE.SRGBColorSpace);
  matOuter.uniforms.uEdge!.value.setRGB(pal.edge[0], pal.edge[1], pal.edge[2], THREE.SRGBColorSpace);
  matOuter.uniforms.uAlpha!.value = 0.62 * state.power;
  matOuter.uniforms.uPhase!.value = state.phase;
  matOuter.uniforms.uNear!.value.set(nearX, nearY);

  matInner.uniforms.uCore!.value.setRGB(pal.core[0], pal.core[1], pal.core[2], THREE.SRGBColorSpace);
  matInner.uniforms.uEdge!.value.setRGB(pal.mid[0], pal.mid[1], pal.mid[2], THREE.SRGBColorSpace);
  matInner.uniforms.uAlpha!.value = 0.52 * state.power;
  matInner.uniforms.uPhase!.value = state.phase * 1.4 + 1.3;
  matInner.uniforms.uNear!.value.set(nearX, nearY);

  const outerMat = basisMatrix(state.apex, state.right, state.up, backDir, state.radius, state.radius, state.length);
  const innerMat = basisMatrix(state.apex, state.right, state.up, backDir, state.radius * 0.62, state.radius * 0.62, state.length * 0.72);
  return (
    <>
      <mesh geometry={geo} material={matOuter} matrix={outerMat} matrixAutoUpdate={false} renderOrder={26} frustumCulled={false} />
      <mesh geometry={geo} material={matInner} matrix={innerMat} matrixAutoUpdate={false} renderOrder={27} frustumCulled={false} />
      {state.rings.map((ring, i) => {
        const rm = ringMats[i % ringMats.length]!;
        rm.uniforms.uColor!.value.setRGB(pal.mid[0], pal.mid[1], pal.mid[2], THREE.SRGBColorSpace);
        rm.uniforms.uCore!.value.setRGB(pal.core[0], pal.core[1], pal.core[2], THREE.SRGBColorSpace);
        rm.uniforms.uAlpha!.value = ring.alpha * 0.75;
        rm.uniforms.uPhase!.value = state.phase * 1.1 + i * 2.1;
        rm.uniforms.uNear!.value.set(nearX, nearY);
        const p = [state.apex[0] + backDir[0] * ring.dist, state.apex[1] + backDir[1] * ring.dist, state.apex[2] + backDir[2] * ring.dist];
        const m = basisMatrix(p, state.right, state.up, backDir, ring.radius, ring.radius, 1);
        return <mesh key={i} geometry={ringGeo} material={rm} matrix={m} matrixAutoUpdate={false} renderOrder={28} frustumCulled={false} />;
      })}
    </>
  );
};

const DashRibbonMesh: React.FC<{ spec: SpeedDashSpec; sec: number; nearFade?: readonly [number, number] }> = ({ spec, sec, nearFade }) => {
  const data = dashRibbonSamples(spec, sec);
  const { geo, mat } = useMemo(() => {
    const g = new THREE.BufferGeometry();
    const m = new THREE.ShaderMaterial({
      uniforms: {
        uCore: { value: new THREE.Color() },
        uMid: { value: new THREE.Color() },
        uPhase: { value: 0 },
        uNear: { value: new THREE.Vector2(0, 0) },
      },
      vertexShader: RIBBON_VERT,
      fragmentShader: RIBBON_FRAG,
      ...addBlend,
    });
    return { geo: g, mat: m };
  }, []);
  useEffect(
    () => () => {
      geo.dispose();
      mat.dispose();
    },
    [geo, mat],
  );
  if (!data || data.samples.length < 2) return null;
  const pal = SPEED_STYLES[data.style];
  mat.uniforms.uCore!.value.setRGB(pal.core[0], pal.core[1], pal.core[2], THREE.SRGBColorSpace);
  mat.uniforms.uMid!.value.setRGB(pal.mid[0], pal.mid[1], pal.mid[2], THREE.SRGBColorSpace);
  mat.uniforms.uPhase!.value = data.phase;
  mat.uniforms.uNear!.value.set(nearFade?.[0] ?? 0, nearFade?.[1] ?? 0);
  // 两条互相垂直的十字流光缎带：从任何视角看都有体积和宽度
  const pos: number[] = [];
  const uv: number[] = [];
  const alphas: number[] = [];
  const idx: number[] = [];
  const addStrip = (pickAxis: (s: RibbonSample) => readonly [number, number, number]) => {
    const base = pos.length / 3;
    for (const s of data.samples) {
      const ax = pickAxis(s);
      pos.push(s.p[0] - ax[0] * s.width, s.p[1] - ax[1] * s.width, s.p[2] - ax[2] * s.width);
      pos.push(s.p[0] + ax[0] * s.width, s.p[1] + ax[1] * s.width, s.p[2] + ax[2] * s.width);
      uv.push(s.u, 0, s.u, 1);
      alphas.push(s.alpha, s.alpha);
    }
    for (let i = 0; i < data.samples.length - 1; i++) {
      const k = base + i * 2;
      idx.push(k, k + 1, k + 2, k + 2, k + 1, k + 3);
    }
  };
  addStrip((s) => s.side);
  addStrip((s) => s.up);
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('aAlpha', new THREE.Float32BufferAttribute(alphas, 1));
  geo.setIndex(idx);
  return <mesh geometry={geo} material={mat} renderOrder={25} frustumCulled={false} />;
};

const BoostSliceMesh: React.FC<{ slice: BoostRingSlice; nearFade?: readonly [number, number] }> = ({ slice, nearFade }) => {
  const innerNorm = Math.min(0.92, Math.max(0.15, slice.innerR / Math.max(1e-3, slice.outerR)));
  const innerBucket = Math.round(innerNorm * 20) / 20;
  const { geo, mat } = useMemo(() => {
    const g = makeRingGeo(innerBucket, 52);
    const m = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color() },
        uCore: { value: new THREE.Color() },
        uAlpha: { value: 0 },
        uPhase: { value: 0 },
        uNear: { value: new THREE.Vector2(0, 0) },
      },
      vertexShader: RING_VERT,
      fragmentShader: RING_FRAG,
      ...addBlend,
    });
    return { geo: g, mat: m };
  }, [innerBucket]);
  useEffect(
    () => () => {
      geo.dispose();
      mat.dispose();
    },
    [geo, mat],
  );
  mat.uniforms.uColor!.value.setRGB(slice.color[0], slice.color[1], slice.color[2], THREE.SRGBColorSpace);
  mat.uniforms.uCore!.value.setRGB(slice.coreColor[0], slice.coreColor[1], slice.coreColor[2], THREE.SRGBColorSpace);
  mat.uniforms.uAlpha!.value = slice.alpha * 0.76;
  mat.uniforms.uPhase!.value = slice.phase;
  mat.uniforms.uNear!.value.set(nearFade?.[0] ?? 0, nearFade?.[1] ?? 0);
  const m = basisMatrix(slice.center, slice.right, slice.up, slice.dir, slice.outerR, slice.outerR, 1);
  return <mesh geometry={geo} material={mat} matrix={m} matrixAutoUpdate={false} renderOrder={29} frustumCulled={false} />;
};

/** 3D 破风锥 + 空间速度流线束 + 轨迹动能缎带（放进场景 Z 朝上组里） */
export const WindConeFx: React.FC<{ specs: readonly SpeedDashSpec[]; sec: number; nearFade?: readonly [number, number] }> = ({ specs, sec, nearFade }) => {
  const ctxNear = useContext(ParticleNearFade);
  const near = nearFade ?? ctxNear;
  const cones = specs.map((s) => windConeStateAt(s, sec));
  const streaks = specs.map((s) => speedStreaksGlows(s, sec));
  const glows = streaks.flatMap((x) => x.glows);
  const bloom = streaks.flatMap((x) => x.bloom);
  return (
    <>
      {cones.map((c, i) => (c ? <WindConeMesh key={`wc${i}`} state={c} nearFade={near} /> : null))}
      {specs.map((s, i) => (
        <DashRibbonMesh key={`dr${i}`} spec={s} sec={sec} nearFade={near} />
      ))}
      {glows.length > 0 && <GlowQuads items={glows} nearFade={near} />}
      {bloom.length > 0 && <BloomGlowQuads items={bloom} nearFade={near} />}
    </>
  );
};

/** 起爆瞬间的定向气爆推冲环（放进场景 Z 朝上组里；动态光与扭曲另交给 boostRingLights / boostRingShocks） */
export const BoostShockRingFx: React.FC<{ specs: readonly BoostShockRingSpec[]; sec: number; nearFade?: readonly [number, number] }> = ({ specs, sec, nearFade }) => {
  const ctxNear = useContext(ParticleNearFade);
  const near = nearFade ?? ctxNear;
  const slices = specs.flatMap((s) => boostRingSlicesAt(s, sec));
  const gs = specs.map((s) => boostRingGlows(s, sec));
  const glows = gs.flatMap((x) => x.glows);
  const bloom = gs.flatMap((x) => x.bloom);
  return (
    <>
      {slices.map((sl, i) => (
        <BoostSliceMesh key={`bs${i}`} slice={sl} nearFade={near} />
      ))}
      {glows.length > 0 && <GlowQuads items={glows} nearFade={near} />}
      {bloom.length > 0 && <BloomGlowQuads items={bloom} nearFade={near} />}
    </>
  );
};
