// 流光带 `StreamRibbons`：把 流光项.ts 的带子一次画完，放在场景坐标那层。网格怎么摊在 流光网.ts，纹从 笔触图.ts 取。
// 颜色按亮度走：外面是边的颜色，往里是身，最亮的地方是芯；亮的地方盖住背景（不然粉色教堂、樱花前面一加色就糊成白的），暗的地方只加光。
// 颜色是画面数值，不过色调映射、不吃雾。同一批网格再往夜幕泛光那一层画一遍，只加外面一圈柔光。
// 贴着镜头的一截自己淡掉；画布给了 nearFadeContext（法术那一套）就照它的远近。
import React, { useContext, useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { beforeProject, type BeforeProject } from '@engine/core/稳定排序.ts';
import { nearFadeContext } from '@库/法术/演出/零件/面片.tsx';
import { bloomLayer } from '@库/特效/夜幕刀光/共用.tsx';
import { strokePixels, strokeSheet } from './笔触图.ts';
import type { Ribbon } from './流光项.ts';
import { attributeSizes, layStrip, looks, margin, stripBuffers, vertexCount, writeStrips, type Strip, type StripBuffers } from './流光网.ts';

let sheet: THREE.DataTexture | null = null;
export const strokeTexture = () => {
  if (sheet) return sheet;
  sheet = new THREE.DataTexture(strokePixels(), strokeSheet.width, strokeSheet.height, THREE.RGBAFormat);
  sheet.wrapS = sheet.wrapT = THREE.RepeatWrapping;
  sheet.magFilter = THREE.LinearFilter;
  sheet.minFilter = THREE.LinearMipmapLinearFilter;
  sheet.generateMipmaps = true;
  sheet.anisotropy = 8;
  sheet.needsUpdate = true;
  return sheet;
};

const vertexShader = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec3 aOff;
attribute vec4 aRib;
attribute vec4 aLook;
attribute vec4 aFlow;
attribute vec3 aCore;
attribute vec3 aBody;
attribute vec3 aEdge;
uniform vec2 uNear;
uniform float uHalfHeight;
varying vec4 vRib;
varying vec4 vLook;
varying vec4 vFlow;
varying vec3 vCore;
varying vec3 vBody;
varying vec3 vEdge;
varying float vPx;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vec3 off = (modelViewMatrix * vec4(aOff, 0.0)).xyz;
  float depth = max(-mv.z, 1e-3);
  // 细到一两个像素的按一个多像素画、亮度折掉，远处不断也不闪
  float px = length(off.xy) * projectionMatrix[1][1] * uHalfHeight / depth;
  float grow = px < 1.6 ? 1.6 / max(px, 0.04) : 1.0;
  vPx = px;
  vRib = aRib;
  vLook = aLook;
  // 宽的火离得近了是一片糊的色块，早一点淡；细的火苗不用
  float close = depth - 0.9 * aLook.z, early = abs(aLook.x - ${looks.fire.id.toFixed(1)}) < 0.5 ? mix(1.0, 1.7, smoothstep(0.16, 0.45, aLook.z)) : 1.0;
  vLook.y *= smoothstep(uNear.x * early, uNear.y * early, close) / mix(1.0, grow, 0.8);
  vFlow = aFlow;
  vCore = aCore;
  vBody = aBody;
  vEdge = aEdge;
  mv.xyz += off * grow * abs(aRib.z) / ${margin.toFixed(3)};
  gl_Position = projectionMatrix * mv;
  #include <logdepthbuf_vertex>
}`;

const fragmentShader = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
uniform sampler2D map;
uniform float uBloom; // 0 = 主画面；大于 0 = 泛光那一遍，亮度乘几成
varying vec4 vRib;
varying vec4 vLook;
varying vec4 vFlow;
varying vec3 vCore;
varying vec3 vBody;
varying vec3 vEdge;
varying float vPx; // 半宽在画面上几像素
float bell(float x, float w) { x /= w; return exp(-x * x); }
void main() {
  #include <logdepthbuf_fragment>
  float d = vRib.x, v = vRib.z, r = abs(v), wide = vLook.z, burn = vFlow.y;
  int look = int(vLook.x + 0.5);
  float tile = look == 0 ? ${looks.blade.tile.toFixed(2)} : look == 1 ? ${looks.wind.tile.toFixed(2)} : look == 2 ? ${looks.comet.tile.toFixed(2)} : look == 3 ? ${looks.fire.tile.toFixed(2)} : look == 4 ? ${looks.beam.tile.toFixed(2)} : ${looks.bolt.tile.toFixed(2)};
  // 两层纹，横向的倍数是整数，流动绕回来时接得上；窄带子只取几缕，宽带子取得多
  float across = v * 0.15 * sqrt(max(wide, 0.02)) + vRib.w;
  vec2 q = vec2(d / tile - vFlow.x, across);
  vec4 a = texture2D(map, q);
  vec4 b = texture2D(map, vec2(q.x * 2.0 + 0.37, across * 2.3 + (a.g - 0.5) * 0.05 + 0.21));
  float strand = a.r * 0.6 + b.r * 0.4, brush = a.g * 0.6 + b.g * 0.4;
  // 一缕缕的浓淡，0 上下，大多在正负 0.3 里。亮度 = 底子 + 这个：底子厚的地方是一整片里带丝，底子薄下去就只剩最亮的几缕
  float n = (strand * 0.66 + brush * 0.34 - 0.42) * 2.0;
  // 离尾巴几成（烧掉的从 0 算起），每一缕烧到的地方不一样
  float e = clamp((vRib.y - burn * 1.15 + burn * n * 0.25) / max(1.0 - burn, 0.05), 0.0, 1.0);
  // 拖尾、火的头是圆的，不是平切的一刀
  float cap = d < wide ? 1.0 - d / wide : 0.0, rr = sqrt(r * r + cap * cap), blunt = mix(1.0, 1.0 - smoothstep(0.62, 1.0, rr), smoothstep(0.0, 0.4, cap));
  float heat = 0.0, glow = 0.0, ink = 0.0, cool = 0.0;
  if (look == 0 || look == 4) {
    // 刀光：h 是离锋利那条边多远（0 刃、1 里边），里边和尾巴散成一缕缕，边外头还跟着几缕细的。直的那种（和斩线）两边一样
    float lean = vFlow.z, h = (1.0 - (lean < 0.0 ? -v : v)) * 0.5, k = pow(e, 0.6);
    float base = 0.98 * bell(h - 0.13, 0.2) + 0.5 * (1.0 - smoothstep(0.25, 1.0, h)) - 0.55 * smoothstep(0.55, 1.15, h) - (1.0 - k) * 0.75;
    float blade = (base + n * (0.75 + 0.35 * h)) * smoothstep(-0.02, 0.06, h);
    blade = max(blade, (n - 0.42) * 1.3 * smoothstep(1.35, 1.15, r) * smoothstep(0.9, 1.04, r) * k);
    float ends = smoothstep(0.0, 0.2, e) * smoothstep(1.0, 0.88, vRib.y);
    float line = 1.35 * bell(r, 0.22) + 0.5 * bell(r, 0.75) - 0.3 * smoothstep(0.7, 1.3, r) - (1.0 - ends) * 0.6 + n * 0.5 * smoothstep(0.1, 0.5, r);
    heat = mix(line, blade, look == 4 ? 0.0 : abs(lean));
    // 头上给了宽度不收尖的，光晕也得在头上收住，不然切出一道直边
    glow = bell(r, 0.95) * k * 0.16 * smoothstep(1.0, 0.9, vRib.y);
  } else if (look == 1) {
    // 旋风的笔触：一笔里有亮芯、有暗边，两头和两边露出笔毛；暗边是实的，压得住后面那一笔，才分得出前后
    float ends = smoothstep(0.0, 0.4, e) * smoothstep(1.0, 0.66, vRib.y);
    float m = (brush * 0.62 + strand * 0.38 - 0.42) * 2.1;
    heat = 0.5 - 0.7 * smoothstep(0.2, 1.15, r) + 0.34 * bell(r - 0.12, 0.2) - (1.0 - ends) * 0.7 + m * 0.85;
    // 细丝不带暗边：窄过一个像素会断成一串黑点
    ink = 0.92 * smoothstep(-0.02, 0.1, heat) * smoothstep(3.0, 12.0, vPx);
    glow = bell(r, 0.9) * ends * 0.08;
  } else if (look == 2) {
    // 拖尾：头是一团白热，往后散成一缕缕平行的
    float k = pow(e, 0.7);
    // 头上那一圈丝收短，不然头是一排毛边
    heat = 1.05 * bell(rr, 0.32) + 0.52 * bell(rr, 0.9) - 0.55 * smoothstep(0.75, 1.3, rr) - (1.0 - k) * 0.72 + n * (0.55 + 0.45 * smoothstep(0.0, 0.6, rr)) * (1.0 - 0.75 * cap);
    heat *= smoothstep(1.25, 0.8, rr) * blunt * smoothstep(0.0, 0.1, e);
    glow = bell(rr, 0.9) * k * 0.22;
  } else if (look == 3) {
    // 火：打着卷、顺着流拉长的噪声从尾巴和两边往里蚀，剩下的一条条火舌按热度上色
    vec2 f = vec2(d / tile - vFlow.x, v * wide * 0.4 + vRib.w);
    float warp = texture2D(map, vec2(f.x, f.y * 0.6) + 0.13).b - 0.5;
    float lick = texture2D(map, vec2(f.x + warp * 0.05, f.y + warp * 0.16)).b * 0.55 + texture2D(map, vec2(f.x * 2.0 + 0.4, f.y * 2.2 + warp * 0.25)).b * 0.45;
    heat = pow(e, 0.8) * 0.85 - pow(rr, 1.5) * 0.85 + 0.12 + (lick - 0.5) * 2.1 + n * 0.8;
    heat *= smoothstep(1.35, 1.0, rr) * blunt;
    ink = 0.6 * smoothstep(0.0, 0.2, heat);
    cool = 0.42 * (1.0 - e) + 0.3 * smoothstep(0.45, 1.1, rr) - 0.1;
    glow = bell(rr, 0.8) * e * 0.12;
  } else {
    // 黑电：中间一道墨一样的黑，边是毛的、忽粗忽细；贴着黑边最亮，往外是一大圈软的光，光里也有一缕缕的浓淡
    float ragged = 0.3 + n * 0.34, line = 1.0 - smoothstep(ragged - 0.04, ragged + 0.06, r);
    float halo = exp(-max(r - ragged, 0.0) * 2.7) * smoothstep(1.35, 0.75, r) * clamp(0.85 + n * 0.9, 0.0, 1.0);
    float tip = smoothstep(0.0, 0.05, vRib.y) * smoothstep(1.0, 0.86, vRib.y);
    vec3 aura = mix(vEdge, vBody, halo) * halo * tip * vLook.y;
    gl_FragColor = uBloom > 0.0 ? vec4(aura * (1.0 - line) * uBloom * vFlow.w, 0.0) : vec4(mix(aura, vCore * vLook.y, line * tip), max(line * tip, 0.35 * halo * tip) * vLook.y);
    return;
  }
  // 短到只剩一团的带子（人站着不动时的拖尾）不画
  float alpha = vLook.y * smoothstep(0.3, 1.6, vLook.w / max(wide, 1e-3));
  float light = smoothstep(0.0, 0.42, heat);
  if (uBloom > 0.0) {
    // 宽带子本来就亮一大片，柔光再按原样加就糊成白板
    gl_FragColor = vec4(mix(vEdge, vBody, 0.7) * smoothstep(0.2, 1.1, heat) * alpha * uBloom * vFlow.w / (1.0 + 1.6 * wide), 0.0);
    return;
  }
  vec3 color = mix(mix(vEdge, vBody, smoothstep(0.08, 0.5, heat - cool)), vCore, smoothstep(0.66, 1.2, heat - cool));
  if (look == 1) light = max(light, ink * 0.75);
  gl_FragColor = vec4((color * light + vEdge * glow * vFlow.w * (1.0 - light)) * alpha, max(light * smoothstep(0.0, 0.6, heat), ink) * alpha);
}`;

