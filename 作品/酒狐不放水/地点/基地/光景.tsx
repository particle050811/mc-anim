// 基地的几种天色和整张画布：白天、傍晚、屋里、俯视平面、夜里。核对段和正片都用这一份。
import { useThree } from '@react-three/fiber';
import React from 'react';
import type { EnvDescription } from '@engine/light/环境.ts';
import { Environment } from '@engine/light/环境组件.tsx';
import overworldStyle from '@engine/light/画法/主世界.tsx';
import { overworld } from '@engine/light/维度.ts';
import type { V3 } from '@engine/core/坐标.ts';
import type { BaseLight } from './场景.tsx';

export type Mood = 'day' | 'dusk' | 'indoor' | 'plan' | 'night';
type MoodSpec = { sun: { azimuthDeg: number; elevationDeg: number }; intensity: number; visibility: number; exposure: number; light: BaseLight };
export const moods: Record<Mood, MoodSpec> = {
  day: { sun: { azimuthDeg: 212, elevationDeg: 34 }, intensity: 0.62, visibility: 1500, exposure: 0.92, light: { block: 4, glow: 1.3, floor: 0.12 } },
  dusk: { sun: { azimuthDeg: 250, elevationDeg: 9 }, intensity: 0.5, visibility: 1100, exposure: 1.05, light: { block: 5, glow: 2.2, floor: 0.05 } },
  indoor: { sun: { azimuthDeg: 212, elevationDeg: 34 }, intensity: 0.5, visibility: 1500, exposure: 1.1, light: { block: 6.5, glow: 1.05, floor: 0.42 } },
  plan: { sun: { azimuthDeg: 160, elevationDeg: 62 }, intensity: 0.5, visibility: 4000, exposure: 0.95, light: { block: 1.2, glow: 1, floor: 0.3 } },
  night: { sun: { azimuthDeg: 160, elevationDeg: 30 }, intensity: 0.05, visibility: 900, exposure: 1.6, light: { block: 5, glow: 2, floor: 0.05 } },
};

/** 天、日光、雾和曝光。eye 是镜头在场景里的位置 */
export const BaseSky: React.FC<{ mood: Mood; eye: V3; exposure?: number }> = ({ mood, eye, exposure }) => {
  const m = moods[mood];
  useThree().gl.toneMappingExposure = exposure ?? m.exposure;
  const description: EnvDescription = { dimension: overworld, 画法: '主世界', sun: m.sun, lightSpec: { tier: '主世界', intensity: m.intensity }, fog: { 种类: '指数平方', visibility: m.visibility }, cloud: { 种类: 'photon', seaLevel: 0 }, shadow: { far: 420 } };
  return <Environment description={description} 画法={overworldStyle} cameraPos={eye} eyeHeight={40} />;
};
