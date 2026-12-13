// 神匠锻铸之砧的十件追加工具。名字、图层顺序、逐刻帧序均由天陨四界工具栏配方读取。
// 直接从原图条取帧，保留 128 像素的氪金萝莉与 32 像素的砧板剑，绘制时才落进同一格。
import { mod } from '@engine/core/数学.ts';
import { png, type Png } from '@engine/model/贴图.ts';
import metadata from 'asset:数据/天陨/追加工具帧序';
import pickaxe from 'asset:贴图/天陨/追加工具/世界崩解之镐';
import sword from 'asset:贴图/天陨/追加工具/寰宇支配之剑';
import starlight from 'asset:贴图/天陨/追加工具/寰宇支配之剑星光';
import shovel from 'asset:贴图/天陨/追加工具/星球吞噬之铲';
import axe from 'asset:贴图/天陨/追加工具/自然荒芜之斧';
import hoe from 'asset:贴图/天陨/追加工具/地蕴复生之锄';
import skullfire from 'asset:贴图/天陨/追加工具/炽焰之啄颅剑';
import katar from 'asset:贴图/天陨/追加工具/红物质拳剑';
import morningStar from 'asset:贴图/天陨/追加工具/红物质钉头锤';
import loli from 'asset:贴图/天陨/追加工具/氪金萝莉';
import manaita from 'asset:贴图/天陨/追加工具/砧板剑';

const textures = {
  infinityPickaxe: [pickaxe],
  infinitySword: [sword, starlight],
  infinityShovel: [shovel],
  infinityAxe: [axe],
  infinityHoe: [hoe],
  skullfireSword: [skullfire],
  redKatar: [katar],
  redMorningStar: [morningStar],
  loliPickaxe: [loli],
  manaitaSword: [manaita],
} as const;
type ModKey = keyof typeof textures;
type Animation = { size: number; ticks: readonly number[] };
type Tool = { name: string; layers: readonly Animation[] };
const tools = metadata as unknown as Record<ModKey, Tool>;

export const modTools = (Object.keys(textures) as ModKey[]).map(key => {
  const { name, layers } = tools[key];
  if (layers.length !== textures[key].length) throw new Error(name + '的图层和原件不符');
  return { key, name, layers: textures[key], animation: layers };
});

// 砧板剑的帧序带重复帧。寰宇支配之剑的两层各自循环 30、56 刻，不能共用序号。
export function drawModLayers(
  ctx: CanvasRenderingContext2D, surface: (image: Png) => CanvasImageSource,
  layers: readonly string[], animation: readonly Animation[], sec: number,
) {
  const tick = Math.floor(sec * 20 + 1e-8);
  for (const [i, url] of layers.entries()) {
    const { size, ticks } = animation[i];
    const frame = ticks[mod(tick, ticks.length)];
    ctx.drawImage(surface(png(url)), 0, frame * size, size, size, 1, 1, 16, 16);
  }
}
