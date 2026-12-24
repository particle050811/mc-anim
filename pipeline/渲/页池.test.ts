// 页池能中途收页：拿 Remotion 真的 Pool 包一层，照 render-frames.js 的用法领页、交页（每帧先领页，画完、编码器收下才交回）。
import { createRequire } from 'node:module';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { elasticPool, PageAllowance, withPageAllowance } from './页池.ts';

const require = createRequire(import.meta.url);
const { Pool } = require(path.join(path.dirname(require.resolve('@remotion/renderer')), 'pool.js'));

class FakePage {
  name: string;
  /** Remotion 轮页签时跳过标了它的 */
  closed = false;
  closing = vi.fn(async () => {});
  constructor(name: string) {
    this.name = name;
  }
  close() {
    return this.closing();
  }
}
const makePages = (n: number) => Array.from({ length: n }, (_, i) => new FakePage(`页${i}`));
const closedNames = (pages: FakePage[]) => pages.filter((p) => p.closed && p.closing.mock.calls.length).map((p) => p.name);

/** 画 frames 帧，返回每帧用的哪页；between 在每帧交页之前调 */
const drawAll = async (pages: FakePage[], frames: number, allowance: PageAllowance | null, between: (frame: number) => void = () => {}) => {
  // 页池直接拿数组当队列用，给它一份自己的
  const build = async () => new (elasticPool(Pool))([...pages] as never);
  const pool = allowance ? await withPageAllowance(allowance, build) : await build();
  const used: string[] = [];
  await Promise.all(Array.from({ length: frames }, async (_, frame) => {
    const page = (await pool.acquire()) as unknown as FakePage;
    expect(page.closing).not.toHaveBeenCalled();
    used[frame] = page.name;
    await new Promise((resolve) => setTimeout(resolve, 1));
    between(frame);
    pool.release(page as never);
  }));
  return used;
};

describe('页池', () => {
  it('没套准许页数的渲染（静帧、校验）照原样：页面交错领帧，不关页', async () => {
    const pages = makePages(2);
    expect(await drawAll(pages, 6, null)).toEqual(['页0', '页1', '页0', '页1', '页0', '页1']);
    expect(closedNames(pages)).toEqual([]);
  });

  it('准许的页数中途改小：画完手上那帧就关，后面的帧由剩下的页画完，一帧不少', async () => {
    const pages = makePages(3);
    const allowance = new PageAllowance(3);
    const used = await drawAll(pages, 12, allowance, (frame) => {
      if (frame === 4) allowance.limit = 1;
    });
    expect(used).toHaveLength(12);
    expect(new Set(used.slice(0, 3)).size).toBe(3);
    expect(new Set(used.slice(-4)).size).toBe(1);
    expect(allowance.live).toBe(1);
    expect(closedNames(pages)).toHaveLength(2);
  });

  it('后面没有帧在等了就先关，最后一页留给 Remotion 自己关', async () => {
    const pages = makePages(3);
    const allowance = new PageAllowance(3);
    await drawAll(pages, 9, allowance);
    expect(allowance.live).toBe(1);
    expect(closedNames(pages)).toHaveLength(2);
  });

  it('Remotion 渲完把开过的页再关一遍：已经关掉的等同一次关闭，不再发命令；关不掉也不抛', async () => {
    const pages = makePages(2);
    pages[0]!.closing.mockRejectedValue(new Error('Target closed'));
    await drawAll(pages, 2, new PageAllowance(2));
    await Promise.all(pages.map((p) => p.close()));
    expect(pages.map((p) => p.closing.mock.calls.length)).toEqual([1, 1]);
  });
});
