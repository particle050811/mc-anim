// 第 4 句日落的天：三维画布后面的一张 2D 画布（三维画布透明）。按海上的透视机位逐块算视线，取 天色.ts 的分档颜色，所以色带跟着镜头转、是硬边；
// 太阳本体与两圈硬边光圈直接复用 地点/天空.tsx 的 drawCelestialBody（全片统一画法，不画原版平滑光晕）。
// 原版画太阳是叠加混合，这里用 lighter。月亮这时在东边地平线下（镜头背后），不画；云不画（Agent 暂定：晴天，天上只有太阳）。
// 画布按成片分辨率建（页面尺寸 × 成片倍数），预览级由浏览器缩小。
import React, { useLayoutEffect, useRef } from 'react';
import { png } from '@engine/model/贴图.ts';
import { filmScale } from '@engine/三渲二/像素.ts';
import sunPng from 'asset:贴图/环境/太阳';
import { celestialTile, drawCelestialBody, sunBodyLength } from '../../地点/天空.tsx';
import { elevationAzimuthDiff, sunScreen, sightDir, type Perspective } from './编排.ts';
import { skyColorAt } from './天色.ts';

/** 天色一块多少成片像素：色带的边按这么大的台阶走 */
const tileSize = 8;

export type SunsetSkyProps = {
  machine: Perspective;
  /** 游戏刻（太阳的位置） */
  刻: number;
  width: number;
  height: number;
};

export const SunsetSky: React.FC<SunsetSkyProps> = ({ machine: rig, 刻: tick, width: width, height: height }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  const W = width * filmScale;
  const H = height * filmScale;
  useLayoutEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (!ctx) return;
    const bw = Math.ceil(W / tileSize);
    const bh = Math.ceil(H / tileSize);
    const img = new ImageData(bw, bh);
    for (let j = 0; j < bh; j++)
      for (let i = 0; i < bw; i++) {
        const { elevation, 差: azimuthDiff } = elevationAzimuthDiff(sightDir(rig, ((i + 0.5) * tileSize) / filmScale, ((j + 0.5) * tileSize) / filmScale, width, height));
        const c = skyColorAt(elevation, azimuthDiff);
        const o = (j * bw + i) * 4;
        img.data[o] = c[0];
        img.data[o + 1] = c[1];
        img.data[o + 2] = c[2];
        img.data[o + 3] = 255;
      }
    const small = document.createElement('canvas');
    small.width = bw;
    small.height = bh;
    small.getContext('2d')!.putImageData(img, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(small, 0, 0, bw * tileSize, bh * tileSize);

    const sun = sunScreen(rig, tick, width, height);
    if (!sun) return;
    const tex = png(sunPng);
    // 材质包的高清太阳是原版 32×32 的 k 倍：一个高清像素取整数个成片像素（m），本体照样 本体边 × k 个
    const k = tex.w / celestialTile;
    const m = Math.max(1, Math.round((sun.side * filmScale) / (sunBodyLength * k))); // 一个贴图像素几个成片像素
    const side = sunBodyLength * k * m;
    const x0 = Math.round(sun.x * filmScale - side / 2);
    const y0 = Math.round(sun.y * filmScale - side / 2);
    ctx.globalCompositeOperation = 'lighter';
    drawCelestialBody(ctx, tex, 1, 0, 0, x0, y0, m);
    ctx.globalCompositeOperation = 'source-over';
  });
  return <canvas ref={ref} width={W} height={H} style={{ position: 'absolute', left: 0, top: 0, width: width, height: height }} />;
};
