// 2D 那一镜的画布：画笔（笔.ts）写好的四边形照先后一次画完，再从亮过 1 的地方抽出泛光加回去。颜色按画面数值走，不过色调映射；没画到的地方是透的，压扁世界那一拍要露出底下的三维画面。
// 图标放多大都是一格一格的：取样点吸在贴图格子里，只在格子接缝那一个屏幕像素里过渡，转起来也不毛。
import React, { useLayoutEffect, useMemo } from 'react';
import { ThreeCanvas } from '@remotion/three';
import { useFrame, useThree } from '@react-three/fiber';
import * as T from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { canvasDpr } from '@engine/core/渲染级别.ts';
import { Brush, stride } from './笔.ts';
import type { Atlas } from './图集.ts';
import { pageHeight, pageWidth } from './版式.ts';

const quadVertex = /* glsl */ `
attribute vec4 frame; attribute vec4 axisKind; attribute vec4 box; attribute vec4 paint; attribute vec4 mixing;
varying vec2 at; varying vec4 vBox; varying vec4 vPaint; varying vec4 vMixing; varying vec2 vKind;
void main() {
  at = position.xy;
  vBox = box; vPaint = paint; vMixing = mixing; vKind = axisKind.zw;
  vec2 p = frame.xy + frame.zw * position.x + axisKind.xy * position.y;
  gl_Position = vec4(p.x / ${pageWidth / 2}.0 - 1.0, 1.0 - p.y / ${pageHeight / 2}.0, 0.0, 1.0);
}`;
const quadFragment = /* glsl */ `
uniform sampler2D atlas; uniform vec2 atlasSize;
varying vec2 at; varying vec4 vBox; varying vec4 vPaint; varying vec4 vMixing; varying vec2 vKind;
vec2 snap(vec2 p) { vec2 seam = floor(p + 0.5); return seam + clamp((p - seam) / max(fwidth(p), 1e-5), -0.5, 0.5); }
// 像素圆、像素环：格心在圈里才算，格子接缝处按盖住几成过渡
float inside(vec2 cell, float n, float inner) { float d = length((cell + 0.5) / n - 0.5); return d <= 0.5 && d >= 0.5 * inner ? 1.0 : 0.0; }
float cells(float n, float inner) {
  vec2 q = snap((at + 0.5) * n) - 0.5, base = floor(q), f = q - base;
  return mix(mix(inside(base, n, inner), inside(base + vec2(1.0, 0.0), n, inner), f.x), mix(inside(base + vec2(0.0, 1.0), n, inner), inside(base + vec2(1.0), n, inner), f.x), f.y);
}
void main() {
  int kind = int(vKind.x + 0.5);
  float a = vPaint.a, d = 2.0 * length(at);
  // 贴图里的颜色已经乘过不透明度，这里全程用乘过的
  vec4 c = vec4(vPaint.rgb, 1.0);
  if (kind == 0) {
    vec2 uv = clamp(snap(mix(vBox.xy, vBox.zw, at + 0.5)), vBox.xy + 0.5, vBox.zw - 0.5);
    vec4 tex = texture2D(atlas, uv / atlasSize);
    c = vec4(mix(tex.rgb * vPaint.rgb, vPaint.rgb * tex.a, vMixing.x), tex.a);
  } else if (kind == 2) a *= exp(-4.5 * d * d) * (1.0 - smoothstep(0.7, 1.0, d));
  else if (kind == 3) a *= cells(vKind.y, -1.0);
  else if (kind == 4) a *= cells(vKind.y, vBox.x);
  else if (kind == 5) { float w = at.y * 2.0; a *= mix(vBox.x, vBox.y, at.x + 0.5) * (0.55 * exp(-6.0 * w * w) + 0.75 * exp(-70.0 * w * w)) * (1.0 - smoothstep(0.85, 1.0, abs(w))); }
  else if (kind == 6) a *= smoothstep(vKind.y, 1.4, d);
  if (a * c.a < 0.0005) discard;
  gl_FragColor = vec4(c.rgb * vMixing.z * a, c.a * a * (1.0 - vMixing.y));
}`;
const flatVertex = /* glsl */ `varying vec2 uv0; void main() { uv0 = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
/** 泛光只取亮过 1 的部分；往下缩四次采样平均，往上放用帐篷形的九次采样，边是圆的 */
const brightFragment = /* glsl */ `uniform sampler2D map; uniform vec2 texel; varying vec2 uv0; void main() { vec3 s = vec3(0.0); for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++) s += clamp(texture2D(map, uv0 + (vec2(float(x), float(y)) / 4.0 - 0.375) * texel).rgb - 0.98, 0.0, 6.0); gl_FragColor = vec4(s / 16.0, 1.0); }`;
const shrinkFragment = /* glsl */ `uniform sampler2D map; uniform vec2 texel; varying vec2 uv0; void main() { vec3 s = vec3(0.0); for (int y = 0; y < 2; y++) for (int x = 0; x < 2; x++) s += texture2D(map, uv0 + (vec2(float(x), float(y)) - 0.5) * texel).rgb; gl_FragColor = vec4(s / 4.0, 1.0); }`;
const growFragment = /* glsl */ `uniform sampler2D map; uniform sampler2D below; uniform vec2 texel; uniform float keep; varying vec2 uv0; void main() { vec3 s = vec3(0.0); for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) s += texture2D(below, uv0 + vec2(float(x), float(y)) * texel).rgb * (x == 0 ? 2.0 : 1.0) * (y == 0 ? 2.0 : 1.0); gl_FragColor = vec4(texture2D(map, uv0).rgb + keep * s / 16.0, 1.0); }`;
const finishFragment = /* glsl */ `uniform sampler2D map; uniform sampler2D bloom; uniform float strength; varying vec2 uv0; void main() { vec4 c = texture2D(map, uv0); gl_FragColor = vec4(c.rgb + strength * texture2D(bloom, uv0).rgb, c.a); }`;

/** 泛光各层的高度：固定这几档，1080P 和 4K 出来的光晕一样大 */
const levels = [540, 270, 135, 68, 34];
const bufferOf = (w: number, h: number, options: T.RenderTargetOptions = {}) => new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType, depthBuffer: false, ...options });
const passOf = (fragmentShader: string, uniforms: Record<string, T.IUniform>) => new T.ShaderMaterial({ vertexShader: flatVertex, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false, blending: T.NoBlending });

const createPipeline = (gl: T.WebGLRenderer, atlas: Atlas, brush: Brush) => {
  const size = gl.getDrawingBufferSize(new T.Vector2()), premultiplied = new Uint8Array(atlas.px.length);
  for (let i = 0; i < atlas.px.length; i += 4) { const a = atlas.px[i + 3]! / 255; for (let k = 0; k < 3; k++) premultiplied[i + k] = Math.round(atlas.px[i + k]! * a); premultiplied[i + 3] = atlas.px[i + 3]!; }
  const map = new T.DataTexture(premultiplied, atlas.w, atlas.h, T.RGBAFormat, T.UnsignedByteType);
  Object.assign(map, { magFilter: T.LinearFilter, minFilter: T.LinearFilter, generateMipmaps: false, flipY: false, colorSpace: T.NoColorSpace, needsUpdate: true });
  const geometry = new T.InstancedBufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  const data = new T.InstancedInterleavedBuffer(brush.data, stride);
  data.setUsage(T.DynamicDrawUsage);
  ['frame', 'axisKind', 'box', 'paint', 'mixing'].forEach((name, i) => geometry.setAttribute(name, new T.InterleavedBufferAttribute(data, 4, i * 4)));
  const material = new T.ShaderMaterial({ vertexShader: quadVertex, fragmentShader: quadFragment, uniforms: { atlas: { value: map }, atlasSize: { value: new T.Vector2(atlas.w, atlas.h) } }, depthTest: false, depthWrite: false, toneMapped: false, transparent: true, side: T.DoubleSide, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.OneFactor, blendDstAlpha: T.OneMinusSrcAlphaFactor });
  const mesh = new T.Mesh(geometry, material), scene = new T.Scene(), camera = new T.OrthographicCamera();
  mesh.frustumCulled = false;
  scene.add(mesh);
  const picture = bufferOf(size.x, size.y, { samples: 4 }), down = levels.map((h) => bufferOf(Math.round((h * pageWidth) / pageHeight), h)), up = levels.slice(0, -1).map((h) => bufferOf(Math.round((h * pageWidth) / pageHeight), h));
  const bright = passOf(brightFragment, { map: { value: picture.texture }, texel: { value: new T.Vector2(1 / down[0]!.width, 1 / down[0]!.height) } });
  const shrink = passOf(shrinkFragment, { map: { value: null }, texel: { value: new T.Vector2() } });
  const grow = passOf(growFragment, { map: { value: null }, below: { value: null }, texel: { value: new T.Vector2() }, keep: { value: 1.1 } });
  const finish = passOf(finishFragment, { map: { value: picture.texture }, bloom: { value: up[0]!.texture }, strength: { value: 0.34 } });
  const quad = new FullScreenQuad();
  const run = (m: T.ShaderMaterial, to: T.WebGLRenderTarget | null) => { quad.material = m; gl.setRenderTarget(to); gl.clear(); quad.render(gl); };
  return {
    data: brush.data,
    render: () => {
      geometry.instanceCount = brush.count;
      data.clearUpdateRanges();
      data.addUpdateRange(0, brush.count * stride);
      data.needsUpdate = true;
      gl.setClearColor(0x000000, 0);
      gl.setRenderTarget(picture);
      gl.clear();
      gl.render(scene, camera);
      run(bright, down[0]!);
      for (let i = 1; i < levels.length; i++) { shrink.uniforms.map!.value = down[i - 1]!.texture; shrink.uniforms.texel!.value.set(0.5 / down[i]!.width, 0.5 / down[i]!.height); run(shrink, down[i]!); }
      for (let i = levels.length - 2; i >= 0; i--) { const below = i === levels.length - 2 ? down[i + 1]! : up[i + 1]!; grow.uniforms.map!.value = down[i]!.texture; grow.uniforms.below!.value = below.texture; grow.uniforms.texel!.value.set(1 / below.width, 1 / below.height); run(grow, up[i]!); }
      run(finish, null);
    },
    dispose: () => { [picture, ...down, ...up].forEach((b) => b.dispose()); [material, bright, shrink, grow, finish].forEach((m) => m.dispose()); geometry.dispose(); map.dispose(); quad.dispose(); },
  };
};

const Painter: React.FC<{ atlas: Atlas; paint: (g: Brush) => void }> = ({ atlas, paint }) => {
  const { gl } = useThree(), brush = useMemo(() => new Brush(atlas), [atlas]);
  // 先画一遍再建管线：块数多到大数组换过一次的话，管线要接新的那个
  brush.begin();
  paint(brush);
  const pipeline = useMemo(() => createPipeline(gl, atlas, brush), [gl, atlas, brush, brush.data]);
  useLayoutEffect(() => () => pipeline.dispose(), [pipeline]);
  useFrame(() => pipeline.render(), 1);
  return null;
};

export const FlowCanvas: React.FC<{ atlas: Atlas; paint: (g: Brush) => void }> = ({ atlas, paint }) => (
  <ThreeCanvas orthographic flat linear width={pageWidth} height={pageHeight} dpr={canvasDpr(1)} gl={{ antialias: false, alpha: true, premultipliedAlpha: true }} style={{ position: 'absolute', left: 0, top: 0 }}>
    <Painter atlas={atlas} paint={paint} />
  </ThreeCanvas>
);
