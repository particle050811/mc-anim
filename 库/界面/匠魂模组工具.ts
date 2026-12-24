// 神匠锻铸之砧工具栏里另接的十件模组工具：无尽贪婪五件、最终之剑、等价交换两件、氪金萝莉、砧板剑。名字、图层次序、逐刻帧序由取材配方「天陨四界工具栏」读原包得来。
// 直接从原图条取帧：氪金萝莉是 128 像素，最终之剑、砧板剑是 32 像素，画的时候才落进同一格。
import { mod } from '@engine/core/数学.ts';
import { png, type Png } from '@engine/model/贴图.ts';
import metadata from 'asset:数据/天陨/追加工具帧序';
import pickaxe from 'asset:贴图/天陨/追加工具/世界崩解之镐';
import sword from 'asset:贴图/天陨/追加工具/寰宇支配之剑';
import starlight from 'asset:贴图/天陨/追加工具/寰宇支配之剑星光';
import shovel from 'asset:贴图/天陨/追加工具/星球吞噬之铲';
import axe from 'asset:贴图/天陨/追加工具/自然荒芜之斧';
import hoe from 'asset:贴图/天陨/追加工具/地蕴复生之锄';
import lastSword from 'asset:贴图/天陨/追加工具/最终之剑';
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
  lastSword: [lastSword],
  redKatar: [katar],
  redMorningStar: [morningStar],
  loliPickaxe: [loli],
  manaitaSword: [manaita],
} as const;
type ModKey = keyof typeof textures;
type Animation = { size: number; ticks: readonly number[] };
const tools = metadata as unknown as Record<ModKey, { name: string; layers: readonly Animation[] }>;

export const modTools = (Object.keys(textures) as ModKey[]).map((key) => {
  const { name, layers } = tools[key];
  if (layers.length !== textures[key].length) throw new Error(`${name}的图层和原件不符`);
  return { key, name, layers: textures[key] as readonly string[], animation: layers };
});

/** 砧板剑的帧序带重复帧；寰宇支配之剑的两层各自循环 30、56 刻，不能共用序号 */
export const drawModLayers = (ctx: CanvasRenderingContext2D, surface: (image: Png) => CanvasImageSource, layers: readonly string[], animation: readonly Animation[], sec: number) => {
  const tick = Math.floor(sec * 20 + 1e-8);
  for (const [i, url] of layers.entries()) {
    const { size, ticks } = animation[i]!;
    ctx.drawImage(surface(png(url)), 0, ticks[mod(tick, ticks.length)]! * size, size, size, 1, 1, 16, 16);
  }
};
