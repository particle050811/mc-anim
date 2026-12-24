// 三柱（6:2～9:0）：她立起三根黑曜石柱，锁链拴在身上，刀砍不动了；酒狐看见刀磕到柱子她身上的纹就闪，一刀次元斩三根全裂，链子回抽了她一下；她学会了看剑，带着剑化烟钻进地里。现在是占位：逐镜的时刻、站位、机位写在数据根 run/酒狐第三版/打戏分镜-定稿.md，做的人把这个文件整个换掉。
import { starts, toBait, toTrio } from './交接.ts';
import { placeholder } from './占位.ts';
import type { Act } from './类型.ts';

export const trio: Act = placeholder('三柱', starts.trio, starts.dual, toTrio, toBait);
