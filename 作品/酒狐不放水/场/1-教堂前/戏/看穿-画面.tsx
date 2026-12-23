// 看穿那一段自己的画面：Extra 画在画布里（三维，场景坐标），Overlay 盖在画布外面（二维）。这里画糊住她的那团烟：镜头就在烟里，近处淡出要比全场那套松得多，所以单独画。
import React from 'react';
import type { Cam } from '@engine/core/机位.ts';
import { ParticleNearFade } from '@库/特效/粒子面片.tsx';
import { DustPuffs } from '@库/特效/烟尘团.tsx';
import { b } from './交接.ts';
import { smoke } from './看穿.ts';

export const Extra: React.FC<{ t: number }> = ({ t }) => (t < b(15, 2.6) || t > b(18) ? null : <ParticleNearFade.Provider value={[0.25, 0.9]}><DustPuffs puffs={smoke} sec={t} /></ParticleNearFade.Provider>);
export const Overlay: React.FC<{ t: number; rig: Cam }> = () => null;
