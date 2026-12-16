// 带可选景深和快门效果的 HDR 泛光。作为画布上唯一接管主画面的后期，镜头参数由作品传入。
import { terrainPending } from '../core/地形等待.ts';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import * as T from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { createOptics, type Optics } from './光学.ts';

export const createLensPipeline = (gl: T.WebGLRenderer, scene: T.Scene, camera: T.Camera, enabled: boolean, legacyDpr = false) => {
  const size = gl.getDrawingBufferSize(new T.Vector2());
  const target = new T.WebGLRenderTarget(size.x, size.y, { type: T.HalfFloatType, samples: 4 });
  const lens = enabled ? createOptics() : null;
  if (lens) target.depthTexture = new T.DepthTexture(size.x, size.y);
  const composer = new EffectComposer(gl, target);
  // 输入已是实际绘图像素。EffectComposer.addPass 默认会再乘一次 DPR，4K 画布上可能多分配八倍泛光面积。
  if (!legacyDpr) composer.setPixelRatio(1);
  const bloom = new UnrealBloomPass(size, 0.6, 0.38, 1.01);
  const output = new OutputPass();
  // RenderPass 始终写 readBuffer。光学与输出各交换一次；无光学时输出直达屏幕，下一帧仍重用同一场景缓冲。
  output.needsSwap = enabled;
  // 光学后的全屏四边形不需要几何边缘采样和深度，场景的四倍抗锯齿与深度贴图保留。
  composer.writeBuffer.samples = 0;
  composer.writeBuffer.depthBuffer = false;
  composer.writeBuffer.depthTexture = null;
  composer.addPass(new RenderPass(scene, camera));
  if (lens) composer.addPass(lens.pass);
  composer.addPass(bloom);
  composer.addPass(output);
  return { composer, bloom, output, lens };
};

export function LensBloom({ strength, exposure, optics, legacyDpr = false }: {
  strength: number;
  exposure: number;
  optics?: Optics;
  /** 旧画面按重复乘过像素倍率的泛光半径定稿，已审版本保留原尺寸。 */
  legacyDpr?: boolean;
}) {
  const enabled = !!optics;
  const { gl, scene, camera } = useThree();
  const pipeline = useMemo(() => createLensPipeline(gl, scene, camera, enabled, legacyDpr), [gl, scene, camera, enabled, legacyDpr]);
  useEffect(() => () => {
    pipeline.lens?.pass.dispose();
    pipeline.bloom.dispose();
    pipeline.output.dispose();
    pipeline.composer.dispose();
  }, [pipeline]);
  useFrame(() => {
    // 地形补齐后会在放行截图前重画，半成品无需全屏多重采样和泛光。
    if (terrainPending(gl)) return;
    gl.toneMappingExposure = exposure;
    pipeline.bloom.strength = strength;
    if (optics) pipeline.lens?.prepare(pipeline.composer.readBuffer, camera as T.PerspectiveCamera, optics);
    pipeline.composer.render(0);
  }, 1);
  return null;
}
