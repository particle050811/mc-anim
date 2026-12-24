// 同段开几页的判断：读数是假的，页池不参与（页池.test.ts）。监看每 5 秒一次，用假时钟推。
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Headroom } from '../环境/内存余量.ts';
import type { RenderDetail } from '../运行记录/渲染明细.ts';
import { fitPages, maxAutoPages, pageGbFor, PagePlanner, parsePages, tightness, type SegmentPages } from './页数.ts';

const gb = 2 ** 30;
const reading = (readyGb: number, o: Partial<Headroom> = {}): Headroom => ({ readyBytes: readyGb * gb, swapOutPerSec: 0, swapUsedBytes: 2 * gb, pressure: 1, thermalLevel: 0, ...o });

let now: Headroom | null;
const said: string[] = [];
const makePlanner = (pages?: number | null, cap = 3) => new PagePlanner({ pages, cap, read: async () => now, say: (text) => said.push(text), gapMs: 0 });
/** 走完起步那次隔一会儿再读 */
const start = async (planner: PagePlanner, pageGb = 4) => {
  const started = planner.start('render:作/段:视频', '视频', pageGb);
  await vi.advanceTimersByTimeAsync(1);
  return started;
};

beforeEach(() => {
  vi.useFakeTimers();
  now = reading(20);
  said.length = 0;
  vi.stubEnv('ANIM_RENDER_PAGES', undefined);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe('写死页数', () => {
  it('auto 和 1～8 认，别的报错', () => {
    expect(['', 'auto', '1', '3', '8'].map(parsePages)).toEqual([null, null, 1, 3, 8]);
    for (const bad of ['0', '9', '2.5', '两页']) expect(() => parsePages(bad)).toThrow(/只能是 auto 或 1～8/);
  });

  it('配置写死的照配置，命令行给的优先，明写 auto 盖过配置；写死就不看内存、不中途收', async () => {
    vi.stubEnv('ANIM_RENDER_PAGES', '2');
    now = reading(0.1, { pressure: 4 });
    const fixed = await start(makePlanner());
    expect([fixed.allowance.limit, fixed.note]).toEqual([2, '2 页（写死的）']);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(fixed.allowance.limit).toBe(2);
    expect((await start(makePlanner(3))).allowance.limit).toBe(3);
    expect((await start(makePlanner(null))).allowance.limit).toBe(1);
  });
});

describe('自动：头一段', () => {
  it('公用那份、留给别人的扣掉以后够几页开几页，不够就 1 页，封顶不超', async () => {
    const pagesAt = async (readyGb: number, cap?: number) => {
      now = reading(readyGb);
      return (await start(makePlanner(null, cap))).allowance.limit;
    };
    expect([await pagesAt(2), await pagesAt(15.9), await pagesAt(16), await pagesAt(20), await pagesAt(60)]).toEqual([1, 1, 2, 3, 3]);
    expect(await pagesAt(60, 2)).toBe(2);
    expect([maxAutoPages(2), maxAutoPages(8), maxAutoPages(10), maxAutoPages(32)]).toEqual([1, 2, 3, 3]);
    expect(fitPages(-3, 4, 3)).toBe(1);
  });

  it('内存够但已经在变紧、机身过热、读不到：1 页，说清为什么', async () => {
    for (const [h, why] of [
      [reading(20, { pressure: 2 }), '系统报内存压力 2'],
      [reading(20, { swapOutPerSec: 200 * 2 ** 20 }), '正往交换区写，每秒 200 MB'],
      [reading(20, { thermalLevel: 3 }), '发热等级 3'],
      [null, '读不到真正空闲的内存'],
    ] as const) {
      now = h;
      const s = await start(makePlanner(null));
      expect([s.allowance.limit, s.note]).toEqual([1, expect.stringContaining(why)]);
    }
    expect(tightness(reading(20, { swapOutPerSec: 2 ** 20, thermalLevel: 2 }))).toBeNull();
    expect(tightness(reading(20, { swapOutPerSec: null, pressure: null, thermalLevel: null }))).toBeNull();
  });
});

describe('自动：渲到一半', () => {
  it('变紧就少开一页，隔 15 秒才再收下一页，收到 1 页为止', async () => {
    const s = await start(makePlanner(null));
    expect(s.allowance.limit).toBe(3);
    now = reading(0.5);
    await vi.advanceTimersByTimeAsync(5000);
    expect(s.allowance.limit).toBe(2);
    expect(said).toEqual(['render:作/段:视频：马上能用的内存只剩 0.5 GB，少开一页（3 → 2）']);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(s.allowance.limit).toBe(2);
    await vi.advanceTimersByTimeAsync(5000);
    expect(s.allowance.limit).toBe(1);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(s.allowance.limit).toBe(1);

    // 停了的、帧都领完只剩一页在收尾的，不再动
    for (const end of [(s: SegmentPages) => s.stop(), (s: SegmentPages) => void (s.allowance.live = 1)]) {
      now = reading(20);
      const other = await start(makePlanner(null));
      end(other);
      now = reading(0.5);
      await vi.advanceTimersByTimeAsync(30_000);
      expect([other.opened, other.allowance.limit]).toEqual([3, 3]);
    }
  });
});

describe('自动：后面各段', () => {
  /** 头一段从 firstReady 起步，渲的时候剩 during，下一段开几页 */
  const nextPages = async (firstReady: number, during: number, o: { waitMs?: number; atStart?: Headroom } = {}) => {
    const planner = makePlanner(null);
    now = reading(firstReady);
    const first = await start(planner);
    now = reading(during);
    await vi.advanceTimersByTimeAsync(5000);
    // 上一段页面刚关、内存还没还完：现读的数照旧很小，不拿它当准
    first.stop();
    now = o.atStart ?? reading(during);
    await vi.advanceTimersByTimeAsync(o.waitMs ?? 0);
    return [first.allowance.limit, (await start(planner)).allowance.limit];
  };

  it('按上一段渲的时候最少还剩多少算：剩得多加一页，刚好够不动，不够减', async () => {
    expect(await nextPages(16, 9)).toEqual([2, 3]);
    expect(await nextPages(16, 5)).toEqual([2, 2]);
    expect(await nextPages(16, 3)).toEqual([2, 1]);
    // 一次最多加一页
    expect(await nextPages(10, 20)).toEqual([1, 2]);
  });

  it('上一段渲完隔久了（在闸外等过）：重新读，不拿旧的剩余当准', async () => {
    expect(await nextPages(16, 3, { waitMs: 60_000, atStart: reading(20) })).toEqual([2, 3]);
  });

  it('开段时只是在往交换区写：比上一段少一页；系统报压力直接 1 页', async () => {
    expect(await nextPages(20, 12, { atStart: reading(12, { swapOutPerSec: 200 * 2 ** 20 }) })).toEqual([3, 2]);
    expect(await nextPages(20, 12, { atStart: reading(12, { pressure: 2 }) })).toEqual([3, 1]);
  });

  it('段太短、一次都没监看到：按开页时算的剩余接着用', async () => {
    const planner = makePlanner(null);
    now = reading(16);
    (await start(planner)).stop();
    now = reading(1);
    expect((await start(planner)).allowance.limit).toBe(2);
  });
});

describe('每页要多少内存', () => {
  const past = (peaks: number[], pages?: number) => () => [{ file: '', detail: { pages, system: peaks.map((treeFootprintGiB) => ({ treeFootprintGiB })) } as unknown as RenderDetail }];
  it('按上次整段渲染的进程树峰值减公用那份、除以页数，太小的按多开一页实测涨的算；没渲过、没记内存的给默认', () => {
    expect(pageGbFor('段', '视频', past([5, 9, 7]))).toBe(5);
    expect(pageGbFor('段', '视频', past([12, 14], 2))).toBe(5);
    expect(pageGbFor('段', '视频', past([4.5]))).toBe(3.2);
    expect(pageGbFor('段', '视频', past([]))).toBe(4);
    expect(pageGbFor('段', '预览', () => [])).toBe(2);
  });
});
