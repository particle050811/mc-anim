// 裂纹贴花 `CrackDecals`：裂纹计划.ts 的一批裂纹，一个网格画完（场景坐标，放在和方块网格同一层的组里）。
// 每条裂纹是表面上一串窄四边形，每个顶点带「离受力点多远」和这张贴花的出生时刻、长的速度；片元里裂纹头没推到的地方丢掉，所以每帧只改一个 uniform。
// 浅坑是一圈扇形，中心暗、边上透明。不受灯（裂缝是黑的），吃雾；贴在表面上往外挪 0.006 格再加多边形偏移，不和方块面抢深度。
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
varying float vDist;
varying float vFront;
varying float vSide;
varying vec4 vColor;
void main() {
  vDist = aDist;
  vFront = (uSec - aBirth) * aSpeed;
  vSide = aSide;
  vColor = aColor;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
  #include <fog_vertex>
}`;
const FRAG = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
varying float vDist;
varying float vFront;
varying float vSide;
varying vec4 vColor;
void main() {
  #include <logdepthbuf_fragment>
  if (vFront < 0.0 || vDist > vFront) discard;
  float a = vColor.a * (1.0 - smoothstep(0.5, 1.0, abs(vSide)));
  if (a < 0.004) discard;
  gl_FragColor = vec4(vColor.rgb, a);
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

const s2l = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const LIFT = 0.006;

const buildGeometry = (decals: readonly CrackDecal[]) => {
  const pos: number[] = [], dist: number[] = [], birth: number[] = [], speed: number[] = [], side: number[] = [], color: number[] = [], index: number[] = [];
  const push = (c: CrackDecal, x: number, y: number, d: number, s: number, rgb: readonly number[], a: number) => {
    const p = crackPoint(c, x, y);
    pos.push(p[0] + c.normal[0] * LIFT, p[1] + c.normal[1] * LIFT, p[2] + c.normal[2] * LIFT);
    dist.push(d);
    birth.push(c.sec);
    speed.push(c.growSpeed);
    side.push(s);
    color.push(rgb[0]!, rgb[1]!, rgb[2]!, a);
    return pos.length / 3 - 1;
  };
  for (const c of decals) {
    const rgb = c.color.map(s2l);
    if (c.dent) {
      // 浅坑：中心一点 + 一圈 24 个，中心暗、边上透明
      const center = push(c, 0, 0, 0, 0, [0, 0, 0], c.dent.alpha);
      const ring: number[] = [];
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        ring.push(push(c, Math.cos(a) * c.dent.radius, Math.sin(a) * c.dent.radius, 0, 0, [0, 0, 0], 0));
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
  g.setIndex(index);
  g.computeBoundingSphere();
  return g;
};

/** decals：裂纹贴花（同一个数组对象各帧只建一次网格）；sec：和贴花出生时刻同一个钟 */
export const CrackDecals: React.FC<{ decals: readonly CrackDecal[]; sec: number }> = ({ decals, sec }) => {
  const mesh = useMemo(() => {
    const material = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uSec: { value: 0 } }]),
      vertexShader: VERT,
      fragmentShader: FRAG,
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
