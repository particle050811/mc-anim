// 红圈（4:2～6:2）：她拿自己当饵站进陨石的落点，酒狐把剑升到她头顶落下来钉住两扇翅膀，陨石炸开的同一帧收刀转身一记居合，头一刀真伤。现在是占位：逐镜的时刻、站位、机位写在数据根 run/酒狐第三版/打戏分镜-定稿.md，做的人把这个文件整个换掉。
import { starts, toCircle, toTrio } from './交接.ts';
import { placeholder } from './占位.ts';
import type { Act } from './类型.ts';

export const circle: Act = placeholder('红圈', starts.circle, starts.trio, toCircle, toTrio);
