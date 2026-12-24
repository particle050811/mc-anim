// 对射（2:2～4:2，一镜到底）：她的法术线逼着酒狐滑步拐弯，酒狐亮剑还手，两边的东西在半路上撞；酒狐两刀十字劈开大火球，砸得她退了几步，顺着扎在她翅膀上的那把剑瞬步到她跟前。现在是占位：逐镜的时刻、站位、机位写在数据根 run/酒狐第三版/打戏分镜-定稿.md，做的人把这个文件整个换掉。
import { starts, toCircle, toSalvo } from './交接.ts';
import { placeholder } from './占位.ts';
import type { Act } from './类型.ts';

export const salvo: Act = placeholder('对射', starts.salvo, starts.circle, toSalvo, toCircle);
