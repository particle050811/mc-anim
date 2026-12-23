// 锻刀用到的图：十八件部件（无尽那几件是动图）、无尽锭、左边工具格的拔刀剑图标。都是从图集里切出来的 Png，二维界面和三维聚合用同一份。
import { lerp, mod } from '@engine/core/数学.ts';
import { png, type Png } from '@engine/model/贴图.ts';
import iconsPng from 'asset:贴图/锻刀/刀图标';
import partsPng from 'asset:贴图/锻刀/部件';
import ingotPng from 'asset:贴图/物品/无尽/infinity_ingot';
import { animatedRows } from './部件表.ts';
import { handoverAt } from './时刻.ts';

const cut = (sheet: Png, x: number, y: number, size: number): Png => {
  const px = new Uint8Array(size * size * 4);
  for (let row = 0; row < size; row++) px.set(sheet.px.subarray(((y + row) * sheet.w + x) * 4, ((y + row) * sheet.w + x + size) * 4), row * size * 4);
  return { w: size, h: size, px };
};
const kept = new Map<string, Png>();
const once = (key: string, make: () => Png) => { let p = kept.get(key); if (!p) kept.set(key, (p = make())); return p; };

/** ticex 的 infinity_medium.png.mcmeta：[第几帧, 停几刻]，相邻两帧之间插值 */
const timeline = [[0, 3], [1, 3], [2, 3], [3, 2], [4, 2], [5, 1], [6, 1], [7, 1], [8, 1], [7, 1], [6, 1], [5, 1], [4, 2], [3, 2], [2, 3], [1, 3]] as const;
const cycle = timeline.reduce((n, [, ticks]) => n + ticks, 0);
/** 第几行的部件在这一刻的样子。无尽每秒走二十刻，别的材料不动 */
export const partSprite = (row: number, sec: number): Png => {
  const sheet = png(partsPng), frame = (i: number) => cut(sheet, i * 16, row * 16, 16);
  if (!animatedRows.includes(row)) return once(`${row}`, () => frame(0));
  const tick = mod(Math.floor(sec * 20), cycle);
  return once(`${row}:${tick}`, () => {
    let i = 0, into = tick;
    while (into >= timeline[i]![1]) into -= timeline[i++]![1];
    const a = frame(timeline[i]![0]), b = frame(timeline[(i + 1) % timeline.length]![0]), k = into / timeline[i]![1];
    return { w: 16, h: 16, px: a.px.map((v, j) => (j % 4 === 3 ? v : Math.round(lerp(v, b.px[j]!, k)))) };
  });
};

/** 部件外面一圈一像素的描边（白的，颜色由画的人乘），比原图四边各多一像素；filled 连里面一起填，当剪影 */
export const outlineSprite = (row: number, filled = false): Png => once(`${filled ? 'shape' : 'rim'}:${row}`, () => {
  const tex = partSprite(row, 0), px = new Uint8Array(18 * 18 * 4), solid = (x: number, y: number) => x >= 0 && y >= 0 && x < 16 && y < 16 && tex.px[(y * 16 + x) * 4 + 3]! > 0;
  for (let y = 0; y < 18; y++) for (let x = 0; x < 18; x++) {
    const inside = solid(x - 1, y - 1), edge = solid(x - 2, y - 1) || solid(x, y - 1) || solid(x - 1, y - 2) || solid(x - 1, y);
    if (inside ? filled : edge) px.fill(255, (y * 18 + x) * 4, (y * 18 + x) * 4 + 4);
  }
  return { w: 18, h: 18, px };
});

/** 无尽锭：动图两刻一帧。合成那段收在第 0 帧，这里从第 0 帧接着走 */
export const ingotSprite = (sec: number): Png => {
  const f = Math.floor(Math.max(0, sec - handoverAt) * 10) % 9;
  return once(`ingot:${f}`, () => cut(png(ingotPng), 0, f * 16, 16));
};

/** 拔刀剑图标：基础刀五把、重锋的命名刀二十六把、无尽拔刀剑模组的两把，末一把就是要打的这把 */
export const bladeIcons = 33;
export const bladeIcon = (i: number): Png => once(`icon:${i}`, () => cut(png(iconsPng), (i % 6) * 128, Math.floor(i / 6) * 128, 128));
