// 手书角色的摆动：像钟摆，两拍一个来回，拍点上荡到头、两拍中间过中线，一刻不停。所有角色和血肉巨山都用它，全片一起晃（用户 12-07「始终跟随音乐摆动」）。
// 照参考片 BV1TkhX6VEvz 逐帧量的：它的人就是这么慢慢歪过去再歪回来。甩到位就定住等下一拍，看着是卡顿（用户 12-22）。
// 头、手、枝条用 delay 错后几十毫秒，身子先走、头后到。
import { lerp, smoothstep } from '@engine/core/数学.ts';
import { hash2 } from '@engine/core/噪声.ts';
import { beatSec, beatsAt } from './节拍.ts';

export type SwayOptions = {
  /** 比拍点晚多少秒荡到头（头、手跟着身子走） */
  delay?: number;
  /** 真 = 先往另一边 */
  flip?: boolean;
};

/** −1～1：当前往哪一边歪了多少 */
export const sway = (sec: number, { delay = 0, flip = false }: SwayOptions = {}) => Math.cos(Math.PI * beatsAt(sec - delay)) * (flip ? -1 : 1);

/** 拍点上往下沉、两拍中间提起来：身子的竖向缩放 − 1（负 = 压扁），amount 是一沉一提总共多少 */
export const beatSquash = (sec: number, amount = 0.04, delay = 0) => -0.5 * amount * Math.cos(2 * Math.PI * beatsAt(sec - delay));

/**
 * 花草自己的晃，约 −1～1：每一株快慢、先后、大小都不一样，一阵一阵的，不跟拍子（用户 12-22「每朵花、每棵草都有自己的动画动作」，一起晃很诡异）。
 * seed 给每一株一个不同的数，period 是大约几秒一个来回
 */
export const ownSway = (sec: number, seed: number, period = 2.6) => {
  const r = (k: number) => hash2(Math.round(seed * 977), k, 41), turn = Math.PI * 2;
  const slow = period * lerp(0.7, 1.5, r(1)), quick = slow * lerp(0.31, 0.46, r(2));
  const gust = 0.68 + 0.32 * Math.sin(turn * (sec / (slow * lerp(2.1, 3.7, r(3))) + r(4)));
  return gust * (0.76 * Math.sin(turn * (sec / slow + r(5))) + 0.24 * Math.sin(turn * (sec / quick + r(6))));
};

/** 眼睛乱瞟：隔 every 秒左右换个地方看，每只错开，换的时候零点二秒转过去，不是一帧跳过去。左右、上下各 −1～1 */
export const glance = (sec: number, seed: number, every = 1): [number, number] => {
  const t = sec / every + hash2(Math.round(seed * 977), 1, 43) * 9, i = Math.floor(t), k = smoothstep(0, Math.min(0.5, 0.2 / every), t - i);
  const look = (axis: number) => lerp(hash2(Math.round(seed * 977), i - 1, 44 + axis), hash2(Math.round(seed * 977), i, 44 + axis), k) * 2 - 1;
  return [look(0), look(1)];
};

// 阵风：几秒涨起来、几秒落下去，两个长短不一的周期叠着，不跟拍子。一拍一阵的话整屏雪跟着一顿一顿（用户 12-22）
const gusts = [[4.7, 0.9, 0.6], [2.9, 4.1, 0.4]] as const;
/** 这一刻风大到几成 0～1 */
export const gustAt = (sec: number) => gusts.reduce((sum, [long, from, share]) => sum + share * (0.5 + 0.5 * Math.sin((Math.PI * 2 * sec) / long + from)), 0);
/** 风吹过几秒的路：风速在平时的 1 ± amount/2 之间慢慢变。写成式子，切镜、跳着渲都接得上 */
export const gustSec = (sec: number, amount = 0.36) => gusts.reduce((sum, [long, from, share]) => sum - ((amount * share * long) / (Math.PI * 4)) * Math.cos((Math.PI * 2 * sec) / long + from), sec);

/** 走路的一步：每拍迈一步，拍点落脚。lift 0～1 是抬脚离地的高度，stride 是这一步走完的比例：落脚那一下只慢一点，身子不停 */
export const stepAt = (sec: number, delay = 0) => {
  const b = beatsAt(sec - delay), i = Math.floor(b), f = b - i;
  const stride = f - (0.4 * Math.sin(2 * Math.PI * f)) / (2 * Math.PI);
  return { index: i, stride, travelled: i + stride, lift: Math.sin(Math.PI * f) ** 2 };
};

/** 摆动的角速度，给甩动的枝条、发丝做拖尾用（每秒） */
export const swayVelocity = (sec: number, options?: SwayOptions) => {
  const h = beatSec * 0.02;
  return (sway(sec + h, options) - sway(sec - h, options)) / (2 * h);
};
