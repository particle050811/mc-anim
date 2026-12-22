// 手书角色的摆动：每拍换一边，两拍一个来回，拍点上甩到位，带一点冲过头再回来。所有角色和血肉巨山都用它，全片一起晃（用户 12-07「始终跟随音乐摆动」）。
// 不用正弦：正弦在拍点上速度最慢，看着飘；这里拍前 lead 拍开始加速甩过去，正好在拍点到位，重音就落在画面上。
// 头、手、枝条用 delay 错后几十毫秒，身子先走、头后到。
import { beatPhase, beatSec, beatsAt } from './节拍.ts';

export type SwayOptions = {
  /** 比拍点晚多少秒到位（头、手跟着身子走） */
  delay?: number;
  /** 拍前多少拍起甩 */
  lead?: number;
  /** 冲过头的比例 */
  overshoot?: number;
  /** 真 = 先往另一边 */
  flip?: boolean;
};

/** −1～1：当前往哪一边歪了多少（冲过头时略超） */
export const sway = (sec: number, { delay = 0, lead = 0.42, overshoot = 0.16, flip = false }: SwayOptions = {}) => {
  const b = beatsAt(sec - delay);
  const i = Math.floor(b);
  const f = b - i;
  const side = (((i % 2) + 2) % 2 === 0 ? 1 : -1) * (flip ? -1 : 1);
  if (f > 1 - lead) {
    const u = (f - (1 - lead)) / lead;
    // 先慢后快，临到位略收，落点还带着速度
    const k = u * u * (3 - 2 * u) * 0.35 + u ** 1.7 * 0.65;
    return side * (1 - 2 * k);
  }
  return side * (1 + overshoot * Math.exp(-5.5 * f) * Math.sin(f * 12));
};

/** 拍点上往下一顿再弹起来：身子的竖向缩放 − 1（负 = 压扁），amount 是最深多少 */
export const beatSquash = (sec: number, amount = 0.04, delay = 0) => {
  const f = beatPhase(sec - delay);
  return -amount * Math.exp(-7 * f) * Math.cos(f * 11);
};

/** 走路的一步：每拍迈一步。lift 0～1 是抬脚离地的高度，stride 是这一步走完的比例（拍点落脚，落脚后停一下） */
export const stepAt = (sec: number, delay = 0) => {
  const b = beatsAt(sec - delay);
  const i = Math.floor(b);
  const f = b - i;
  const u = Math.min(1, Math.max(0, (f - 0.3) / 0.7));
  const stride = u * u * (3 - 2 * u);
  return { index: i, stride, travelled: i + stride, lift: Math.sin(Math.PI * u) };
};

/** 摆动的角速度，给甩动的枝条、发丝做拖尾用（每秒） */
export const swayVelocity = (sec: number, options?: SwayOptions) => {
  const h = beatSec * 0.02;
  return (sway(sec + h, options) - sway(sec - h, options)) / (2 * h);
};
