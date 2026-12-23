// 世界斩那一段自己的画面：Extra 画在画布里（三维，场景坐标），Overlay 盖在画布外面（二维，反色帧、屏幕裂纹这类）。别的段用不到的特效、道具写在这里。
import React from 'react';
import type { Cam } from '@engine/core/机位.ts';

export const Extra: React.FC<{ t: number }> = () => null;
export const Overlay: React.FC<{ t: number; rig: Cam }> = () => null;
