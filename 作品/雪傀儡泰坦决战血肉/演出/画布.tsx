// 三渲二画布：一个段一块，镜头和布光是纯数据（镜头/<名>/镜头.ts），内容放在场景坐标里（Z 朝上，1 格 = 1 米）。
// 主光、影子、描边、雾、风雪、景深、泛光、调色都在这里按布光画，画面组件只管摆东西。场景里不要再放灯。
import { useFrame, useThree } from '@react-three/fiber';
import { ThreeCanvas } from '@remotion/three';
import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { Cam } from '@engine/core/机位.ts';
import { canvasDpr } from '@engine/core/渲染级别.ts';
import { placeCamera } from '@engine/core/three换算.ts';
import { terrainPending } from '@engine/core/地形等待.ts';
import { ShadowMainLight } from '@engine/light/环境部件.tsx';
import { sceneToThree } from '@engine/core/three换算.ts';
import { createHandPipeline } from './后期.ts';
import type { InkTag } from './受光.ts';
import type { Look } from './布光.ts';
import type { StormGrid } from './镜头.ts';

export type Clip = { near?: number; far?: number };

/** 摆相机。要排在地形前面：体素世界渲染时就照相机挑区段，晚一步切镜那一帧拿到的是上一镜的机位 */
const Rig: React.FC<{ cam: Cam; clip: Clip }> = ({ cam, clip }) => {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const size = useThree((s) => s.size);
  placeCamera(camera, cam, size.width / size.height, { near: clip.near ?? 0.1, far: clip.far ?? 900 });
  return null;
};

const Takeover: React.FC<{ look: Look; sec: number; stormGrid: StormGrid | undefined }> = ({ look, sec, stormGrid }) => {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const size = useThree((s) => s.size);
  const dpr = useThree((s) => s.viewport.dpr);
  const pipeline = useMemo(() => createHandPipeline(gl), [gl, size.width, size.height, dpr]);
  useEffect(() => () => pipeline.dispose(), [pipeline]);
  useFrame(() => {
    if (terrainPending(gl)) return;
    pipeline.render(scene, camera, look, sec, stormGrid);
  }, 1);
  return null;
};

/** 描边分组：包住一个角色，和别的东西之间描粗外轮廓。id 用 2～30，1 是地形 */
export const Ink: React.FC<Partial<InkTag> & { children?: React.ReactNode }> = ({ children, ...tag }) => <group userData={{ ink: tag }}>{children}</group>;

export type HandCanvasProps = {
  width: number;
  height: number;
  cam: Cam;
  look: Look;
  /** 全片秒：风雪、云、星星按它走，切镜不跳 */
  sec: number;
  /** 风雪的层距，整镜一组（镜头.ts 的 stormGridOf）；不给就按这一帧的浓度、焦距现算，只出静帧时用 */
  stormGrid?: StormGrid | undefined;
  clip?: Clip;
  /** 影子最远投到多少米 */
  shadowFar?: number;
  /** 近一级影子管到多少米 */
  shadowSplit?: number;
  children?: React.ReactNode;
};

export const HandCanvas: React.FC<HandCanvasProps> = ({ width, height, cam, look, sec, stormGrid, clip = {}, shadowFar = 260, shadowSplit = 90, children }) => {
  const dir = sceneToThree(look.sun.dir).normalize();
  return (
    <ThreeCanvas width={width} height={height} dpr={canvasDpr(1)} gl={{ antialias: false, alpha: false, powerPreference: 'high-performance' }} shadows={{ type: THREE.PCFShadowMap }}>
      <Rig cam={cam} clip={clip} />
      <ShadowMainLight lightDir={[dir.x, dir.y, dir.z]} normalize={false} 色="#ffffff" strength={1} shadowFar={shadowFar} splitDist={shadowSplit} mapSize={3072} />
      <group rotation={[-Math.PI / 2, 0, 0]}>{children}</group>
      <Takeover look={look} sec={sec} stormGrid={stormGrid} />
    </ThreeCanvas>
  );
};
