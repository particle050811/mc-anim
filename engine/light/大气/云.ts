// 3D 场景（ScreenAo 管线）的 Photon 云薄适配层：底层着色器、高度图、太阳光学深度预烘 LUT 与半分辨率上采样全部复用统一的 `engine/light/云/` 内核。
// 许可证见同目录 `Photon-LICENSE.txt`（Photon Shaders License Agreement, Copyright © 2021-2025 Benjamin Stott "SixthSurge"）。
// 接入：`<Atmosphere />` / `<CloudOnlyAtmosphere />` 打开大气与噪声，`<PhotonClouds />` 注册进 `屏幕AO` 中间步骤（水面后画云并写前沿深度），
// `屏幕AO` 第 2 遍引用这里的 `PHOTON_CLOUD_COMMON_GLSL` / `PHOTON_CLOUD_SHADOW_GLSL` / `cloudUniforms` 投地形云影，海面反射调用 `drawCloudPanorama`。
import { useThree } from '@react-three/fiber';
import React, { useEffect, useState } from 'react';
import { continueRender, delayRender } from 'remotion';
import * as THREE from 'three';
import { useWriter, newWriteSlot } from '../../core/写入者.ts';
import { terrainPending } from '../../core/地形等待.ts';
import { trialOff } from '../../core/试看.ts';
import { useSceneClockSec } from '../../段/时间.tsx';
import { registerMidPass, type MidPassContext } from '../../voxel/中间步骤.ts';
import { atmosphere, photonCloudsOn } from '../大气.ts';
import { farFogUniforms } from '../高度雾.ts';
import {
  cloudSpaceMult,
  defaultLayers,
  defaultWeather,
  photonCloudWind,
  photonWindOffsets,
  photonWindToScene,
  weatherParams,
  type CloudBaseLight,
  type CloudConfig,
  type CloudLayer,
  type CloudScene,
} from '../云/配置.ts';
import { expandCloud } from '../云/展开.ts';
import { cloudShadowParts } from '../云/着色器.ts';
import { createSharedCloudUniforms, drawSceneClouds, drawUnifiedCloudPanorama, syncCloudUniforms } from '../云/画云.ts';

export const cloudWind = photonCloudWind;
export const windOffsets = photonWindOffsets;
export const CLOUDS_SCALE = cloudSpaceMult;
export type CloudWeather = { temperature: number; humidity: number; wind: number };
export type CloudGlow = CloudBaseLight;
export { defaultWeather };

const CU_HEIGHT_DIFF_BLOCKS = 2400 / cloudSpaceMult;
// 试看 {"关": ["云风"]}（anim trial list）：风停住，着色器不带风项，回到停风形态
const windOn = !trialOff('云风');

export const cloudParams = (w: CloudWeather, sunY: number) => weatherParams(w, sunY);

const buildSceneLayers = (seaY: number, spread: number): CloudLayer[] => {
  const base = defaultLayers(seaY);
  const winds = windOn ? [photonWindToScene(cloudWind.cumulus), photonWindToScene(cloudWind.altocumulus), photonWindToScene(cloudWind.cirrus)] : null;
  return base.map((layer, idx) => ({
    ...layer,
    ...(idx === 0 && spread !== 1 ? { heightDiff: CU_HEIGHT_DIFF_BLOCKS * spread } : {}),
    ...(winds ? { wind: winds[idx]! } : {}),
  }));
};

// 地形云影 GLSL 与共用 uniform（与画云同源，ScreenAo 第 2 遍直接嵌入）
const shadowExpanded = expandCloud({ layers: buildSceneLayers(0, 1), quality: '精确' }, 0);
const shadowParts = cloudShadowParts(shadowExpanded.layers, cloudSpaceMult);
export const PHOTON_CLOUD_COMMON_GLSL = shadowParts.commonGlsl;
export const PHOTON_CLOUD_SHADOW_GLSL = shadowParts.shadowGlsl;
export const cloudUniforms = createSharedCloudUniforms();

type Circle = [number, number, number];
type Settings = {
  weather: CloudWeather;
  add: Circle[];
  near: [number, number];
  clear: [number, number, number, number] | null;
  seaY: number;
  exposure: number;
  spread: number;
  glow: CloudGlow | null;
  quality: CloudConfig['quality'];
  /** 场钟（秒）：Photon 的 world_age */
  windSec: number;
};

// 3D 场景默认质量：半分辨率 + 主步数 3× + 紧壳，保留 6 步光程与 8 次多散射，并关闭每帧重烘的粗粒度太阳表（移动机位省 4× 像素且肉眼几乎无差）
const defaultSceneQuality: CloudConfig['quality'] = { 档: '精确', resolution: 0.5, stepMult: 3, tightShell: true, sunBake: false };

