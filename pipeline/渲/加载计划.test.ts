import { describe, expect, it, vi } from 'vitest';

vi.mock('../世界/版本.ts', () => ({ readTerrainTable: () => ({ note: '', pack: { plain: { version: 'v' }, route: { version: 'v', policies: {} } } }) }));
const { compareWithUsage, defaultPlanVariant, frameSpans, planFormat, planVariantOf } = await import('./加载计划.ts');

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
