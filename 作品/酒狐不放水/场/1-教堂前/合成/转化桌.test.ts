// 转化桌那行余额：先是存款，进一颗永恒奇点，取第一样就欠下，越取越欠；取完的数和真实价钱对得上。
import { describe, expect, it } from 'vitest';
import { cue, litAt } from './时刻.ts';
import { balanceAt, price, pullAt, savings } from './转化桌.ts';

const pulls = Object.keys(litAt).map((id) => pullAt(id as keyof typeof litAt)).sort((a, b) => a - b);

describe('转化桌的余额', () => {
  it('一颗催化剂的八样主料合计，超级煲按金粒取整并扣回空瓶', () => {
    expect(price.NE).toBe(25_992);
    expect(Object.values(price).reduce((sum, value) => sum + value, 0)).toBe(576_420_560);
  });
  it('有存款，进账一颗，取第一样就是负的', () => {
    expect(balanceAt(cue.deposit - 0.01)).toBe(savings);
    expect(balanceAt(cue.deposit)).toBe(savings + 575_530_000);
    expect(pulls[0]!).toBeGreaterThan(cue.deposit);
    expect(balanceAt(pulls[0]!)).toBeLessThan(0);
  });
  it('越取越欠，取完欠 440 颗催化剂减存款、减一颗奇点的钱', () => {
    const left = pulls.map(balanceAt);
    left.slice(1).forEach((n, i) => expect(n).toBeLessThan(left[i]!));
    expect(left.at(-1)).toBe(-249_186_598_947);
  });
  it('桌子让开之前全取完', () => expect(pulls.at(-1)!).toBeLessThan(cue.leave));
});
