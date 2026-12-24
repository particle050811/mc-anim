// 大招（14:0～17:0）：她把结界甩出去罩住酒狐，酒狐刀扎地面从裂缝里掉下去；结界攥紧里头是空的，背后伸出两把刀绞她，只有灰烟；次元斩·绝铺满全屏，收鞘碎掉，烟散开她原地没动，掸了掸肩。现在是占位：逐镜的时刻、站位、机位写在数据根 run/酒狐第三版/打戏分镜-定稿.md，做的人把这个文件整个换掉。
import { starts, toFinale, toReveal } from './交接.ts';
import { placeholder } from './占位.ts';
import type { Act } from './类型.ts';

export const finale: Act = placeholder('大招', starts.finale, starts.reveal, toFinale, toReveal);
