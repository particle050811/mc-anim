// 幻影剑的画 `SummonedSwordMeshes`（每把剑这一刻的样子见 幻影剑状态.ts 的 swordStates）：拔刀剑 ss.obj 的 ss 组，缩放 0.0075，剑尖沿模型 +Z（指向 dir），绕剑身转 roll。
// 一个实例化网格画全部剑。照 SummonedSwordRenderer：贴图纯白乘刀色、加在画面上（Luminous：SRC_ALPHA, ONE），不写深度、两面画、不吃雾；
// 只画一层平色在古城黑底上发闷，这里剑身是透的深蓝（模组默认剑色 0x3333FF），按掠射角把轮廓提亮成天蓝、最边上发白（菲涅耳），像一把光凝成的剑。
// 两面都画、加色：闭合的剑身每个像素前后两面各加一次，所以每面只给一半；再亮剑身就加成一根白针（12-03 望远看过）。泛光同一份实例在 bloomLayer 再画一遍（× 0.3）。
import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { objGeometry, type ObjModel } from '../../../engine/model/OBJ网格.tsx';
import raw from 'asset:模型/特效/拔刀剑剑技/幻影剑';
import { bloomLayer } from '../夜幕刀光/共用.tsx';
import { SA_COLORS } from './共用.ts';
import type { SwordState } from './幻影剑状态.ts';

const MODEL = raw as unknown as ObjModel;
const SCALE = 0.0075;
let geoCache: THREE.BufferGeometry | null = null;
const swordGeometry = () => (geoCache ??= objGeometry(MODEL.groups.ss!, new THREE.Matrix4().makeScale(SCALE, SCALE, SCALE)));

const VERT = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute float iAlpha;
varying vec3 vN;
varying vec3 vV;
varying float vA;
void main() {
  vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  vN = normalize(normalMatrix * mat3(instanceMatrix) * normal);
  vV = normalize(-mv.xyz);
  vA = iAlpha;
  gl_Position = projectionMatrix * mv;
  #include <logdepthbuf_vertex>
}`;
const FRAG = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uColor;
uniform vec3 uDeep;
uniform float uGain;
varying vec3 vN;
varying vec3 vV;
varying float vA;
void main() {
  #include <logdepthbuf_fragment>
  float fres = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.0);
  vec3 c = uDeep * 0.16 + uColor * 0.45 * fres + vec3(1.0) * pow(fres, 4.0) * 0.15;
  c *= vA * uGain;
  if (max(c.r, max(c.g, c.b)) < 0.002) discard;
  gl_FragColor = vec4(c, 0.0);
}`;

const makeMaterial = (gain: number) =>
  new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Vector3(...SA_COLORS.body) }, uDeep: { value: new THREE.Vector3(...SA_COLORS.deep) }, uGain: { value: gain } },
    vertexShader: VERT,
    fragmentShader: FRAG,
    transparent: true,
    depthTest: true,
    depthWrite: false,
    toneMapped: false,
    fog: false,
    side: THREE.DoubleSide,
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
    blendEquationAlpha: THREE.AddEquation,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
  });

const zAxis = new THREE.Vector3(0, 0, 1);
const tmpQ = new THREE.Quaternion();
const rollQ = new THREE.Quaternion();
const tmpM = new THREE.Matrix4();
const tmpV = new THREE.Vector3();
const tmpS = new THREE.Vector3();

export const SummonedSwordMeshes: React.FC<{ swords: readonly SwordState[]; renderOrder?: number }> = ({ swords, renderOrder = 29 }) => {
  const count = swords.length;
  const cap = Math.max(8, 2 ** Math.ceil(Math.log2(Math.max(1, count))));
  const built = useMemo(() => {
    const geo = swordGeometry().clone();
    geo.setAttribute('iAlpha', new THREE.InstancedBufferAttribute(new Float32Array(cap), 1));
    const meshes = [makeMaterial(1), makeMaterial(0.3)].map((mat, i) => {
      const m = new THREE.InstancedMesh(geo, mat, cap);
      m.frustumCulled = false;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      if (i === 1) m.layers.set(bloomLayer);
      return m;
    });
    return { geo, meshes };
  }, [cap]);
  useEffect(
    () => () => {
      built.geo.dispose();
      for (const m of built.meshes) (m.material as THREE.Material).dispose();
    },
    [built],
  );
  const alpha = built.geo.getAttribute('iAlpha') as THREE.InstancedBufferAttribute;
  swords.forEach((s, i) => {
    tmpQ.setFromUnitVectors(zAxis, tmpV.set(...s.dir).normalize());
    rollQ.setFromAxisAngle(zAxis, (s.roll * Math.PI) / 180);
    tmpQ.multiply(rollQ);
    tmpM.compose(tmpV.set(...s.at), tmpQ, tmpS.setScalar(s.scale));
    for (const m of built.meshes) m.setMatrixAt(i, tmpM);
    alpha.setX(i, s.alpha);
  });
  alpha.needsUpdate = true;
  for (const m of built.meshes) {
    m.count = count;
    m.instanceMatrix.needsUpdate = true;
    m.renderOrder = renderOrder;
  }
  if (count === 0) return null;
  return (
    <>
      {built.meshes.map((m, i) => (
        <primitive key={i} object={m} />
      ))}
    </>
  );
};
