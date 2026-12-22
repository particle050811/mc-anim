// 舞台脚下多高：生物、脚印按它落在地形顶面上。i、j 是舞台坐标的整格，返回比舞台原点高多少米。
import type { stages } from './舞台表.ts';

export const groundUnder = (_stage: keyof typeof stages) => (_i: number, _j: number): number => 0;
