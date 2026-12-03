// 裂纹贴花 `CrackDecals`：裂纹计划.ts 的一批裂纹，一个网格画完（场景坐标，放在和方块网格同一层的组里）。
// 每条裂纹是表面上一串窄四边形，每个顶点带「离受力点多远」和这张贴花的出生时刻、长的速度；片元里裂纹头没推到的地方丢掉，所以每帧只改一个 uniform。
// 一条裂纹横着分三层：中间四成多宽是黑缝；两边是一圈浅色的新茬（碎开的石头断面，受场景灯：夜视灯压暗时一起暗、动态光照得亮），
//   深板岩、幽匿块这种黑面上靠这圈浅边看出裂纹（主 Agent 12-03）；裂纹头推到哪儿，哪儿的黑缝先透一下热光（glow，cool 秒褪掉），一路亮着往外爬。
// 浅坑是一圈扇形，中心暗、边上透明。吃雾；贴在表面上往外挪 0.006 格再加多边形偏移，不和方块面抢深度。
import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { crackPoint, type CrackDecal } from './裂纹计划.ts';

export { crackDecal, crackPoint, type CrackDecal, type CrackInit } from './裂纹计划.ts';

const VERT = /* glsl */ `
#include <common>
#include <fog_pars_vertex>
#include <logdepthbuf_pars_vertex>
uniform float uSec;
attribute float aDist;
attribute float aBirth;
attribute float aSpeed;
attribute float aSide;
attribute vec4 aColor;
attribute vec4 aRim;
attribute vec4 aGlow;
attribute vec2 aGlowT;
attribute vec3 aNormal;
varying float vDist;
varying float vFront;
varying float vSide;
varying vec4 vColor;
varying vec4 vRim;
varying vec4 vGlow;
varying vec3 vNormal;
varying vec3 vViewPos;
void main() {
  vDist = aDist;
  vFront = (uSec - aBirth) * aSpeed;
  vSide = aSide;
  vColor = aColor;
  vRim = aRim;
  // 热光：裂纹头推到这一点的那一刻最亮，按 cool 秒褪到 residual 倍
  float age = uSec - (aBirth + aDist / max(1e-3, aSpeed));
  vGlow = vec4(aGlow.rgb, age < 0.0 ? 0.0 : aGlow.a * (aGlowT.y + (1.0 - aGlowT.y) * exp(-age / max(1e-3, aGlowT.x))));
  vNormal = normalize(normalMatrix * aNormal);
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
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
varying float vDist;
varying float vFront;
varying float vSide;
varying vec4 vColor;
varying vec4 vRim;
varying vec4 vGlow;
varying vec3 vNormal;
varying vec3 vViewPos;
void main() {
  #include <logdepthbuf_fragment>
  if (vFront < 0.0 || vDist > vFront) discard;
  float sd = abs(vSide);
  // 黑缝占中间六成、浅色新茬只是两边一道细边：原片的裂纹是一眼看过去黑的，新茬只负责在黑地上勾出轮廓
  float coreM = 1.0 - smoothstep(0.4, 0.6, sd);
  float rimM = (1.0 - coreM) * (1.0 - smoothstep(0.8, 1.0, sd));
  // 浅边受灯：环境光、半球光、方向光、点光源（同 烟尘团.tsx，循环体套一层花括号）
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
  vec3 rimCol = vRim.rgb * irr * RECIPROCAL_PI;
  float coreA = coreM * vColor.a;
  float rimA = rimM * vRim.a;
  float g = coreM * vGlow.a;
  vec3 col = coreM > 0.5 ? mix(vColor.rgb, vGlow.rgb, min(1.0, g)) : rimCol;
  float alpha = max(max(coreA, rimA), g);
  if (alpha < 0.004) discard;
  gl_FragColor = vec4(col, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

const s2l = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const LIFT = 0.006;

const buildGeometry = (decals: readonly CrackDecal[]) => {
  const pos: number[] = [], dist: number[] = [], birth: number[] = [], speed: number[] = [], side: number[] = [], color: number[] = [], rim: number[] = [], glow: number[] = [], glowT: number[] = [], nor: number[] = [], index: number[] = [];
  const push = (c: CrackDecal, x: number, y: number, d: number, s: number, rgb: readonly number[], a: number, lit = true) => {
    const p = crackPoint(c, x, y);
    pos.push(p[0] + c.normal[0] * LIFT, p[1] + c.normal[1] * LIFT, p[2] + c.normal[2] * LIFT);
    dist.push(d);
    birth.push(c.sec);
    speed.push(c.growSpeed);
    side.push(s);
    color.push(rgb[0]!, rgb[1]!, rgb[2]!, a);
    const g = lit ? c.glow : null;
    glow.push(g ? s2l(g.color[0]) : 0, g ? s2l(g.color[1]) : 0, g ? s2l(g.color[2]) : 0, g ? g.strength : 0);
    glowT.push(g ? g.cool : 1, g ? g.residual : 0);
    rim.push(s2l(c.rimColor[0]), s2l(c.rimColor[1]), s2l(c.rimColor[2]), lit ? c.rim : 0);
    nor.push(c.normal[0], c.normal[1], c.normal[2]);
    return pos.length / 3 - 1;
  };
  for (const c of decals) {
    const rgb = c.color.map(s2l);
    if (c.dent) {
      // 浅坑：中心一点 + 一圈 24 个，中心暗、边上透明
      const center = push(c, 0, 0, 0, 0, [0, 0, 0], c.dent.alpha, false);
      const ring: number[] = [];
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        ring.push(push(c, Math.cos(a) * c.dent.radius, Math.sin(a) * c.dent.radius, 0, 0, [0, 0, 0], 0, false));
      }
      for (let i = 0; i < 24; i++) index.push(center, ring[i]!, ring[(i + 1) % 24]!);
    }
    for (const st of c.strips) {
      const n = st.pts.length;
      const left: number[] = [], right: number[] = [];
      for (let i = 0; i < n; i++) {
        const [x, y] = st.pts[i]!;
        const prev = st.pts[Math.max(0, i - 1)]!, next = st.pts[Math.min(n - 1, i + 1)]!;
        let tx = next[0] - prev[0], ty = next[1] - prev[1];
        const tl = Math.hypot(tx, ty) || 1;
        tx /= tl;
        ty /= tl;
        // 宽多算一倍给边上的软边（片元按 |side| 0.5～1 淡掉）
        const hw = st.widths[i]!;
        left.push(push(c, x - ty * hw, y + tx * hw, st.dists[i]!, 1, rgb, c.alpha));
        right.push(push(c, x + ty * hw, y - tx * hw, st.dists[i]!, -1, rgb, c.alpha));
      }
      for (let i = 0; i + 1 < n; i++) index.push(left[i]!, right[i]!, right[i + 1]!, left[i]!, right[i + 1]!, left[i + 1]!);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aDist', new THREE.Float32BufferAttribute(dist, 1));
  g.setAttribute('aBirth', new THREE.Float32BufferAttribute(birth, 1));
  g.setAttribute('aSpeed', new THREE.Float32BufferAttribute(speed, 1));
  g.setAttribute('aSide', new THREE.Float32BufferAttribute(side, 1));
  g.setAttribute('aColor', new THREE.Float32BufferAttribute(color, 4));
  g.setAttribute('aGlow', new THREE.Float32BufferAttribute(glow, 4));
  g.setAttribute('aGlowT', new THREE.Float32BufferAttribute(glowT, 2));
  g.setAttribute('aRim', new THREE.Float32BufferAttribute(rim, 4));
  g.setAttribute('aNormal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(index);
  g.computeBoundingSphere();
  return g;
};

/** decals：裂纹贴花（同一个数组对象各帧只建一次网格）；sec：和贴花出生时刻同一个钟 */
export const CrackDecals: React.FC<{ decals: readonly CrackDecal[]; sec: number }> = ({ decals, sec }) => {
  const mesh = useMemo(() => {
    const material = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.lights, THREE.UniformsLib.fog, { uSec: { value: 0 } }]),
      vertexShader: VERT,
      fragmentShader: FRAG,
      lights: true,
      fog: true,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -8,
    });
    const m = new THREE.Mesh(buildGeometry(decals), material);
    m.renderOrder = 5;
    return m;
  }, [decals]);
  useEffect(
    () => () => {
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
    },
    [mesh],
  );
  (mesh.material as THREE.ShaderMaterial).uniforms.uSec!.value = sec;
  const any = decals.some((c) => sec >= c.sec - 1e-6);
  return any ? <primitive object={mesh} /> : null;
};
