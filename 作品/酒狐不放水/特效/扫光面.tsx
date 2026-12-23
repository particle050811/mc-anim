// 扫光面 `SweptLight`：一条发光的线动得快时扫过的那片面，当动态模糊用，放在场景坐标那层。结界收、甩、套回来都靠它看出快。
// 每片面由线的两头在过去一小段时间里走过的两串点撑起来，越旧越淡，最新的一头接在线上。只加光、不写深度，被人和地面挡得住。
// 贴着镜头的一截自己淡掉：镜头被罩进去时，线从镜头边上过，这片面会盖满整个画面。颜色是画面数值，不过色调映射、不吃雾。
import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import type { Rgb } from '@库/特效/命中火花状态.ts';

export type Sweep = {
  /** 线的两头各走过的点，从旧到新，个数一样 */
  a: readonly V3[];
  b: readonly V3[];
  /** 最新的那头多亮（0～1） */
  alpha: number;
};

const vertexShader = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute float glow;
varying float vGlow;
varying float vDepth;
varying float vHeight;
void main() {
  vec4 mvPosition = modelViewMatrix * vec4( position, 1.0 );
  vGlow = glow;
  vDepth = - mvPosition.z;
  vHeight = position.z;
  gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
}`;
const fragmentShader = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 tint;
uniform float floorAt;
uniform vec2 nearFade;
varying float vGlow;
varying float vDepth;
varying float vHeight;
void main() {
  #include <logdepthbuf_fragment>
  // 贴着地面渐渐没有：一刀切断的话，地上像鼓起一道红坎
  gl_FragColor = vec4( tint * vGlow * smoothstep( nearFade.x, nearFade.y, vDepth ) * smoothstep( 0.0, 1.8, vHeight - floorAt ), 0.0 );
}`;

/** ground 以下的不画；nearFade 离镜头几格开始淡、几格以外全亮 */
export const SweptLight: React.FC<{ items: readonly Sweep[]; color: Rgb; ground: number; nearFade?: readonly [number, number]; renderOrder?: number }> = ({ items, color, ground, nearFade = [1.5, 8], renderOrder = 23 }) => {
  const material = useMemo(() => new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms: { tint: { value: new THREE.Color() }, floorAt: { value: 0 }, nearFade: { value: new THREE.Vector2() } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, premultipliedAlpha: true }), []);
  const geometry = useMemo(() => {
    const g = new THREE.BufferGeometry(), at: number[] = [], glow: number[] = [], index: number[] = [];
    for (const { a, b, alpha } of items) {
      const from = at.length / 3, last = a.length - 1;
      a.forEach((p, k) => { const lit = alpha * (k / last) ** 2.2; at.push(...p, ...b[k]!); glow.push(lit, lit); });
      for (let k = 0; k < last; k++) { const o = from + 2 * k; index.push(o, o + 1, o + 2, o + 3, o + 2, o + 1); }
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
    g.setAttribute('glow', new THREE.Float32BufferAttribute(glow, 1));
    g.setIndex(index);
    return g;
  }, [items]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => () => material.dispose(), [material]);
  material.uniforms.tint!.value.setRGB(...color, THREE.LinearSRGBColorSpace);
  material.uniforms.floorAt!.value = ground;
  material.uniforms.nearFade!.value.set(...nearFade);
  return items.length ? <mesh geometry={geometry} material={material} frustumCulled={false} renderOrder={renderOrder} /> : null;
};
