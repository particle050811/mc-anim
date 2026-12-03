// 次元斩甲的球 `JcSphereMeshes`（每层的半径、透明度见 次元斩状态.ts 的 jcSphereLayers）：照 JudgementCutRenderer 的 renderOverridedReverseLuminous——
// 补色（SA_COLORS.jcSubtract）× 透明度从画面上减掉（REVERSE_SUBTRACT，dst − src），不写深度、两面都减（球里那块减两遍，和游戏里一样是整块压暗）。
// 游戏里球边是硬的，这里按掠射角把边上 1/4 淡掉，边缘不起锯齿（「细腻」）。坐标：场景坐标。
import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { SA_COLORS } from './共用.ts';
import type { JcSphereLayer } from './次元斩状态.ts';

const VERT = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec3 vN;
varying vec3 vV;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalize(normalMatrix * normal);
  vV = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
  #include <logdepthbuf_vertex>
}`;
const FRAG = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uColor;
uniform float uAlpha;
varying vec3 vN;
varying vec3 vV;
void main() {
  #include <logdepthbuf_fragment>
  float edge = smoothstep(0.0, 0.35, abs(dot(normalize(vN), normalize(vV))));
  gl_FragColor = vec4(uColor * uAlpha * edge, 0.0);
}`;

const POOL = 8;
export const JcSphereMeshes: React.FC<{ layers: readonly JcSphereLayer[]; renderOrder?: number }> = ({ layers, renderOrder = 26 }) => {
  const built = useMemo(() => {
    const geo = new THREE.SphereGeometry(1, 64, 40);
    const meshes = Array.from({ length: POOL }, () => {
      const mat = new THREE.ShaderMaterial({
        uniforms: { uColor: { value: new THREE.Vector3(...SA_COLORS.jcSubtract) }, uAlpha: { value: 0 } },
        vertexShader: VERT,
        fragmentShader: FRAG,
        transparent: true,
        depthTest: true,
        depthWrite: false,
        toneMapped: false,
        fog: false,
        side: THREE.DoubleSide,
        blending: THREE.CustomBlending,
        blendEquation: THREE.ReverseSubtractEquation,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneFactor,
        blendEquationAlpha: THREE.AddEquation,
        blendSrcAlpha: THREE.ZeroFactor,
        blendDstAlpha: THREE.OneFactor,
      });
      const m = new THREE.Mesh(geo, mat);
      m.frustumCulled = false;
      return m;
    });
    return { geo, meshes };
  }, []);
  useEffect(
    () => () => {
      built.geo.dispose();
      for (const m of built.meshes) (m.material as THREE.Material).dispose();
    },
    [built],
  );
  return (
    <>
      {layers.slice(0, POOL).map((l, i) => {
        const m = built.meshes[i]!;
        m.position.set(...l.center);
        m.scale.setScalar(Math.max(1e-3, l.radius));
        m.renderOrder = renderOrder;
        (m.material as THREE.ShaderMaterial).uniforms.uAlpha!.value = l.alpha;
        return <primitive key={i} object={m} />;
      })}
    </>
  );
};
