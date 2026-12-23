// 2D 那一镜从头到尾（纯函数）：给拍数，把这一刻该画的都交给画笔。from 是下单界面上那颗图标的位置，从那里接过来。各段接在一起的时刻写在各段自己的文件里。
import type { Brush } from './笔.ts';
import { paintDishes } from './八料.ts';
import { paintIngotsFrom } from './成锭.ts';
import { paintCrush } from './压缩.ts';
import { paintFarm, paintPress, type IconSpot } from './种田.ts';

export const paintJourney = (g: Brush, u: number, from: IconSpot) => {
  if (u < 0) paintPress(g, u, from);
  else if (u < 4.1) paintFarm(g, u, from);
  else if (u < 6) paintCrush(g, u);
  else if (u < 14) paintDishes(g, u);
  else paintIngotsFrom(g, u);
};
