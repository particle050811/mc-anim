// 次元斩甲的球 `JcSphereMeshes`（每层的半径、透明度见 次元斩状态.ts 的 jcSphereLayers）：
// - subtract（默认，照 JudgementCutRenderer 的 renderOverridedReverseLuminous）：补色（SA_COLORS.jcSubtract）× 透明度从画面上减掉（REVERSE_SUBTRACT，dst − src），
//   不写深度、两面都减（球里那块减两遍，和游戏里一样是整块压暗）；边缘按掠射角柔化防锯齿。
// - rim / pulse（仅开启 rimContrast 的甲版生效）：加色亮银蓝菲涅尔高对比外轮廓壳与 3 圈细边脉冲波（FrontSide 边缘锐利发亮、球心近零透明不糊白），让暗蓝球在古城暗青底子下清晰跳脱。坐标：场景坐标。
import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { SA_COLORS } from './共用.ts';
import type { JcSphereLayer } from './次元斩状态.ts';

const VERT = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec3 vN;
varying vec3 vV;
varying vec3 vLocal;
void main() {
  vLocal = position;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalize(normalMatrix * normal);
  vV = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
  #include <logdepthbuf_vertex>
}`;
const FRAG_SUBTRACT = /* glsl */ `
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
// 外轮廓壳（rim）与脉冲波（pulse）共用加色菲涅尔着色器：uPower 越大亮边越细锐，球心 ndv≈1 处归零不糊白
const FRAG_RIM = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uRimColor;
uniform vec3 uBodyColor;
uniform float uAlpha;
uniform float uPhase;
uniform float uPower;
uniform float uGlowGain;
uniform float uArcMix;
varying vec3 vN;
varying vec3 vV;
varying vec3 vLocal;
void main() {
  #include <logdepthbuf_fragment>
  float ndv = abs(dot(normalize(vN), normalize(vV)));
  float fresnel = pow(max(0.0, 1.0 - ndv), uPower);
  float soft = pow(max(0.0, 1.0 - ndv), max(1.5, uPower * 0.62)) * 0.18;
  float arcWave = sin(vLocal.y * 21.0 + uPhase * 11.0) * cos(vLocal.x * 17.0 - vLocal.z * 19.0 - uPhase * 8.5);
  float arc = 1.0 + uArcMix * arcWave;
  vec3 col = mix(uBodyColor, uRimColor, smoothstep(0.22, 0.8, fresnel));
  float energy = (fresnel * uGlowGain + soft) * arc * uAlpha;
  gl_FragColor = vec4(col * energy, 0.0);
}`;

const SUB_POOL = 8;
const ADD_POOL = 6;
export const JcSphereMeshes: React.FC<{ layers: readonly JcSphereLayer[]; renderOrder?: number }> = ({ layers, renderOrder = 26 }) => {
  const built = useMemo(() => {
    const geo = new THREE.SphereGeometry(1, 64, 40);
    const makeSub = () => {
      const mat = new THREE.ShaderMaterial({
        uniforms: { uColor: { value: new THREE.Vector3(...SA_COLORS.jcSubtract) }, uAlpha: { value: 0 } },
        vertexShader: VERT,
        fragmentShader: FRAG_SUBTRACT,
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
    };
    const makeAdd = () => {
      const mat = new THREE.ShaderMaterial({
        uniforms: {
          uRimColor: { value: new THREE.Vector3(...SA_COLORS.rim) },
          uBodyColor: { value: new THREE.Vector3(...SA_COLORS.body) },
          uAlpha: { value: 0 },
          uPhase: { value: 0 },
          uPower: { value: 2.9 },
          uGlowGain: { value: 1.25 },
          uArcMix: { value: 0.16 },
        },
        vertexShader: VERT,
        fragmentShader: FRAG_RIM,
        transparent: true,
        depthTest: true,
        depthWrite: false,
        toneMapped: false,
        fog: false,
        side: THREE.FrontSide,
        blending: THREE.CustomBlending,
        blendEquation: THREE.AddEquation,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneFactor,
        blendEquationAlpha: THREE.AddEquation,
        blendSrcAlpha: THREE.ZeroFactor,
        blendDstAlpha: THREE.OneFactor,
      });
      const m = new THREE.Mesh(geo, mat);
      m.frustumCulled = false;
      return m;
    };
    return {
      geo,
      subMeshes: Array.from({ length: SUB_POOL }, makeSub),
      addMeshes: Array.from({ length: ADD_POOL }, makeAdd),
    };
  }, []);
  useEffect(
    () => () => {
      built.geo.dispose();
      for (const m of built.subMeshes) (m.material as THREE.Material).dispose();
      for (const m of built.addMeshes) (m.material as THREE.Material).dispose();
    },
    [built],
  );
  const subLayers = layers.filter((l) => (l.kind ?? 'subtract') === 'subtract').slice(0, SUB_POOL);
  const addLayers = layers.filter((l) => l.kind === 'rim' || l.kind === 'pulse').slice(0, ADD_POOL);
  return (
    <>
      {subLayers.map((l, i) => {
        const m = built.subMeshes[i]!;
        m.position.set(...l.center);
        m.scale.setScalar(Math.max(1e-3, l.radius));
        m.renderOrder = renderOrder;
        (m.material as THREE.ShaderMaterial).uniforms.uAlpha!.value = l.alpha;
        return <primitive key={`s${i}`} object={m} />;
      })}
      {addLayers.map((l, i) => {
        const m = built.addMeshes[i]!;
        const isPulse = l.kind === 'pulse';
        m.position.set(...l.center);
        m.scale.setScalar(Math.max(1e-3, l.radius));
        m.renderOrder = renderOrder + 1;
        const u = (m.material as THREE.ShaderMaterial).uniforms;
        u.uAlpha!.value = l.alpha;
        u.uPhase!.value = l.phase ?? 0;
        u.uPower!.value = isPulse ? 4.2 : 2.9;
        u.uGlowGain!.value = isPulse ? 1.05 : 1.3;
        u.uArcMix!.value = isPulse ? 0.08 : 0.16;
        return <primitive key={`a${i}`} object={m} />;
      })}
    </>
  );
};
