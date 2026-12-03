// 动态光池 `FxLightPool`：特效（爆炸、刀光、招架闪光、音爆、传送）把周围照亮用的点光源，画布里固定挂 size 盏，按亮度挑最亮的几盏点上，其余亮度 0。
// 为什么固定盏数：three 的灯数一变，所有受光材质（地形、人、碎块）都要重编着色器，一帧卡几百毫秒，打斗里灯一闪一灭就是一次；固定挂着只改位置和亮度。
// 用法：各特效模块导出「这一刻有哪些灯」（FxLight[]，场景坐标、Z 朝上，放在和方块网格同一层的组里），画面把各路的灯并起来交给池子。纯数据的挑法在 pickFxLights，可在 Node 里测。
import React from 'react';
import type { V3 } from '@engine/core/坐标.ts';

export type FxLight = {
  at: V3;
  /** sRGB 色串，如 '#ffd9a0' */
  color: string;
  /** three 点光源的亮度（同 <pointLight intensity>）；0 或负的不点 */
  intensity: number;
  /** 照多远（米，three 的 distance：到这里衰减到 0） */
  distance: number;
  decay?: number;
};

/** 一帧最多点几盏（爆炸、刀光、音爆同时在的上限；再多照不出区别，片元着色器每盏都要算） */
export const FX_LIGHT_POOL_SIZE = 6;

/** 挑这一帧点哪几盏：按亮度 × 照得到的距离排，取前 size 盏（不足的补 0 亮度的空灯） */
export const pickFxLights = (lights: readonly FxLight[], size = FX_LIGHT_POOL_SIZE): (FxLight | undefined)[] => {
  const lit = lights.filter((l) => l.intensity > 0).sort((a, b) => b.intensity * b.distance - a.intensity * a.distance);
  return Array.from({ length: size }, (_, i) => lit[i]);
};

export const FxLightPool: React.FC<{ lights: readonly FxLight[]; size?: number }> = ({ lights, size = FX_LIGHT_POOL_SIZE }) => (
  <>
    {pickFxLights(lights, size).map((l, i) =>
      l ? (
        <pointLight key={i} position={l.at} color={l.color} intensity={l.intensity} distance={l.distance} decay={l.decay ?? 2} />
      ) : (
        <pointLight key={i} position={[0, 0, -1e4]} intensity={0} distance={1} decay={2} />
      ),
    )}
  </>
);
