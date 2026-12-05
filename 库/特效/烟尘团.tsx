// 烟尘团 `DustPuffs`、火团 `FirePuffs`：烟尘计划.ts 的一批烟尘团（黑烟、尘柱、尘浪、尘墙）和一批火（fireBurst），各一次画完。放在场景坐标那层（Z 朝上）。
// 画法：朝镜头的方片，贴图是开头一次按种子生成的四张软边噪声团（2×2 一张图，R 浓度、G 芯；域扭曲的分形噪声，一缕一缕、带空洞，四周软着淡掉，不是棉花球），
//   方片绕视线转、贴图跟着转，再顺着画面里的速度拉长（stretch：喷出去的尘、往上翻的烟是一缕一缕的）。
// 烟尘受场景灯（ShaderMaterial lights，循环照 three 的 unroll_loop 展开，循环体里的局部变量再套一层花括号，展开后才不重名）：环境光、半球光、方向光、点光源都算，法线当一个球面，包着照，
//   所以夜视灯压暗（黑暗效果）时尘一起暗，爆炸、音爆的动态光（动态光.tsx）照得亮尘。半透明（预乘 alpha），不写深度；每帧投影之前按离镜头远近从远到近排一遍（拿这一帧真正的镜头）。
// 火：加色（同光片.tsx：颜色是画面数值、不过色调映射，按雾淡掉），按温度从白黄到橙到红到暗红，贴图按年龄从稀的地方往浓的地方蚀掉（胀开就碎成一块块、边缘翻卷）；
//   同时进夜幕泛光那一层（夜幕刀光/共用.tsx 的 bloomLayer，画布挂着 NightfallBloom 才有柔光；泛光那一遍按 0.35 倍亮度画）。
import React, { useContext, useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { mulberry32, smoothstep01 } from '../../engine/core/数学.ts';
import { puffsAt, type Puff, type PuffState } from './烟尘计划.ts';
import { bloomLayer } from './夜幕刀光/共用.tsx';
import { beforeProject, type BeforeProject } from '../../engine/core/稳定排序.ts';
import { ParticleNearFade } from './粒子面片.tsx';

export { Puff, PuffState, puffAt, puffsAt, puffsEndSec, dustColors, fireBurst, smokePlume, dustColumn, dustRing, dustJet, dustWalls, suctionDust } from './烟尘计划.ts';

// ---------- 贴图：四张软边噪声团 ----------
const CELL = 128;
const makeAtlas = () => {
  const W = CELL * 2;
  const px = new Uint8Array(W * W * 4);
  for (let variant = 0; variant < 4; variant++) {
    const rand = mulberry32(5813 + variant * 97);
    // 值噪声：一张 16×16 的随机格，四周绕回
    const G = 16;
    const grid = Float32Array.from({ length: G * G }, () => rand());
    const vnoise = (x: number, y: number) => {
      const xi = Math.floor(x), yi = Math.floor(y);
      const fx = smoothstep01(x - xi), fy = smoothstep01(y - yi);
      const at = (i: number, j: number) => grid[(((j % G) + G) % G) * G + (((i % G) + G) % G)]!;
      const a = at(xi, yi), b = at(xi + 1, yi), c = at(xi, yi + 1), d = at(xi + 1, yi + 1);
      return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
    };
    const fbm = (x: number, y: number) => {
      let sum = 0, amp = 0.5, f = 1;
      for (let o = 0; o < 5; o++) {
        sum += amp * vnoise(x * f + o * 7.3, y * f + o * 3.1);
        f *= 2.03;
        amp *= 0.5;
      }
      return sum / 0.97;
    };
    // 每张往一个方向拉一点（一缕一缕）；域扭曲两层（卷边、空洞）；四周 (1 − r²)^1.6 软着淡到 0，没有硬边
    const ang = rand() * Math.PI, ca = Math.cos(ang), sa = Math.sin(ang);
    const ox = (variant % 2) * CELL, oy = Math.floor(variant / 2) * CELL;
    for (let y = 0; y < CELL; y++)
      for (let x = 0; x < CELL; x++) {
        const u = ((x + 0.5) / CELL) * 2 - 1, w = ((y + 0.5) / CELL) * 2 - 1;
        const r2 = u * u + w * w;
        const i = ((oy + y) * W + ox + x) * 4;
        px[i + 3] = 255;
        if (r2 >= 1) {
          px[i] = px[i + 1] = px[i + 2] = 0;
          continue;
        }
        const fall = (1 - r2) ** 1.6;
        const su = (u * ca - w * sa) * 1.6, sw = (u * sa + w * ca) * 0.95;
        const bx = su * 1.7 + 3 + variant * 1.9, by = sw * 1.7 + 5;
        const qx = fbm(bx, by), qy = fbm(bx + 5.2, by + 1.3);
        const n = fbm(bx + 2.4 * qx, by + 2.4 * qy);
        const dens = Math.min(1, Math.max(0, (n - 0.3) * 2.1)) * fall;
        px[i] = Math.round(dens * 255);
        px[i + 1] = Math.round(Math.min(1, fall * fall * (0.4 + 0.9 * n)) * 255);
        px[i + 2] = 0;
      }
  }
  const tex = new THREE.DataTexture(px, W, W, THREE.RGBAFormat);
  tex.colorSpace = THREE.NoColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
};
let atlas: THREE.DataTexture | null = null;
const puffAtlas = () => (atlas ??= makeAtlas());

const VERT = /* glsl */ `
#include <common>
#include <fog_pars_vertex>
#include <logdepthbuf_pars_vertex>
attribute vec2 corner;
attribute vec4 iCenter;
attribute vec4 iColor;
attribute vec4 iMisc;
attribute vec4 iVel;
varying vec2 vUv;
varying vec2 vOff;
varying vec4 vColor;
varying float vHeat;
varying float vAngle;
varying float vAge;
varying vec3 vViewPos;
uniform vec2 uNearFade;
varying float vNear;
void main() {
  float c = cos(iMisc.x), s = sin(iMisc.x);
  vAngle = iMisc.x;
  vec2 rc = vec2(corner.x * c - corner.y * s, corner.x * s + corner.y * c);
  vec2 cell = vec2(mod(iMisc.y, 2.0), floor(iMisc.y / 2.0)) * 0.5;
  vUv = cell + (corner * 0.5 + 0.5) * 0.5;
  vOff = rc;
  vColor = iColor;
  vHeat = iMisc.z;
  vAge = iMisc.w;
  vec4 mvPosition = modelViewMatrix * vec4(iCenter.xyz, 1.0);
  // 离镜头近就淡掉（粒子面片.tsx 的 nearFade 同一套：起～止之间渐显，止 ≤ 0 不淡）
  vNear = uNearFade.y > 0.0 ? smoothstep(uNearFade.x, uNearFade.y, -mvPosition.z) : 1.0;
  vec2 off = rc * iCenter.w;
  // 顺着画面里的速度拉长（面积大致不变）
  vec2 sv = (modelViewMatrix * vec4(iVel.xyz, 0.0)).xy;
  float sp = length(sv);
  if (sp > 1e-4 && iVel.w > 0.0) {
    float st = 1.0 + min(2.2, iVel.w * sp / max(0.15, iCenter.w));
    vec2 dir = sv / sp;
    vec2 per = vec2(-dir.y, dir.x);
    off = dir * dot(off, dir) * st + per * dot(off, per) / sqrt(st);
  }
  mvPosition.xy += off;
  vViewPos = mvPosition.xyz;
  gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
  #include <fog_vertex>
}`;

const FRAG = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <lights_pars_begin>
uniform sampler2D map;
varying vec2 vUv;
varying vec2 vOff;
varying vec4 vColor;
varying float vHeat;
varying float vAngle;
varying float vAge;
varying float vNear;
varying vec3 vViewPos;
// 热度 → 自发光（线性）：1 白黄、0.5 橙、0.2 暗红
vec3 heatColor(float h) {
  return vec3(9.0, 5.2, 2.2) * h * h * h + vec3(1.4, 0.42, 0.06) * h;
}
void main() {
  #include <logdepthbuf_fragment>
  vec4 t = texture2D(map, vUv);
  float a = smoothstep(0.02, 0.6, t.r) * vColor.a;
  if (a < 0.004) discard;
  // 浓度沿画面「上」的梯度：上沿稍亮、下沿稍暗（轻轻一点，重了就是一个个鼓包）；贴图跟着方片转，取样方向反着转回来
  vec2 upT = vec2(sin(vAngle), cos(vAngle)) * 0.012;
  float emb = texture2D(map, vUv - upT).r - texture2D(map, vUv + upT).r;
  float relief = clamp(0.95 + 2.2 * emb, 0.84, 1.08);
  vec3 n = normalize(vec3(vOff, sqrt(max(0.05, 1.0 - dot(vOff, vOff)))));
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
    irr += directionalLights[ i ].color * ( 0.35 + 0.65 * max( 0.0, dot( n, directionalLights[ i ].direction ) ) );
  }
  #pragma unroll_loop_end
  #endif
  #if NUM_POINT_LIGHTS > 0
  #pragma unroll_loop_start
  for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) {
    {
      vec3 l = pointLights[ i ].position - vViewPos;
      float d = length( l );
      irr += pointLights[ i ].color * getDistanceAttenuation( d, pointLights[ i ].distance, pointLights[ i ].decay ) * ( 0.45 + 0.55 * max( 0.0, dot( n, l / max( d, 1e-4 ) ) ) );
    }
  }
  #pragma unroll_loop_end
  #endif
  vec3 col = vColor.rgb * irr * RECIPROCAL_PI * mix(1.0, 0.82, t.g) * relief;
  col += heatColor(vHeat) * (0.3 + 0.7 * t.g);
  gl_FragColor = vec4(col, a * vNear);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
  gl_FragColor.rgb *= gl_FragColor.a;
}`;

const FIRE_FRAG = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
uniform sampler2D map;
uniform float uGain;
varying vec2 vUv;
varying vec4 vColor;
varying float vHeat;
varying float vAge;
varying float vNear;
// 温度 → 颜色（画面数值）：1 白黄、0.7 黄、0.45 橙、0.2 红、0 暗红
vec3 fireRamp(float T) {
  vec3 c = mix(vec3(0.22, 0.02, 0.0), vec3(0.95, 0.16, 0.02), smoothstep(0.0, 0.28, T));
  c = mix(c, vec3(1.0, 0.48, 0.07), smoothstep(0.22, 0.5, T));
  c = mix(c, vec3(1.0, 0.82, 0.3), smoothstep(0.48, 0.78, T));
  return mix(c, vec3(1.0, 0.97, 0.86), smoothstep(0.78, 1.0, T));
}
void main() {
  #include <logdepthbuf_fragment>
  vec4 t = texture2D(map, vUv);
  // 按年龄从稀的地方蚀掉：头几帧一整团，越往后只剩浓的几块，边上一圈翻卷的碎边
  float th = mix(0.02, 0.6, vAge * vAge);
  float a = smoothstep(th, th + 0.2, t.r) * vColor.a;
  if (a < 0.003) discard;
  float T = clamp(vHeat * (0.5 + 0.7 * t.g), 0.0, 1.0);
  // 一层只给 0.1～0.6：火是几十团叠着加的，叠得最厚的中心才到白黄，一两层的边上是橙红（一层就给满的话整团是一个白盘子）
  vec3 col = fireRamp(T) * (0.1 + 0.5 * T) * a * uGain;
  #ifdef USE_FOG
    #ifdef FOG_EXP2
      float fogF = 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
    #else
      float fogF = smoothstep(fogNear, fogFar, vFogDepth);
    #endif
    col *= 1.0 - fogF;
  #endif
  gl_FragColor = vec4(col * vNear, 0.0);
}`;

