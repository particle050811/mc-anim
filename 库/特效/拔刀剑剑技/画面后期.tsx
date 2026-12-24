// 次元斩乙的画面后期 `SpaceShatter`（状态见 次元斩状态.ts 的 jcShatterAt）：屏幕空间里把球那块画面裂成碎片——照夜幕 SpaceBroken（space_broken.fsh：每块碎片各自缩放、偏移，
// 亮度 × (1.05 + 0.1·r)），碎片按球心投到屏幕上的圆里取泰森多边形（一个圆里五六块），每块按自己的种子往外推、转一点、明暗不一，缝里一道白青的亮线；
// 散开时碎片推得更远、淡掉，露出原来的画面。反色：黑白高反差翻过来（原片 11:26.1 最重那一下：亮的变黑、暗的变白）。
// 挂法：ThreeCanvas 里任意处（只用 useFrame），在泛光（2）、冲击扭曲（2.5）都画完、拷回画布以后（2.8）拷一份画布再画回去；没有碎裂、反色的帧什么都不做。
// 给了 cuts 就换一种裂法：几道直线横穿画面，线和线围出来的一块块各自错开一点、明暗不一，散的时候有先有后地缩没；spare 那个人整个不碎。
// 坐标：场景坐标（Z 朝上），按根节点绕 X 转 −90°（AncientCity4xCanvas、ZUp 都是）换到 three。
import { useFrame } from '@react-three/fiber';
import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { V3 } from '../../../engine/core/坐标.ts';
import { sceneToThree } from '../../../engine/core/three换算.ts';
import { SA_COLORS } from './共用.ts';
import type { JcShatter, ShatterCuts } from './次元斩状态.ts';

const VS = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const FS = /* glsl */ `
uniform sampler2D tScreen;
uniform vec2 uSize;
uniform vec3 uCircle;
uniform float uCrack;
uniform float uOpen;
uniform float uInvert;
uniform float uSeed;
uniform vec3 uRim;
varying vec2 vUv;
vec2 hash2(vec2 p) {
  p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
  return fract(sin(p + uSeed) * 43758.5453);
}
void main() {
  vec2 px = vUv * uSize;
  vec3 col = texture2D(tScreen, vUv).rgb;
  float pxScale = uSize.y / 720.0;
  if (uCrack > 0.0 && uCircle.z > 1.0) {
    vec2 q = (px - uCircle.xy) / uCircle.z;
    if (length(q) < 1.6) {
      const float CELL = 0.42;
      vec2 g = q / CELL;
      vec2 ig = floor(g);
      vec2 fg = fract(g);
      float d1 = 8.0, d2 = 8.0;
      vec2 c1 = vec2(0.0), id1 = vec2(0.0);
      for (int y = -1; y <= 1; y++)
        for (int x = -1; x <= 1; x++) {
          vec2 o = vec2(float(x), float(y));
          vec2 pt = o + 0.15 + 0.7 * hash2(ig + o);
          vec2 dv = pt - fg;
          float d = dot(dv, dv);
          if (d < d1) { d2 = d1; d1 = d; c1 = (ig + pt) * CELL; id1 = ig + o; }
          else if (d < d2) { d2 = d; }
        }
      if (length(c1) < 1.0) {
        vec2 h = hash2(id1 * 1.7 + 3.1);
        float edgePx = (sqrt(d2) - sqrt(d1)) * CELL * uCircle.z;
        vec2 outward = length(c1) > 1e-3 ? normalize(c1) : vec2(0.0, 1.0);
        float push = uOpen * (0.35 + 0.65 * h.x);
        vec2 offPx = (outward * push + (h - 0.5) * 0.05 * uCrack) * uCircle.z;
        float rot = (h.y - 0.5) * (0.06 * uCrack + 0.5 * uOpen);
        vec2 sc = uCircle.xy + c1 * uCircle.z;
        vec2 rel = px - sc - offPx;
        float cs = cos(-rot), sn = sin(-rot);
        vec2 src = sc + vec2(cs * rel.x - sn * rel.y, sn * rel.x + cs * rel.y) * (1.0 - 0.04 * h.y * uCrack);
        vec3 shard = texture2D(tScreen, clamp(src / uSize, vec2(0.0), vec2(1.0))).rgb * (1.05 + 0.1 * h.x) * (0.8 + 0.4 * h.y);
        float keep = 1.0 - smoothstep(0.45, 1.0, uOpen);
        vec3 voidCol = col * 0.35 + vec3(0.0, 0.01, 0.03);
        vec3 inner = mix(voidCol, shard, 1.0 - 0.6 * smoothstep(0.1, 0.6, uOpen));
        col = mix(col, inner, keep * uCrack);
        float w = (1.2 + 2.0 * uOpen) * pxScale;
        float crackLine = (1.0 - smoothstep(0.0, w, edgePx)) * uCrack * keep;
        float crackGlow = exp(-edgePx / (7.0 * pxScale)) * 0.45 * uCrack * keep;
        col += uRim * (crackLine * 1.3 + crackGlow);
      }
    }
  }
  if (uInvert > 0.0) {
    float l = dot(col, vec3(0.299, 0.587, 0.114));
    vec3 bw = vec3(1.0 - smoothstep(0.16, 0.24, l));
    col = mix(col, bw, uInvert);
  }
  gl_FragColor = vec4(col, 1.0);
}`;

