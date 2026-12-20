// 光体的探针图：工人算好的一层光照级场（光体.ts 的 levelField，每格 rgb = 来光色 × 级、a = 是不是探针）抄进一张半精度、线性过滤的图（W × H·D 平铺，光体着色.ts 取）。
// 用显卡画一遍来抄，不在 JS 里转半精度：转法由显卡定，和一直以来的画面一样。
import * as THREE from 'three';
import type { LightWindow } from './光体.ts';

const vertex = /* glsl */ `
in vec3 position;
void main() { gl_Position = vec4( position.xy, 0.0, 1.0 ); }`;

const copyFragment = /* glsl */ `
precision highp float;
uniform sampler2D fieldTex;
out vec4 outS;
void main() {
  outS = texelFetch( fieldTex, ivec2( gl_FragCoord.xy ), 0 );
}`;

/** 探针图（半精度、线性过滤），W × H·D */
export const probeTarget = (w: LightWindow) => {
  const rt = new THREE.WebGLRenderTarget(w.W, w.H * w.D, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false });
  rt.texture.wrapS = rt.texture.wrapT = THREE.ClampToEdgeWrapping;
  return rt;
};

const quad = (() => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  return g;
})();
const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

const copyMaterial = new THREE.RawShaderMaterial({
  glslVersion: THREE.GLSL3,
  vertexShader: vertex,
  fragmentShader: copyFragment,
  depthTest: false,
  depthWrite: false,
  uniforms: { fieldTex: { value: null as THREE.DataTexture | null } },
});
const copyScene = (() => {
  const s = new THREE.Scene();
  const m = new THREE.Mesh(quad, copyMaterial);
  m.frustumCulled = false;
  s.add(m);
  return s;
})();

/** 一层的级场抄进 target */
export const writeProbes = (gl: THREE.WebGLRenderer, recv: LightWindow, field: Float32Array, target: THREE.WebGLRenderTarget) => {
  const fieldTex = new THREE.DataTexture(field, recv.W, recv.H * recv.D, THREE.RGBAFormat, THREE.FloatType);
  fieldTex.minFilter = fieldTex.magFilter = THREE.NearestFilter;
  fieldTex.generateMipmaps = false;
  fieldTex.needsUpdate = true;
  copyMaterial.uniforms.fieldTex!.value = fieldTex;
  const prevTarget = gl.getRenderTarget();
  try {
    gl.setRenderTarget(target);
    gl.render(copyScene, camera);
  } finally {
    gl.setRenderTarget(prevTarget);
    copyMaterial.uniforms.fieldTex!.value = null;
    fieldTex.dispose();
  }
};