const s2l = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const camLocal = new THREE.Vector3();

// 一批方片的实例网格：three 投影场景之前（engine/core/稳定排序.ts 的 beforeProject，拿这一帧真正的镜头）把 userData.states 写进实例属性；sort 就从远到近排（半透明的烟尘要，加色的火不要）。
// 不能在物体自己的 onBeforeRender 里写：那时这一次 render 的属性已经传上显卡了，画的是上一帧的数据，新建网格的头一帧是全 0、整团没了
const makePuffMesh = (cap: number, material: THREE.ShaderMaterial, sort: boolean, linearColor: boolean) => {
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  geometry.setAttribute('corner', new THREE.Float32BufferAttribute([-1, -1, 1, -1, 1, 1, -1, 1], 2));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.setAttribute('iCenter', new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4));
  geometry.setAttribute('iColor', new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4));
  geometry.setAttribute('iMisc', new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4));
  geometry.setAttribute('iVel', new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4));
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  // 泛光那一遍（镜头只开着泛光层）按 0.6 倍亮度画（只有火进泛光层）：uniform 画的时候才传，在这里设赶得上
  mesh.onBeforeRender = (_r, _s, camera) => {
    const gain = (material.uniforms as Record<string, THREE.IUniform>).uGain;
    if (gain) {
      gain.value = camera.layers.mask === 1 << bloomLayer ? 0.6 : 1;
      material.uniformsNeedUpdate = true;
    }
  };
  const fill: BeforeProject = (camera) => {
    const list = mesh.userData.states as PuffState[] | undefined;
    if (!list?.length) return;
    let order = list.map((_, i) => i);
    if (sort) {
      mesh.updateWorldMatrix(true, false);
      camLocal.setFromMatrixPosition(camera.matrixWorld);
      mesh.worldToLocal(camLocal);
      const dist = list.map((s) => (s.p[0] - camLocal.x) ** 2 + (s.p[1] - camLocal.y) ** 2 + (s.p[2] - camLocal.z) ** 2);
      order = order.sort((a, b) => dist[b]! - dist[a]! || a - b);
    }
    const center = geometry.getAttribute('iCenter') as THREE.InstancedBufferAttribute;
    const color = geometry.getAttribute('iColor') as THREE.InstancedBufferAttribute;
    const misc = geometry.getAttribute('iMisc') as THREE.InstancedBufferAttribute;
    const vel = geometry.getAttribute('iVel') as THREE.InstancedBufferAttribute;
    order.forEach((k, i) => {
      const s = list[k]!;
      center.setXYZW(i, s.p[0], s.p[1], s.p[2], s.r);
      if (linearColor) color.setXYZW(i, s2l(s.color[0]), s2l(s.color[1]), s2l(s.color[2]), s.alpha);
      else color.setXYZW(i, s.color[0], s.color[1], s.color[2], s.alpha);
      misc.setXYZW(i, s.angle, s.tex, s.heat, s.age);
      vel.setXYZW(i, s.v[0], s.v[1], s.v[2], s.stretch);
    });
    center.needsUpdate = color.needsUpdate = misc.needsUpdate = vel.needsUpdate = true;
    geometry.instanceCount = list.length;
  };
  mesh.userData[beforeProject] = fill;
  return { mesh, geo: geometry };
};