const material = (bloom: number) =>
  new THREE.ShaderMaterial({
    uniforms: { map: { value: strokeTexture() }, uBloom: { value: bloom }, uNear: { value: new THREE.Vector2(0.7, 2.2) }, uHalfHeight: { value: 540 } },
    vertexShader, fragmentShader,
    transparent: true, depthTest: true, depthWrite: false, toneMapped: false, fog: false, side: THREE.DoubleSide,
    // 预乘透明度；画布自己的 alpha 不动
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
  });
const eye = new THREE.Vector3(), viewport = new THREE.Vector4();

/** 一批带子的网格：主画面一份、泛光一份，共用一套顶点。镜头定了才知道往哪边摊，所以在投影之前（beforeProject）现写 */
const build = (vertices: number) => {
  const buffers = stripBuffers(vertices), geometry = new THREE.BufferGeometry();
  for (const [name, size] of Object.entries(attributeSizes)) geometry.setAttribute(name, new THREE.BufferAttribute(buffers[name as keyof StripBuffers], size).setUsage(THREE.DynamicDrawUsage));
  geometry.setIndex(new THREE.BufferAttribute(buffers.index, 1).setUsage(THREE.DynamicDrawUsage));
  const meshes = [material(0), material(0.2)].map((m, i) => {
    const mesh = new THREE.Mesh(geometry, m);
    mesh.frustumCulled = false;
    if (i) mesh.layers.set(bloomLayer);
    mesh.onBeforeRender = (gl) => { gl.getCurrentViewport(viewport); m.uniforms.uHalfHeight!.value = viewport.w / 2; m.uniformsNeedUpdate = true; };
    return mesh;
  });
  const main = meshes[0]!;
  let written = '';
  const write: BeforeProject = (camera) => {
    const strips = main.userData.strips as readonly Strip[];
    main.updateWorldMatrix(true, false);
    main.worldToLocal(eye.setFromMatrixPosition(camera.matrixWorld));
    const stamp = `${main.userData.stamp}|${eye.x},${eye.y},${eye.z}`;
    if (stamp === written) return;
    written = stamp;
    geometry.setDrawRange(0, writeStrips(strips, [eye.x, eye.y, eye.z], buffers));
    for (const name of Object.keys(attributeSizes)) geometry.getAttribute(name).needsUpdate = true;
    geometry.index!.needsUpdate = true;
  };
  main.userData[beforeProject] = write;
  return { geometry, meshes };
};
let stamps = 0;

/** renderOrder 默认 26：在烟尘（20）后面，光片（30）前面 */
export const StreamRibbons: React.FC<{ items: readonly Ribbon[]; sec: number; renderOrder?: number }> = ({ items, sec, renderOrder = 26 }) => {
  const near = useContext(nearFadeContext), strips = items.flatMap((r) => layStrip(r, sec) ?? []), need = vertexCount(strips), room = 2 ** Math.ceil(Math.log2(Math.max(512, need)));
  const { geometry, meshes } = useMemo(() => build(room), [room]);
  useEffect(() => () => { geometry.dispose(); for (const m of meshes) (m.material as THREE.Material).dispose(); }, [geometry, meshes]);
  meshes[0]!.userData.strips = strips;
  meshes[0]!.userData.stamp = ++stamps;
  for (const m of meshes) { m.renderOrder = renderOrder; ((m.material as THREE.ShaderMaterial).uniforms.uNear!.value as THREE.Vector2).set(...(near ?? [0.7, 2.2])); }
  return need ? <>{meshes.map((m, i) => <primitive key={i} object={m} />)}</> : null;
};
