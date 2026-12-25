// 小雪傀儡头边的红心：原版 icons.png 里的像素红心（用户 12-07：血条不要，两颗红心可以有），画在三维画面上面的二维层。
// 雪傀儡满血 4 点，从头到尾都画两格，掉了的留着空框，不许少一格（用户 12-22）。
// 每个贴图像素是一个 SVG 方块，放多大边都是硬的。坐标是页面像素（1280×720）；要贴着场景里某个点就用 heartSpot 换算。
import React, { useMemo } from 'react';
import type { Cam } from '@engine/core/机位.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, easeOutCubic } from '@engine/core/数学.ts';
import { hash2 } from '@engine/core/噪声.ts';
import { makeCamera, projectToPicture } from '@engine/core/three换算.ts';
import { png } from '@engine/model/贴图.ts';
import { beatPulse } from '../演出/节拍.ts';
import { sway } from '../演出/摆动.ts';

import icons from 'asset:贴图/雪原方块/icons';

/** 一颗心是 9×9 像素 */
export const heartCells = 9;
type Dot = { x: number; y: number; w: number; color: string };
const sprite = { outline: 16, flash: 25, full: 52, half: 61 } as const;
type SpriteName = keyof typeof sprite;
/** 原版空框的灰是给亮画面用的，暗镜头里和背景糊成一片，看着就像少了一格，提亮到这么多倍 */
const emptyLift = 1.9;
const cache = new Map<SpriteName, Dot[]>();
/** 图标上一颗心的像素，横着相邻同色的并成一条 */
const dots = (name: SpriteName): Dot[] => {
  let list = cache.get(name);
  if (list) return list;
  const image = png(icons);
  list = [];
  const lift = name === 'outline' || name === 'flash' ? emptyLift : 1;
  for (let y = 0; y < heartCells; y++) {
    let last: Dot | null = null;
    for (let x = 0; x < heartCells; x++) {
      const o = (y * image.w + sprite[name] + x) * 4;
      const color = `rgb(${[0, 1, 2].map((c) => Math.min(255, Math.round(image.px[o + c]! * lift))).join()})`;
      if (image.px[o + 3]! < 128) last = null;
      else if (last && last.color === color) last.w += 1;
      else list.push((last = { x, y, w: 1, color }));
    }
  }
  cache.set(name, list);
  return list;
};
const Sprite: React.FC<{ name: SpriteName; opacity?: number }> = ({ name, opacity = 1 }) => (
  <g opacity={opacity}>
    {dots(name).map((d) => (
      <rect key={`${d.x},${d.y}`} x={d.x} y={d.y} width={d.w} height={1} fill={d.color} />
    ))}
  </g>
);

/** 剩 left 点血时第 i 格心还剩多少，从右边那格掉起 */
const fillOf = (left: number, i: number) => (left >= i * 2 + 2 ? 'full' : left === i * 2 + 1 ? 'half' : 'empty');

/** 丢掉的红色像素一粒粒崩出去 */
const Shards: React.FC<{ keepHalf: boolean; k: number; seed: number }> = ({ keepHalf, k, seed }) => {
  const kept = keepHalf ? new Set(dots('half').flatMap((d) => Array.from({ length: d.w }, (_, i) => `${d.x + i},${d.y}`))) : new Set<string>();
  const t = easeOutCubic(k);
  return (
    <>
      {dots('full').flatMap((d) =>
        Array.from({ length: d.w }, (_, i) => {
          const x = d.x + i;
          if (kept.has(`${x},${d.y}`)) return null;
          const r = (n: number) => hash2(x * 13 + seed, d.y * 7, n);
          const dx = (x - 3.6 + (r(1) - 0.5) * 3) * (1.3 + 1.6 * r(2)) * t, dy = (d.y - 5.5 + (r(3) - 0.5) * 3) * 1.5 * t + 13 * k * k;
          const size = 1 - 0.55 * clamp01((k - 0.45) / 0.55);
          return <rect key={`${x},${d.y}`} x={-size / 2} y={-size / 2} width={size} height={size} fill={k < 0.12 ? '#ffffff' : d.color} transform={`translate(${x + 0.5 + dx} ${d.y + 0.5 + dy}) rotate(${(r(4) - 0.5) * 260 * k})`} opacity={1 - clamp01((k - 0.7) / 0.3)} />;
        }),
      )}
    </>
  );
};

