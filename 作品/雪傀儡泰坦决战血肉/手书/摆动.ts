// 手书角色的摆动：像钟摆，两拍一个来回，拍点上荡到头。所有角色和血肉巨山都用它，全片一起晃（用户 12-07「始终跟随音乐摆动」）。
// 两种走法掺着用：参考片 BV1TkhX6VEvz 是匀匀地歪过去再歪回来；另一种临近拍点才甩过去，到位带一点冲过头。
// 头、手、枝条用 delay 错后几十毫秒，身子先走、头后到。这里的函数都收演戏的钟，自己换回真实时间。
import { lerp, smoothstep } from '@engine/core/数学.ts';
import { hash2 } from '@engine/core/噪声.ts';
import { beatSec, beatsAt, realSec } from './节拍.ts';

/** 「临近拍点才甩过去、到位停一下」占几成，摇摆、一沉一弹、走步都用它 */
const landing = 0.55;

export type SwayOptions = {
  /** 比拍点晚多少秒荡到头（头、手跟着身子走） */
  delay?: number;
  /** 真 = 先往另一边 */
  flip?: boolean;
};

/** 甩过去花多少拍 */
const swingLong = 0.44;
/** −1～1：当前往哪一边歪了多少（冲过头时略超） */
export const sway = (act: number, { delay = 0, flip = false }: SwayOptions = {}) => {
  const b = beatsAt(realSec(act) - delay), i = Math.floor(b), f = b - i, u = (f - 1 + swingLong) / swingLong;
  const side = i % 2 === 0 ? 1 : -1, snap = u > 0 ? 1 - 0.7 * u * u * (3 - 2 * u) - 1.3 * u ** 1.7 : 1 + 0.16 * Math.exp(-5.5 * f) * Math.sin(12 * f);
  return lerp(Math.cos(Math.PI * b), side * snap, landing) * (flip ? -1 : 1);
};

/** 拍点上往下沉、弹起来：身子的竖向缩放 − 1（负 = 压扁），amount 是最深多少 */
export const beatSquash = (act: number, amount = 0.04, delay = 0) => {
  const b = beatsAt(realSec(act) - delay), f = b - Math.floor(b), stamp = Math.max(Math.exp(-7 * f) * Math.cos(11 * f), smoothstep(0.88, 1, f));
  return -amount * lerp(0.5 * Math.cos(2 * Math.PI * b), stamp, landing);
};

/**
 * 花草自己的晃，约 −1～1：每一株快慢、先后、大小都不一样，一阵一阵的，不跟拍子（用户 12-22「每朵花、每棵草都有自己的动画动作」，一起晃很诡异）。
 * seed 给每一株一个不同的数，period 是大约几秒一个来回
 */
export const ownSway = (act: number, seed: number, period = 2.6) => {
  const sec = realSec(act), r = (k: number) => hash2(Math.round(seed * 977), k, 41), turn = Math.PI * 2;
  const slow = period * lerp(0.7, 1.5, r(1)), quick = slow * lerp(0.31, 0.46, r(2));
  const gust = 0.68 + 0.32 * Math.sin(turn * (sec / (slow * lerp(2.1, 3.7, r(3))) + r(4)));
  return gust * (0.76 * Math.sin(turn * (sec / slow + r(5))) + 0.24 * Math.sin(turn * (sec / quick + r(6))));
};

/** 眼睛乱瞟：隔 every 秒左右换个地方看，每只错开，换的时候零点二秒转过去，不是一帧跳过去。左右、上下各 −1～1 */
export const glance = (act: number, seed: number, every = 1): [number, number] => {
  const t = realSec(act) / every + hash2(Math.round(seed * 977), 1, 43) * 9, i = Math.floor(t), k = smoothstep(0, Math.min(0.5, 0.2 / every), t - i);
  const look = (axis: number) => lerp(hash2(Math.round(seed * 977), i - 1, 44 + axis), hash2(Math.round(seed * 977), i, 44 + axis), k) * 2 - 1;
  return [look(0), look(1)];
};

// 阵风：几秒涨起来、几秒落下去，两个长短不一的周期叠着，不跟拍子。一拍一阵的话整屏雪跟着一顿一顿（用户 12-22）。这两个收真实时间
const gusts = [[4.7, 0.9, 0.6], [2.9, 4.1, 0.4]] as const;
/** 这一刻风大到几成 0～1 */
export const gustAt = (sec: number) => gusts.reduce((sum, [long, from, share]) => sum + share * (0.5 + 0.5 * Math.sin((Math.PI * 2 * sec) / long + from)), 0);
/** 风吹过几秒的路：风速在平时的 1 ± amount/2 之间慢慢变。写成式子，切镜、跳着渲都接得上 */
export const gustSec = (sec: number, amount = 0.36) => gusts.reduce((sum, [long, from, share]) => sum - ((amount * share * long) / (Math.PI * 4)) * Math.cos((Math.PI * 2 * sec) / long + from), sec);

/** 走路的一步：每拍迈一步，拍点落脚。lift 0～1 是抬脚离地的高度，stride 是这一步走完的比例：落脚那一下身子慢下来 */
export const stepAt = (act: number, delay = 0) => {
  const b = beatsAt(realSec(act) - delay), i = Math.floor(b), f = b - i;
  const stride = f - (lerp(0.4, 1, landing) * Math.sin(2 * Math.PI * f)) / (2 * Math.PI);
  return { index: i, stride, travelled: i + stride, lift: Math.sin(Math.PI * f) ** 2 };
};

/** 摆动的角速度，给甩动的枝条、发丝做拖尾用（演戏的钟每秒） */
export const swayVelocity = (act: number, options?: SwayOptions) => {
  const h = beatSec * 0.02;
  return (sway(act + h, options) - sway(act - h, options)) / (2 * h);
};