// 去云默认镜头 20 米内删掉、再 30 米渐变回来：下坠穿云时四周还看得到云团擦过
const defaultNear: [number, number] = [20, 30];
const settings: Settings = { weather: defaultWeather, add: [], near: defaultNear, clear: null, seaY: 0, exposure: 1, spread: 1, glow: null, quality: defaultSceneQuality, windSec: 0 };
const cloudSettingsSlot = newWriteSlot();
const resetCloudSettings = () => {
  settings.add = [];
  settings.near = defaultNear;
  settings.clear = null;
  settings.spread = 1;
  settings.glow = null;
  settings.quality = defaultSceneQuality;
  settings.windSec = 0;
};

const currentConfig = (): CloudConfig => ({
  weather: settings.weather,
  exposure: settings.exposure,
  seaLevel: settings.seaY,
  layers: buildSceneLayers(settings.seaY, settings.spread),
  quality: settings.quality,
});

const currentScene = (): CloudScene => ({
  ...(settings.clear ? { hole: settings.clear } : {}),
  ...(settings.glow ? { brightness: settings.glow } : {}),
  ...(settings.add.length ? { add: settings.add } : {}),
  near: settings.near,
});

const currentSec = () => (windOn ? settings.windSec : 0);

/** 每帧更新共用 uniform（供 ScreenAo 第 2 遍云影与画云读取） */
export const updateCloudUniforms = (cam: THREE.Camera) => {
  const expanded = expandCloud(currentConfig(), settings.seaY);
  syncCloudUniforms(cloudUniforms, cam, expanded, currentScene(), currentSec(), true);
};

export const drawPhotonClouds = (ctx: MidPassContext) => {
  drawSceneClouds({
    gl: ctx.gl,
    camera: ctx.camera as THREE.PerspectiveCamera,
    depthTexture: ctx.depth,
    width: ctx.width,
    height: ctx.height,
    target: ctx.target,
    ...(ctx.reversed ? { reversed: ctx.reversed } : {}),
    config: currentConfig(),
    scene: currentScene(),
    seaLevel: settings.seaY,
    sec: currentSec(),
    fogEdge: farFogUniforms.fogEdge,
    sharedUniforms: cloudUniforms,
  });
};

// 画了 Photon 云的画布（PhotonClouds 登记了云这一遍的）：别的画布没有云的设置，不画全景
const cloudCanvases = new WeakMap<THREE.WebGLRenderer, number>();

/** 画这帧水面反射的云全景（1024×256 带 mip）；这块画布没画 Photon 云或试看关了云时返回 null */
export const drawCloudPanorama = (gl: THREE.WebGLRenderer, cam: THREE.Camera, gate: THREE.Texture): THREE.Texture | null => {
  if (!(cloudCanvases.get(gl) ?? 0) || !photonCloudsOn() || trialOff('云') || !atmosphere.clouds || !atmosphere.sky) return null;
  return drawUnifiedCloudPanorama({
    gl,
    camera: cam,
    gate,
    config: currentConfig(),
    scene: currentScene(),
    seaLevel: settings.seaY,
    sec: currentSec(),
    sharedUniforms: cloudUniforms,
  });
};

/** 3D 场景画布挂云（配合 <ScreenAo />，在水面后画云并写前沿深度）；底层走统一云内核（默认「快」档：半分辨率 + 太阳预烘 LUT） */
export const PhotonClouds: React.FC<{
  weather?: CloudWeather;
  add?: Circle[];
  near?: [number, number];
  clear?: [number, number, number, number];
  seaY: number;
  exposure?: number;
  spread?: number;
  glow?: CloudGlow;
  quality?: CloudConfig['quality'];
  draw?: boolean;
}> = ({ weather = defaultWeather, add = [], near = defaultNear, clear, seaY, exposure = 1, spread = 1, glow, quality = defaultSceneQuality, draw = true }) => {
  useWriter(cloudSettingsSlot, resetCloudSettings);
  settings.weather = weather;
  settings.add = add;
  settings.near = near;
  settings.clear = clear ?? null;
  settings.seaY = seaY;
  settings.exposure = exposure;
  settings.spread = spread;
  settings.glow = glow ?? null;
  settings.quality = quality;
  settings.windSec = useSceneClockSec();
  const gl = useThree((s) => s.gl);
  const advance = useThree((s) => s.advance);
  const [release] = useState(() => {
    const handle = delayRender('Photon 云');
    let done = false;
    return () => {
      if (!done) continueRender(handle);
      done = true;
    };
  });
  useEffect(() => {
    // 只给确定的大气后期提供云参数时，不注册云层绘制步骤，也不改变水和半透明物的次序。
    if (!draw) {
      release();
      return;
    }
    const off = registerMidPass(gl, {
      order: 10,
      afterWater: () => true,
      draw: (ctx) => {
        // 试看 {"关": ["云"]}（anim trial list）：不画这一遍；云投到地形上的影子不归这里
        if (photonCloudsOn() && !trialOff('云')) drawPhotonClouds(ctx);
      },
    });
    cloudCanvases.set(gl, (cloudCanvases.get(gl) ?? 0) + 1);
    if (!terrainPending(gl)) advance(performance.now());
    release();
    return () => {
      off();
      cloudCanvases.set(gl, (cloudCanvases.get(gl) ?? 1) - 1);
    };
  }, [gl, advance, release, draw]);
  return null;
};