export type HeartsProps = {
  /** 全片秒 */
  film: number;
  /** 剩几点血，满血 4（两颗心） */
  left: 0 | 1 | 2 | 3 | 4;
  /** 左右两格丢掉的那部分各碎到哪一步 0～1：0 = 还没碎，仍画着整颗；不写 = 早就没了 */
  shatter?: readonly [number, number];
  /** 一排心的中心（页面像素） */
  at: readonly [number, number];
  /** 一个图标像素多大（页面像素），一颗心宽 9 倍 */
  pixel: number;
  /** 整排歪几度 */
  tilt?: number;
  /** 逐拍跳多高（图标像素） */
  hop?: number;
  /** 血少时一亮一暗：0 一直亮着，1 暗到只剩三成亮 */
  blink?: number;
  opacity?: number;
};

export const Hearts: React.FC<HeartsProps> = ({ film, left, shatter, at, pixel, tilt = 0, hop = 1.6, blink = 0, opacity = 1 }) => {
  const step = heartCells - 1 + 0.6;
  const width = step + heartCells;
  const pad = 18;
  // 归零后让红光与心跳一起停，避免两个空框在切入地缝前又跳一下。
  const empty = left === 0 && (!shatter || shatter.every((k) => k === 1));
  const pulse = empty ? 0 : beatPulse(film, 4.5), lean = sway(film), dim = 1 - 0.7 * blink * (1 - pulse);
  // 掉血那一下框闪一下白，和原版一样
  const struck = shatter?.some((k) => k > 0 && k < 0.22);
  const box = useMemo(() => ({ position: 'absolute' as const, overflow: 'visible' as const }), []);
  return (
    <svg
      width={(width + pad * 2) * pixel}
      height={(heartCells + pad * 2) * pixel}
      viewBox={`${-pad} ${-pad} ${width + pad * 2} ${heartCells + pad * 2}`}
      shapeRendering="crispEdges"
      style={{ ...box, left: at[0] - (width / 2 + pad) * pixel, top: at[1] - (heartCells / 2 + pad) * pixel, transform: `rotate(${tilt}deg)`, opacity, filter: empty ? 'none' : `drop-shadow(0 0 ${pixel * (1.2 + 1.6 * pulse)}px rgba(255, 40, 60, ${0.35 + 0.4 * pulse}))` }}
    >
      {[0, 1].map((i) => {
        // 两颗轮着跳：这一拍一颗高一颗低，落点压扁
        const up = hop * pulse * (0.68 + 0.32 * (i ? -lean : lean));
        const flat = 1 + 0.16 * pulse;
        const fill = fillOf(left, i), k = shatter?.[i];
        return (
          <g key={i} transform={`translate(${i * step + heartCells / 2} ${heartCells - up}) scale(${flat} ${1 / flat}) translate(${-heartCells / 2} ${-heartCells})`}>
            <Sprite name={struck ? 'flash' : 'outline'} />
            {k === 0 ? <Sprite name="full" /> : fill === 'empty' ? null : <Sprite name={fill} opacity={dim} />}
            {k !== undefined && k > 0 && k < 1 && <Shards keepHalf={fill === 'half'} k={k} seed={i * 97 + 5} />}
          </g>
        );
      })}
    </svg>
  );
};

/** 场景里一点落在页面哪（像素），给 at 用；scale 是那里 1 米占几个页面像素，用来定 pixel */
export const heartSpot = (cam: Cam, point: V3, page: { width: number; height: number }) => {
  const camera = makeCamera(cam, page.width, page.height);
  const p = projectToPicture(camera, point, page.width, page.height);
  const focal = (page.width / 2 / 18) * cam.lens;
  return { at: [p.x, p.y] as [number, number], scale: focal / Math.max(p.depth, 0.1) };
};
