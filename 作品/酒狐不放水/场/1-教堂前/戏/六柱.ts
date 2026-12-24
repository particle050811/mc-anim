// 六柱（11:2.8～14:0）：酒狐双刀绕着她拆柱子，她在正中间不挪步，拿法术一根根护；最后一根是她自己把悬着的陨石拽下来砸的，被剑骗了；六根全断，护甲只暗到脚边一点，没灭。现在是占位：逐镜的时刻、站位、机位写在数据根 run/酒狐第三版/打戏分镜-定稿.md，做的人把这个文件整个换掉。
import { starts, toFinale } from './交接.ts';
import { toRing } from './抽刀.ts';
import { placeholder } from './占位.ts';
import type { Act } from './类型.ts';

export const ring: Act = placeholder('六柱', starts.ring, starts.finale, toRing, toFinale);
