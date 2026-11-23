// 魂符：车万女仆（touhoulittlemaid 1.5.3）的 touhou_little_maid:smart_slab（jar 的 zh_cn.json：「魂符」，「可重复使用的工具，右击释放/捕捉女仆」）。
// 原文：第 1 章国库开箱「魂符+1」，第 2 章「放下魂符，一只可爱的酒狐就这样被召唤了出来」，第 4 章「九胡，进魂符吧」。
// 6-3-7（魂符收九胡）已删（用户 10-05 让九胡留在扫帚上），正式段没用到，模型留着给设定图、核对（核对-魂符）。
// 照抄 jar（取材配方「魂符」）：两种状态各一个 item/generated 物品模型，16×16 贴图挤出 1 像素厚：
// - 空（smart_slab_empty）：没装女仆，土黄色的石板，四角嵌红宝石；
// - 有女仆（smart_slab_has_maid）：赭红石板上流动着蓝色的魔力纹，贴图是 7 帧竖排的动画（16×112，mcmeta frametime 2 = 每帧 2 刻 = 0.1 秒）。
// 坐标：物品空间，贴图正面朝 +Z、上 = +Y，整张图 1 格见方、中心在原点（engine/model/物品贴图.tsx）。拿在手上照 item/generated 的显示变换（DISPLAY.generated）。
import React from 'react';
import { ItemSprite } from '../../engine/model/物品贴图.tsx';
import { crop, png, type Png } from '../../engine/model/贴图.ts';
import emptyPng from 'asset:贴图/物品/魂符/空';
import hasMaidPng from 'asset:贴图/物品/魂符/有女仆';

const emptyTex = png(emptyPng);
const hasMaidTex = png(hasMaidPng);
const frames: Png[] = Array.from({ length: hasMaidTex.h / 16 }, (_, i) => ({ w: 16, h: 16, px: crop(hasMaidTex, 0, i * 16, 16) }));
export const SOUL_CHARM = { frameCount: frames.length, frameSec: 0.1 };

// hasMaid：显示装了女仆的样子；sec：动画时间（魔力纹每 0.1 秒换一帧）
export const SoulCharm: React.FC<{ hasMaid?: boolean; sec?: number; emissive?: number }> = ({ hasMaid = false, sec = 0, emissive }) => {
  const tex = hasMaid ? frames[Math.floor(Math.max(0, sec) / SOUL_CHARM.frameSec) % frames.length]! : emptyTex;
  return <ItemSprite layers={[{ tex }]} emissive={emissive} />;
};
