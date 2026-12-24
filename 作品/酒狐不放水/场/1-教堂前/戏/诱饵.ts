// 诱饵（9:0～10:1）：她从场子中间钻出来，把酒狐的剑插在自己脚尖前当饵；酒狐闪过来，结界和六根柱子一起撑开，把人钉住烧；她踩断那把剑、攒黑光，酒狐顺着西边那把她早忘了的剑闪走。现在是占位：逐镜的时刻、站位、机位写在数据根 run/酒狐第三版/打戏分镜-定稿.md，做的人把这个文件整个换掉。
import { starts, toBait, toDraw } from './交接.ts';
import { placeholder } from './占位.ts';
import type { Act } from './类型.ts';

export const bait: Act = placeholder('诱饵', starts.dual, starts.draw, toBait, toDraw);
