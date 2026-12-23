// 酒狐的光：不给颜色就是冷白和蓝；跑起来的两缕光跟得上人、不跨过瞬移；淡白的风比浓的稀，只在站着时另卷花瓣。
import { describe, expect, it } from 'vitest';
import type { V3 } from '@engine/core/坐标.ts';
import { vLen, vSub } from '@库/特效/向量.ts';
import { cutArc, cutLine, dashStrands } from './斩光.ts';
import { whirlGusts, whirlPower, type Whirl } from './旋风项.ts';
import { hues, type Hue } from './颜色.ts';

const run = (t: number): V3 => [26 * t, 0, 7];
/** 冷色：红最少、蓝最多。紫的红比绿多，青绿的绿比蓝多，都过不了 */
const cold = ({ body: [r, g, b] }: Pick<Hue, 'body'>) => r <= g && g <= b;

describe('颜色', () => {
  it('斩线、弧、流光不给颜色时，每一条都是冷白或蓝', () => {
    const all = [...cutLine({ sec: 0, at: [0, 0, 8], dir: [1, 0, 0] }, 0.05), ...cutArc({ sec: 0, center: [0, 0, 8], from: [1, 0, 0], axis: [0, 0, 1], sweepDeg: 200, radius: 3 }, 0.05), ...dashStrands({ at: run }, 1)];
    expect(all.length).toBeGreaterThan(10);
    for (const x of all) expect(cold(x)).toBe(true);
    for (const own of [hues.purple, hues.jade, hues.gold, hues.red]) expect(cold(own)).toBe(false);
  });
  it('自己给了颜色的照给的画，跟着的细线也是', () => { for (const x of cutLine({ sec: 0, at: [0, 0, 8], dir: [1, 0, 0], hue: hues.red }, 0.05)) expect(x.body).toEqual(hues.red.body); });
});

describe('跑起来的两缕光', () => {
  it('头贴着人的后背、不到身前，尾巴在 lag 秒前的地方，绕着身子不超过半格', () => {
    for (const { path } of dashStrands({ at: run, lag: 0.3 }, 2)) for (const p of path) expect(p[0]).toBeLessThan(52);
    for (const { path } of dashStrands({ at: run, lag: 0.3 }, 2).slice(0, 2)) {
      for (const [p, sec] of [[path.at(-1)!, 1.98], [path[0]!, 1.7]] as const) expect(vLen(vSub(p, [26 * sec, 0, 8.05]))).toBeLessThan(0.5);
    }
  });
  it('瞬移以前的路不连过来', () => {
    const at = (t: number): V3 => (t < 1.9 ? [0, 0, 7] : [40 + 26 * (t - 1.9), 0, 7]);
    for (const { path } of dashStrands({ at, cuts: [1.9] }, 2)) for (const p of path) expect(p[0]).toBeGreaterThan(39);
  });
});

describe('风', () => {
  const still: Whirl = { from: 1, to: 2, at: () => [0, 0, 7], radius: 1.5, height: 3.4, seed: 2 };
  it('不给颜色是三成力，给了颜色是满的', () => { expect([whirlPower(still, 1.5), whirlPower({ ...still, color: '#5fe8b8' }, 1.5)]).toEqual([0.3, 1]); });
  it('站着时一拨接一拨卷花瓣，都在这团风还在的时候', () => {
    const gusts = whirlGusts([still]);
    expect(gusts.length).toBeGreaterThan(2);
    for (const g of gusts) { expect(g.kind).toBe('lift'); expect(g.sec).toBeGreaterThanOrEqual(1); expect(g.sec).toBeLessThan(2); }
  });
  it('跑起来不另给：身后那一溜花瓣自己会带', () => expect(whirlGusts([{ ...still, at: run }])).toHaveLength(0));
});
