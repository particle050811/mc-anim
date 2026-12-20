import { describe, expect, it } from 'vitest';
import { RunRecord } from '../运行记录/记录.ts';
import { recordVsDiffFailure, stillFrameList, stillRequests, stillOutputFor } from './命令.ts';

it('接受独立位置参数、单个参数内的空格、逗号和闭区间，保持首次请求顺序', () => {
  expect(stillFrameList(['5  1', '2, 3-5', '0'], '甲', 6)).toEqual([5, 1, 2, 3, 4, 0]);
});

it.each(['', '-1', '2,', '1,,2', '1.5', '4-2', '3-x', '1-99999999999999', '6'])('不展开越界范围、不放过非法帧 %s', (rangeText) => {
  expect(() => stillFrameList([rangeText], '甲', 6)).toThrow();
});

describe('recordVsDiffFailure', () => {
  const pair = (label: string) => ({ label, aFile: '', bFile: '', frame: 0, segFrame: null, variant: '' });

  it('code 为 0 时不写错误事件', () => {
    const r = new RunRecord('still', ['--vs', 'main']);
    recordVsDiffFailure(r, { vs: 'main', outDir: '/out', code: 0, results: [{ pair: pair('甲-第0001帧'), verdict: '一样' }] });
    expect(r.events).toEqual([]);
  });

  it('code 为 1 时记下变了的帧标签、出错项与报告路径', () => {
    const r = new RunRecord('still', ['--vs', 'main']);
    recordVsDiffFailure(r, {
      vs: 'main',
      outDir: '/tmp/preview',
      code: 1,
      results: [
        { pair: pair('第0001帧'), verdict: '一样' },
        { pair: pair('第0010帧'), verdict: '变了' },
        { pair: pair('第0020帧'), verdict: '变了' },
        { pair: pair('第0030帧'), error: '尺寸不同' },
      ],
    });
    expect(r.events).toHaveLength(1);
    expect(r.events[0]).toMatchObject({
      level: '错误',
      text: '--vs main 对比未通过（2 对变了（第0010帧、第0020帧）；1 对出错（第0030帧：尺寸不同）），报告在 /tmp/preview',
    });
  });

  it('超过 5 对变了时截断并带省略号', () => {
    const r = new RunRecord('still', ['--vs', 'main']);
    recordVsDiffFailure(r, {
      vs: 'main',
      outDir: '/tmp/p',
      code: 1,
      results: [1, 2, 3, 4, 5, 6].map((n) => ({ pair: pair(`f${n}`), verdict: '变了' as const })),
    });
    expect(r.events[0]!.text).toContain('6 对变了（f1、f2、f3、f4、f5…）');
  });
});

describe('静帧出给谁看', () => {
  const base = { topic: '工作-看动作', level: '视频' as const, full: false, comparing: false, telescope: false };
  it('「工作-」开头、视频级、不比像素的给 Agent 看：1080P JPEG；望远照 4K 原帧渲、只换 JPEG', () => {
    expect(stillOutputFor(base)).toEqual({ image: { format: 'jpeg', quality: 85 }, scale: 1.5 });
    expect(stillOutputFor({ ...base, telescope: true })).toEqual({ image: { format: 'jpeg', quality: 85 } });
  });
  it('给人看的、要逐像素比的、--full、预览级出原样 PNG', () => {
    const png = { image: { format: 'png' } };
    expect(stillOutputFor({ ...base, topic: '看动作' })).toEqual(png);
    expect(stillOutputFor({ ...base, comparing: true })).toEqual(png);
    expect(stillOutputFor({ ...base, full: true })).toEqual(png);
    expect(stillOutputFor({ ...base, level: '预览' })).toEqual(png);
  });
});

it('跨段合并别名和帧串，帧号按各自段长校验', () => {
  const segments = [{ key: '1-甲', segmentName: '甲', segment: { sec: 1 } }, { key: '1-乙', segmentName: '乙', segment: { sec: 2 } }] as unknown as Parameters<typeof stillRequests>[0];
  const requests = stillRequests(segments, '甲', ['7'], ['乙:0,60-65:2', '1-甲:7,3'], 60);
  expect(requests.map((r) => [r.segment.key, r.frames])).toEqual([['1-甲', [7, 3]], ['1-乙', [0, 60, 62, 64]]]);
  expect(() => stillRequests(segments, '甲', ['7'], ['乙:120'], 60)).toThrow('只有 120 帧');
  expect(() => stillRequests(segments, '甲', ['7'], ['乙:0-3:0'], 60)).toThrow('步长');
  expect(() => stillRequests(segments, '甲', ['7'], ['乙'], 60)).toThrow('--also');
});