/** 照直线裂。画面上的点按半个画面高算 1，中间是原点；px 是 1080P 的一个像素 */
const CUT_FS = /* glsl */ `
uniform sampler2D tScreen;
uniform vec2 uSize;
uniform vec3 uCuts[16];
uniform int uCutCount;
uniform vec4 uSpare;
uniform float uSpareRadius;
uniform float uCrack;
uniform float uOpen;
uniform float uSeed;
uniform vec3 uRim;
varying vec2 vUv;
vec2 hash2(vec2 p) {
  p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
  return fract(sin(p + uSeed) * 43758.5453);
}
void main() {
  const float px = 2.0 / 1080.0;
  float unit = 0.5 * uSize.y;
  vec2 p = (vUv - 0.5) * uSize / unit;
  vec3 col = texture2D(tScreen, vUv).rgb;
  float edge = 10.0;
  vec2 key = vec2(0.0);
  for (int i = 0; i < 16; i++) {
    if (i >= uCutCount) break;
    float s = dot(p, uCuts[i].xy) - uCuts[i].z;
    edge = min(edge, abs(s));
    key += step(0.0, s) * hash2(vec2(float(i) * 3.7 + 1.0, float(i) * 1.9 + 5.0));
  }
  vec2 h = hash2(key * 17.0 + 3.1);
  float spare = 1.0;
  if (uSpareRadius > 0.0) {
    vec2 ba = uSpare.zw - uSpare.xy, pa = p - uSpare.xy;
    float along = clamp(dot(pa, ba) / max(1e-6, dot(ba, ba)), 0.0, 1.0);
    spare = smoothstep(0.0, 0.08, length(pa - ba * along) - uSpareRadius);
  }
  float go = clamp((uOpen - 0.5 * h.x) / 0.5, 0.0, 1.0);
  vec2 off = (h - 0.5) * (0.14 * uCrack + 0.3 * go) * spare;
  vec3 shard = texture2D(tScreen, clamp((p - off) * unit / uSize + 0.5, vec2(0.0), vec2(1.0))).rgb * mix(1.0, 0.45 + 0.75 * h.y, uCrack) + uRim * 0.09 * smoothstep(0.45, 1.0, h.x) * uCrack;
  float gap = 1.5 * px * uCrack + 0.08 * go * (0.4 + h.y);
  float keep = uCrack * spare * (1.0 - smoothstep(0.2, 1.0, go));
  col = mix(col, mix(col * 0.55, shard, smoothstep(gap, gap + 1.5 * px, edge)), keep);
  float near = abs(edge - gap);
  col += uRim * ((1.0 - smoothstep(0.0, 1.6 * px, near)) * 0.9 + exp(-near / (7.0 * px)) * 0.22) * keep;
  gl_FragColor = vec4(col, 1.0);
}`;

const view = new THREE.Vector3();
const clip = new THREE.Vector4();
/** 场景里一点落在画面哪儿（半个画面高算 1）；在镜头背后就没有 */
const onFrame = (p: V3, camera: THREE.Camera, aspect: number): THREE.Vector2 | null => {
  view.copy(sceneToThree(p)).applyMatrix4(camera.matrixWorldInverse);
  if (-view.z < 0.05) return null;
  clip.set(view.x, view.y, view.z, 1).applyMatrix4(camera.projectionMatrix);
  return new THREE.Vector2((clip.x / clip.w) * aspect, clip.y / clip.w);
};
const setCuts = (u: Record<string, THREE.IUniform>, { lines, spare }: ShatterCuts, camera: THREE.Camera, aspect: number) => {
  const slots = u.uCuts!.value as THREE.Vector3[];
  let n = 0;
  for (const [p, q] of lines) {
    const a = onFrame(p, camera, aspect), b = onFrame(q, camera, aspect);
    if (!a || !b || n >= slots.length || a.distanceTo(b) < 1e-4) continue;
    const d = b.sub(a).normalize();
    slots[n++]!.set(-d.y, d.x, a.y * d.x - a.x * d.y);
  }
  u.uCutCount!.value = n;
  const feet = spare && onFrame(spare.feet, camera, aspect), head = spare && onFrame(spare.head, camera, aspect);
  if (feet) view.copy(sceneToThree(spare.feet)).applyMatrix4(camera.matrixWorldInverse);
  u.uSpareRadius!.value = spare && feet && head ? (spare.radius * camera.projectionMatrix.elements[5]!) / -view.z : 0;
  if (feet && head) (u.uSpare!.value as THREE.Vector4).set(feet.x, feet.y, head.x, head.y);
};

