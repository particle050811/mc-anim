// 2D 那一镜排动作用的小函数（纯函数）：时间都是拍，从世界被压扁那一下算 0，写作 u。
import { clamp01 } from '@engine/core/数学.ts';

/** u 在 a→b 走到几成（夹住） */
export const span = (u: number, a: number, b: number) => clamp01((u - a) / (b - a));
/** 冲过头再弹回来，到位 */
export const pop = (x: number, over = 1.9) => { const k = clamp01(x) - 1; return 1 + (over + 1) * k ** 3 + over * k ** 2; };
/** 越走越快、越走越慢 */
export const rush = (x: number, p = 3) => clamp01(x) ** p;
export const settle = (x: number, p = 3) => 1 - (1 - clamp01(x)) ** p;
/** 挨了一下以后的颤：age 是几拍以前挨的，没挨到是 0 */
export const thud = (age: number, freq = 4, decay = 7) => (age < 0 ? 0 : Math.exp(-decay * age) * Math.cos(age * freq * Math.PI * 2));
/** 一下亮起来再暗下去：age 几拍以前亮的 */
export const flash = (age: number, decay = 6) => (age < 0 ? 0 : Math.exp(-decay * age));
