import { describe, expect, it, vi } from 'vitest';

vi.mock('../世界/版本.ts', () => ({ readTerrainTable: () => ({ note: '', pack: { plain: { version: 'v' }, route: { version: 'v', policies: {} } } }) }));
const { compareWithUsage, defaultPlanVariant, frameSpans, planFormat, planFrames, planVariantOf } = await import('./加载计划.ts');

const plan = (pack: Record<string, Record<string, number>>) => ({ format: planFormat, work: '甲', segment: '段', planKey: '', frameCount: 2, variant: defaultPlanVariant, pack: Object.fromEntries(Object.entries(pack).map(([p, sections]) => [p, { version: 'v', sections, spans: {}, bypass: {} }])) });
const usage = (pack: Record<string, string[]>, measuredFrames = '0-1') => ({ work: '甲', segment: '段', measuredFrames, updatedAt: '', pack: Object.fromEntries(Object.entries(pack).map(([p, sections]) => [p, { version: 'v', sections }])) });

describe('计划和出片的地形用量比', () => {
  it('没记全段的帧：比不了，不算不一样', () => {
    expect(compareWithUsage(plan({ plain: { '0|0|0': 0 } }), usage({ plain: [] }, '0'))).toHaveProperty('unknown');
    expect(compareWithUsage(plan({}), null)).toHaveProperty('unknown');
  });
  it('普通包要一模一样：多读、少读都报', () => {
    expect(compareWithUsage(plan({ plain: { '0|0|0': 0 } }), usage({ plain: ['0|0|0'] }))).toEqual({ diffs: [] });
    expect((compareWithUsage(plan({ plain: { '0|0|0': 0 } }), usage({ plain: ['1|0|0'] })) as { diffs: string[] }).diffs).toHaveLength(1);
  });
  it('航线包页面读的是包里有的祖先：祖先链对得上就算一样，读到计划之外的（子块、别处）才报', () => {
    expect(compareWithUsage(plan({ route: { '0|2|3': 0, '0|3|3': 1 } }), usage({ route: ['1|1|1'] }))).toEqual({ diffs: [] });
    expect((compareWithUsage(plan({ route: { '1|1|1': 0 } }), usage({ route: ['0|2|3'] })) as { diffs: string[] }).diffs).toHaveLength(1);
    expect((compareWithUsage(plan({ route: { '0|2|3': 0 } }), usage({ route: ['1|5|5'] })) as { diffs: string[] }).diffs).toHaveLength(1);
  });
});

describe('渲染页的计划', () => {
  it('局部视图求值沿用整段时钟，未选中的时刻不求值', async () => {
    const { planSegment } = await import('../../engine/voxel/加载计划.ts');
    const { memoryDataSource } = await import('../../engine/core/内存数据源.ts');
    const times: number[][] = [];
    await planSegment({ width: 1280, height: 720, at: (sec, clock) => {
      times.push([clock.frame, clock.frames, sec, clock.secLeft]);
      return [];
    } }, 241, 60, memoryDataSource({}), (key) => key, 3, [60, 240]);
    expect(times).toEqual([[60, 241, 1, 3], [240, 241, 4, 0]]);
  });
  it('抽拍按原帧号备相邻一秒，跨截、倒序、重复和末尾不足一秒都只算一次', () => {
    const frames = planFrames([3222, 188, 187, 188, 24], 3223, 60)!;
    expect(frameSpans(frames)).toEqual([[0, 59], [180, 239], [3180, 3222]]);
    expect(planFrames([187], 3223, 60)).toEqual(planFrames([188, 239], 3223, 60));
    expect(frameSpans(planFrames([39], 320, 30)!)).toEqual([[30, 59]]);
    expect(() => planFrames([3223], 3223, 60)).toThrow('超出');
  });
  it('覆盖半段、整段或未知范围时备完整计划', () => {
    expect(planFrames([0, 179], 240, 60)).toBeUndefined();
    expect(planFrames([0, 1], 2, 60)).toBeUndefined();
    expect(planFrames([], 320, 60)).toBeUndefined();
    expect(planFrames([0, 0, 0, 0], 4, 1)).toEqual([0]);
    expect(planFrames([240], 241, 60)).toEqual([240]);
    expect(() => planFrames([0, 2], 2, 60)).toThrow('超出');
    expect(() => planFrames([1.5], 301, 60)).toThrow('超出');
  });
  it('这一页的帧按出的先后并成闭区间', () => {
    expect(frameSpans([3, 4, 5, 9, 10, 2])).toEqual([[3, 5], [9, 10], [2, 2]]);
  });
  it('默认的望远照原帧挑区段（不进变体）；细一级、真几何才另算', () => {
    const params = { inputProps: { level: '视频', outputFps: null }, scale: 3 };
    const tele = (o: object) => ({ REMOTION_ANIM_TELE: JSON.stringify({ left: 0.1, 上: 0.2, widthRatio: 0.25, ...o }) });
    expect(planVariantOf(params, {})).toEqual(defaultPlanVariant);
    expect(planVariantOf(params, tele({ 真值: true }))).toEqual(defaultPlanVariant);
    expect(planVariantOf(params, tele({ fineLevel: true })).tele).toEqual({ left: 0.1, 上: 0.2, widthRatio: 0.25, fineLevel: true });
    expect(planVariantOf(params, { ...tele({}), REMOTION_ANIM_TRIAL: '{"分级色调":{"真几何":true}}' }).tele).toMatchObject({ fineLevel: false });
    expect(planVariantOf({ inputProps: { level: '预览', outputFps: 30 }, scale: 1 }, {})).toEqual({ level: '预览', fps: 30, scale: 1 });
  });
});