// 实例容量按整张出生表取（同时活着的不会比它多），整段不变：按这一刻活着的个数取，个数一跨 2 的幂就重建网格和材质
const capOf = (count: number) => Math.max(16, 2 ** Math.ceil(Math.log2(Math.max(1, count))));

/** puffs：出生表（烟尘计划.ts）；sec：和出生表同一个钟。renderOrder 默认 20（光片 30 在它后面加上去） */
export const DustPuffs: React.FC<{ puffs: readonly Puff[]; sec: number; renderOrder?: number }> = ({ puffs, sec, renderOrder = 20 }) => {
  const states = useMemo(() => puffsAt(puffs, sec), [puffs, sec]);
  const count = states.length;
  const cap = capOf(puffs.length);
  // 画布给了 ParticleNearFade（古城借刀）就照它淡掉贴着镜头的团：一团烟正好飘到镜头跟前会糊满画面、把打斗盖住
  const nearFade = useContext(ParticleNearFade);
  const { mesh, geo } = useMemo(() => {
    const material = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.lights, THREE.UniformsLib.fog, { map: { value: null }, uNearFade: { value: new THREE.Vector2() } }]),
      vertexShader: VERT,
      fragmentShader: FRAG,
      lights: true,
      fog: true,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.CustomBlending,
      blendEquation: THREE.AddEquation,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      blendEquationAlpha: THREE.AddEquation,
      blendSrcAlpha: THREE.OneFactor,
      blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    });
    return makePuffMesh(cap, material, true, true);
  }, [cap]);
  useEffect(
    () => () => {
      geo.dispose();
      (mesh.material as THREE.Material).dispose();
    },
    [geo, mesh],
  );
  (mesh.material as THREE.ShaderMaterial).uniforms.map!.value = puffAtlas();
  (mesh.material as THREE.ShaderMaterial).uniforms.uNearFade!.value.set(...(nearFade ?? [0, 0]));
  mesh.userData.states = states;
  mesh.renderOrder = renderOrder;
  geo.instanceCount = count;
  return count > 0 ? <primitive object={mesh} /> : null;
};

