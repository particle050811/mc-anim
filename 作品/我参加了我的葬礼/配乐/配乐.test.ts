import { describe, expect, it } from 'vitest';
import { beatGrid, sentences, songDurSec } from './网格.ts';
import { perCharIssues } from './逐字.ts';

describe('我参加了我的葬礼 配乐网格与逐字', () => {
  it('8 句歌词与逐字时刻严格一致且递增', () => {
    expect(sentences).toHaveLength(8);
    expect(perCharIssues()).toEqual([]);
  });

  it('8 个整小节落在音频时长内', () => {
    const bar8 = beatGrid.firstBeat + beatGrid.beatSec * beatGrid.beatsPerBar * 8;
    expect(bar8).toBeLessThanOrEqual(songDurSec + 0.01);
  });
});