export const SpaceShatter: React.FC<{ shatter: JcShatter | null }> = ({ shatter }) => {
  const ref = useRef(shatter);
  ref.current = shatter;
  const parts = useMemo(() => {
    const material = new THREE.ShaderMaterial({
      vertexShader: VS,
      fragmentShader: FS,
      uniforms: {
        tScreen: { value: null },
        uSize: { value: new THREE.Vector2(1, 1) },
        uCircle: { value: new THREE.Vector3() },
        uCrack: { value: 0 },
        uOpen: { value: 0 },
        uInvert: { value: 0 },
        uSeed: { value: 0 },
        uRim: { value: new THREE.Vector3(...SA_COLORS.rim) },
      },
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
      blending: THREE.NoBlending,
    });
    const cutMaterial = new THREE.ShaderMaterial({
      vertexShader: VS,
      fragmentShader: CUT_FS,
      uniforms: {
        tScreen: { value: null },
        uSize: { value: new THREE.Vector2(1, 1) },
        uCuts: { value: Array.from({ length: 16 }, () => new THREE.Vector3()) },
        uCutCount: { value: 0 },
        uSpare: { value: new THREE.Vector4() },
        uSpareRadius: { value: 0 },
        uCrack: { value: 0 },
        uOpen: { value: 0 },
        uSeed: { value: 0 },
        uRim: { value: new THREE.Vector3(...SA_COLORS.rim) },
      },
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
      blending: THREE.NoBlending,
    });
    const quad = new THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>(new THREE.PlaneGeometry(2, 2), material);
    quad.frustumCulled = false;
    const quadScene = new THREE.Scene();
    quadScene.add(quad);
    return { material, cutMaterial, quad, quadScene, camera: new THREE.OrthographicCamera(), screen: new THREE.FramebufferTexture(1, 1), bufSize: new THREE.Vector2() };
  }, []);
  useEffect(
    () => () => {
      parts.material.dispose();
      parts.cutMaterial.dispose();
      parts.quad.geometry.dispose();
      parts.screen.dispose();
    },
    [parts],
  );
  useFrame(({ gl, camera }) => {
    const s = ref.current;
    if (!s || (s.crack <= 0 && s.invert <= 0)) return;
    gl.getDrawingBufferSize(parts.bufSize);
    const width = Math.max(1, Math.floor(parts.bufSize.x));
    const height = Math.max(1, Math.floor(parts.bufSize.y));
    // 球心、半径投到屏幕（像素）
    view.copy(sceneToThree(s.center)).applyMatrix4(camera.matrixWorldInverse);
    const depth = Math.max(0.3, -view.z);
    clip.set(view.x, view.y, view.z, 1).applyMatrix4(camera.projectionMatrix);
    const cx = (clip.x / clip.w / 2 + 0.5) * width, cy = (clip.y / clip.w / 2 + 0.5) * height;
    const pxPerBlock = (camera.projectionMatrix.elements[5]! * height) / 2 / depth;
    parts.quad.material = s.cuts ? parts.cutMaterial : parts.material;
    const u = parts.quad.material.uniforms;
    (u.uSize!.value as THREE.Vector2).set(width, height);
    if (s.cuts) setCuts(u, s.cuts, camera, width / height);
    else {
      (u.uCircle!.value as THREE.Vector3).set(cx, cy, -view.z > 0.05 ? s.radius * pxPerBlock : 0);
      u.uInvert!.value = s.invert;
    }
    u.uCrack!.value = s.crack;
    u.uOpen!.value = s.open;
    u.uSeed!.value = s.seed;
    if (parts.screen.image.width !== width || parts.screen.image.height !== height) {
      parts.screen.dispose();
      parts.screen = new THREE.FramebufferTexture(width, height);
    }
    parts.screen.minFilter = THREE.LinearFilter;
    parts.screen.magFilter = THREE.LinearFilter;
    u.tScreen!.value = parts.screen;
    gl.copyFramebufferToTexture(parts.screen);
    const autoClear = gl.autoClear;
    gl.autoClear = false;
    gl.render(parts.quadScene, parts.camera);
    gl.autoClear = autoClear;
  }, 2.8);
  return null;
};
