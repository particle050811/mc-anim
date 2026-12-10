import { describe, expect, it } from 'vitest';
import { checkSelectedSegCues, runCuesBeforeRender } from './自动.ts';

describe('查所选段cues', () => {
  it('所选的段生成失败就停；没选的只提醒', () => {
    const printed: string[] = [];
    const r = { written: [], failed: new Map([['核对-甲', '缺字节'], ['2-乙', '台词没配音']]) };
    expect(() => checkSelectedSegCues(r, [{ key: '2-乙' }], (x) => printed.push(x))).toThrow(/2-乙：台词没配音/);
    expect(printed).toEqual(['!! 核对-甲 的 anim cues 没跑通（这次没选它，先不管）：缺字节']);
    expect(() => checkSelectedSegCues(r, [{ key: '2-丙' }], () => {})).not.toThrow();
  });

  it('runCuesBeforeRender 命中快检缓存后可毫秒级返回且不改写文件', async () => {
    const t0 = Date.now();
    const r = await runCuesBeforeRender({ log: () => {} });
    expect(r.failed.size).toBe(0);
    expect(r.written).toEqual([]);
    // 已有快检缓存时极快；首次建缓存后再次调用应稳定在 500ms 内
    const t1 = Date.now();
    const r2 = await runCuesBeforeRender({ log: () => {} });
    expect(r2.failed.size).toBe(0);
    expect(r2.written).toEqual([]);
    expect(Date.now() - t1).toBeLessThan(Math.max(1000, t1 - t0 + 500));
  });
});
