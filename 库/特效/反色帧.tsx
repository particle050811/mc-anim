// 黑白反色帧 `InvertFlash`：最重的那一下打中后 1～3 帧整个画面换成黑白两色（原片 11:26.1～26.2：先白底黑影、再黑底白线，接着恢复）。哪几帧、什么模式由 打中计划.ts 的 invertFrameAt 给。
// 画面后期：场景、泛光、扭曲都画完以后（优先级 2.75，在 ShockDistortion 的 2.5 之后）把画布拷一份，按亮度过门槛：threshold 亮的白、暗的黑；invert 反过来（古城黑底上就是白底黑影）。
// state 为 null 时什么都不做（画面和不挂一样）。要有人画场景（NightfallBloom、PostFx，或 ShockDistortion 默认的 drawsScene），这里只改画好的画面。
import { useFrame } from '@react-three/fiber';
import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { InvertState } from './打中计划.ts';

const VS = /* glsl */ `
void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const FS = /* glsl */ `
uniform sampler2D tScreen;
uniform float uThreshold;
uniform float uInvert;
void main() {
  vec3 c = texelFetch(tScreen, ivec2(gl_FragCoord.xy), 0).rgb;
  float lum = dot(c, vec3(0.299, 0.587, 0.114));
  float bw = smoothstep(uThreshold - 0.025, uThreshold + 0.025, lum);
  gl_FragColor = vec4(vec3(mix(bw, 1.0 - bw, uInvert)), 1.0);
}`;

export const InvertFlash: React.FC<{ state: InvertState | null }> = ({ state }) => {
  const current = useRef<InvertState | null>(null);
  current.current = state;
  const parts = useMemo(() => {
    const material = new THREE.ShaderMaterial({
      vertexShader: VS,
      fragmentShader: FS,
      uniforms: { tScreen: { value: null }, uThreshold: { value: 0.3 }, uInvert: { value: 0 } },
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
      blending: THREE.NoBlending,
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
    quad.frustumCulled = false;
    const scene = new THREE.Scene();
    scene.add(quad);
    return { material, quad, scene, camera: new THREE.OrthographicCamera(), screen: new THREE.FramebufferTexture(1, 1), size: new THREE.Vector2() };
  }, []);
  useEffect(
    () => () => {
      parts.material.dispose();
      parts.quad.geometry.dispose();
      parts.screen.dispose();
    },
    [parts],
  );
  useFrame(({ gl }) => {
    const s = current.current;
    if (!s) return;
    gl.getDrawingBufferSize(parts.size);
    const width = Math.max(1, Math.floor(parts.size.x));
    const height = Math.max(1, Math.floor(parts.size.y));
    if (parts.screen.image.width !== width || parts.screen.image.height !== height) {
      parts.screen.dispose();
      parts.screen = new THREE.FramebufferTexture(width, height);
    }
    gl.copyFramebufferToTexture(parts.screen);
    const u = parts.material.uniforms;
    u.tScreen!.value = parts.screen;
    u.uThreshold!.value = s.threshold;
    u.uInvert!.value = s.mode === 'invert' ? 1 : 0;
    const autoClear = gl.autoClear;
    gl.autoClear = false;
    gl.render(parts.scene, parts.camera);
    gl.autoClear = autoClear;
  }, 2.75);
  return null;
};
