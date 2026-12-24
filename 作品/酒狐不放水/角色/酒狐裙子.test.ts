// 裙底不能露（九胡.tsx 文件头，用户 10-06）：不管什么姿势、从哪边平着拍还是略微仰着拍。用 酒狐裙底.ts 从四周打光线量，画面用的就是这里的骨骼和布。
import { describe, expect, it } from 'vitest';
import { danceEndSec } from '@库/角色/亚波伦/动作/忘情牛肉面时长.ts';
import { demos } from '../核对/酒狐动作/示范.ts';
import { foxFlow, skirtKey, type FoxMoment } from './酒狐飘动.ts';
import { foxBones, foxStance } from './酒狐骨骼.ts';
import { foxPoses } from './酒狐姿势.ts';
import { exposure } from './酒狐裙底.ts';
import { restNodes, skirtCols } from './酒狐裙子.ts';
import { foxDance, foxDanceFlow } from './酒狐舞.ts';

/** 四周二十四个方向，平视和仰 10 度；露得最多的那个方向露几成 */
const around = [0, -10].flatMap((e) => Array.from({ length: 24 }, (_, i) => [i * 15, e] as const));
const worst = (m: FoxMoment, flow: ReturnType<typeof foxFlow>) => Math.max(...exposure(foxStance(m.loc, m.yaw, m.pose), { ...foxBones(m.pose), ...flow }, flow[skirtKey]!.pos!, around).map((x) => x.under));
const framesOf = (d: (typeof demos)[number], step: number) => Array.from({ length: Math.floor((d.every * d.cells) / step) }, (_, i) => d.from + (i * step) / 60);

describe('酒狐的裙子', () => {
  it('踩着地的姿势，哪个方向都看不见裙底', () => {
    for (const [name, pose] of Object.entries(foxPoses).filter(([, p]) => p.ground === 1)) { const m: FoxMoment = { loc: [0, 0, 0], yaw: 0, pose }; expect(worst(m, foxFlow(() => m, 0)), name).toBe(0); }
  });
  it('动起来：在地上最多闪过二十分之一，腾空、空翻、急停最多闪过五分之一，平均不到三十分之一', () => {
    for (const d of demos) {
      const seen = framesOf(d, 3).map((t) => worst(d.at(t), foxFlow(d.at, t, d.wind)));
      expect(Math.max(...seen), d.name).toBeLessThanOrEqual(/站着|跑|转/.test(d.name) ? 0.05 : 0.2);
      expect(seen.reduce((a, b) => a + b, 0) / seen.length, d.name).toBeLessThan(1 / 30);
    }
  });
  it('结算那支舞：平视到仰 20 度，哪个方向都看不见裙底', () => {
    const lower = [0, -10, -20].flatMap((e) => Array.from({ length: 24 }, (_, i) => [i * 15, e] as const));
    for (let t = 0; t < danceEndSec; t += 1 / 15) { const flow = foxDanceFlow(t); expect(Math.max(...exposure({ loc: [0, 0, 0], yaw: 0 }, { ...foxDance(t), ...flow }, flow[skirtKey]!.pos!, lower).map((x) => x.under)), `第 ${t.toFixed(2)} 秒`).toBe(0); }
  });
  it('布不拉断：身前、两侧每一节不超过原来的 1.6 倍', () => {
    const tall = (n: ArrayLike<number>, i: number) => Math.hypot(...[0, 1, 2].map((k) => n[i * 3 + k]! - n[(i - skirtCols) * 3 + k]!));
    // 前后正中那几列往两腿中间收，藏在里面，不算
    const shown = [2, 3, 4, 10, 11, 12].flatMap((c) => [1, 2, 3].map((r) => r * skirtCols + c));
    for (const d of demos) for (const t of framesOf(d, 3)) { const n = foxFlow(d.at, t, d.wind)[skirtKey]!.pos!; for (const i of shown) expect(tall(n, i) / tall(restNodes, i), `${d.name} ${t.toFixed(2)} 第 ${i} 点`).toBeLessThan(1.6); }
  });
});
