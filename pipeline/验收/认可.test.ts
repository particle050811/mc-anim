import { describe, expect, it } from 'vitest';
import { matchAcceptSelector, matchSelector, type SegInfo } from '../清单/清单.ts';
import { findAmbiguous } from './认可.ts';

const makeSegmentInfo = (segKey: string, serial: string, scene: string, chapter: number) => ({ key: segKey, segmentName: segKey.replace(/^\d+-/, ''), serial: serial, 章: chapter, segment: { scene: scene } }) as unknown as SegInfo;
const segments = [makeSegmentInfo('7-五万血', '7-08', '7-黑暗监守', 7), makeSegmentInfo('7-黑暗来袭', '7-09', '7-黑暗监守', 7), makeSegmentInfo('8-开门', '8-01', '8-门', 8)];

describe('accept 逐段点名', () => {
  it('段键、段名各点一段放过（同一段点两次也行），只对上一段的章也放过', () => {
    expect(findAmbiguous(['7-五万血', '黑暗来袭', '五万血', '8'], segments, matchSelector)).toEqual([]);
  });

  it('场键、章范围对上多段就挑出来，带上对上的段键', () => {
    expect(findAmbiguous(['7-黑暗监守', '7', '8-开门'], segments, matchSelector)).toEqual([
      { selector: '7-黑暗监守', segment: ['7-五万血', '7-黑暗来袭'] },
      { selector: '7', segment: ['7-五万血', '7-黑暗来袭'] },
    ]);
  });

  it('编号 7-08 只点一段放过；章范围 7-8 对上多段照样拦下', () => {
    expect(findAmbiguous(['7-08'], segments, matchSelector)).toEqual([]);
    expect(findAmbiguous(['7-8'], segments, matchSelector)).toEqual([{ selector: '7-8', segment: ['7-五万血', '7-黑暗来袭', '8-开门'] }]);
  });

  it('段键与场键重名时（如 2-选择世界）：matchAcceptSelector 精确落到该段，不再报歧义；纯场键与章仍拦下', () => {
    const colliding = [
      makeSegmentInfo('2-选择世界', '2-01', '2-选择世界', 2),
      makeSegmentInfo('2-初入', '2-02', '2-选择世界', 2),
      makeSegmentInfo('2-拼回', '2-19', '2-选择世界', 2),
    ];
    // matchSelector 保持原有场键语义（film 等仍选全场 3 段）
    expect(matchSelector(colliding, '2-选择世界').map((s) => s.key)).toEqual(['2-选择世界', '2-初入', '2-拼回']);
    // matchAcceptSelector 遇到精确段键只选对应那 1 段
    expect(matchAcceptSelector(colliding, '2-选择世界').map((s) => s.key)).toEqual(['2-选择世界']);
    expect(findAmbiguous(['2-选择世界'], colliding, matchAcceptSelector)).toEqual([]);
    expect(findAmbiguous(['2-选择世界', '2-初入', '2-拼回'], colliding, matchAcceptSelector)).toEqual([]);
    // 章 2 仍判歧义，且提示出的段键列表可直接通过
    const chapterAmbiguous = findAmbiguous(['2'], colliding, matchAcceptSelector);
    expect(chapterAmbiguous).toEqual([{ selector: '2', segment: ['2-选择世界', '2-初入', '2-拼回'] }]);
    expect(findAmbiguous(chapterAmbiguous[0]!.segment, colliding, matchAcceptSelector)).toEqual([]);
    // 非段键的纯场键仍判歧义
    expect(findAmbiguous(['7-黑暗监守'], segments, matchAcceptSelector)).toEqual([{ selector: '7-黑暗监守', segment: ['7-五万血', '7-黑暗来袭'] }]);
  });
});