/** 火（烟尘计划.ts 的 fireBurst）：加色，同时进泛光层。renderOrder 默认 25（烟尘之后、光片之前） */
export const FirePuffs: React.FC<{ puffs: readonly Puff[]; sec: number; renderOrder?: number }> = ({ puffs, sec, renderOrder = 25 }) => {
  const states = useMemo(() => puffsAt(puffs, sec), [puffs, sec]);
  const count = states.length;
  const cap = capOf(puffs.length);
  // 画布给了 ParticleNearFade（古城借刀）就照它淡掉贴着镜头的团：一团烟正好飘到镜头跟前会糊满画面、把打斗盖住
  const nearFade = useContext(ParticleNearFade);
  const { mesh, geo } = useMemo(() => {
    const material = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { map: { value: null }, uGain: { value: 1 }, uNearFade: { value: new THREE.Vector2() } }]),
      vertexShader: VERT,
      fragmentShader: FIRE_FRAG,
      fog: true,
      transparent: true,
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
    });
    const built = makePuffMesh(cap, material, false, false);
    built.mesh.layers.enable(bloomLayer);
    return built;
  }, [cap]);
  useEffect(
    () => () => {
      geo.dispose();
      (mesh.material as THREE.Material).dispose();
    },
    [geo, mesh],
  );
  (mesh.material as THREE.ShaderMaterial).uniforms.map!.value = puffAtlas();
  (mesh.material as THREE.ShaderMaterial).uniforms.uNearFade!.value.set(...(nearFade ?? [0, 0]));
  mesh.userData.states = states;
  mesh.renderOrder = renderOrder;
  geo.instanceCount = count;
  return count > 0 ? <primitive object={mesh} /> : null;
};
