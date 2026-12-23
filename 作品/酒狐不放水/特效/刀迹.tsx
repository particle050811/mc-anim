// 带颜色的刀迹：刀扫过的面，靠刀尖那边亮、往刀根和往后褪掉，外沿一道近白的亮边。形状取自 库/特效/夜幕刀光 的 trailEdges（真实刀位连成的面）。
// 库里的 BladeTrail 颜色写死灰、靠泛光；这部片双刀一紫一蓝，要各画各的颜色，所以另写材质。
import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { trailEdges, type BladePos } from '@库/特效/夜幕刀光/刀光拖尾.tsx';

const material = () =>
  new THREE.ShaderMaterial({
    uniforms: { tint: { value: new THREE.Color('#ffffff') }, gain: { value: 1 } },
    vertexShader: `#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec2 aUv; varying vec2 vUv;
void main() { vUv = aUv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
#include <logdepthbuf_vertex>
}`,
    // u 沿时间（1 = 刀现在的位置），v 沿刀身（0 = 刀尖、1 = 刀根）
    fragmentShader: `#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 tint; uniform float gain; varying vec2 vUv;
void main() {
#include <logdepthbuf_fragment>
  float age = pow(vUv.x, 1.6), body = age * pow(1.0 - vUv.y, 1.5), edge = age * smoothstep(0.16, 0.0, vUv.y);
  vec3 c = tint * body * 1.15 + mix(tint, vec3(1.0), 0.75) * edge * 1.25;
  gl_FragColor = vec4(c * gain, 1.0);
}`,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false,
  });

export const ColorTrail: React.FC<{ bladeAt: (sec: number) => BladePos; from: number; to: number; sec: number; color: string; visibleSec?: number; fadeSec?: number; gain?: number }> = ({ bladeAt, from, to, sec, color, visibleSec = 0.13, fadeSec = 0.14, gain = 1 }) => {
  const mesh = useMemo(() => {
    const m = new THREE.Mesh(new THREE.BufferGeometry(), material());
    m.frustumCulled = false;
    m.renderOrder = 22;
    return m;
  }, []);
  useEffect(() => () => (mesh.material as THREE.Material).dispose(), [mesh]);
  const trail = trailEdges(bladeAt, from, to, sec, visibleSec, fadeSec);
  const geometry = useMemo(() => {
    if (!trail) return null;
    const pos: number[] = [], uv: number[] = [], index: number[] = [];
    trail.edges.forEach((e, i) => {
      pos.push(...e.root, ...e.tip);
      uv.push(e.u, 1, e.u, 0);
      if (i) index.push(2 * i - 2, 2 * i - 1, 2 * i + 1, 2 * i - 2, 2 * i + 1, 2 * i);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aUv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(index);
    return g;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sec, from, to]);
  useEffect(() => () => geometry?.dispose(), [geometry]);
  if (!geometry || !trail) return null;
  mesh.geometry = geometry;
  const u = (mesh.material as THREE.ShaderMaterial).uniforms;
  (u.tint!.value as THREE.Color).setStyle(color, THREE.LinearSRGBColorSpace);
  u.gain!.value = trail.fading * gain;
  return <primitive object={mesh} />;
};
