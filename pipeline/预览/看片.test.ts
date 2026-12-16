import { expect, it } from 'vitest';
import { clipArgs, reviewWindows, splitReviewWindows } from './看片.ts';

it('自动切完整片，保持连续、切口留前后半秒，不给尾帧单开短片', () => {
  expect(splitReviewWindows(1, 60)).toEqual([{ start: 0, end: 0 }]);
  expect(splitReviewWindows(720, 60)).toEqual([{ start: 0, end: 719 }]);
  expect(splitReviewWindows(721, 60)).toEqual([{ start: 0, end: 389 }, { start: 330, end: 720 }]);
  for (const fps of [24, 30000 / 1001, 60]) {
    const clips = splitReviewWindows(3282, fps);
    expect(clips[0]!.start).toEqual(0);
    expect(clips.at(-1)!.end).toEqual(3281);
    for (const [i, clip] of clips.entries()) {
      expect(clip.end - clip.start + 1).toBeLessThanOrEqual(Math.ceil(fps * 13) + 1);
      if (i) expect(clips[i - 1]!.end + 1 - clip.start).toEqual(2 * Math.round(fps / 2));
    }
  }
});

it('看片在切口有意重叠，闭区间保持请求顺序，不展开大范围', () => {
  expect(reviewWindows(['1005-1819', '0-1049'], 3282)).toEqual([{ start: 1005, end: 1819 }, { start: 0, end: 1049 }]);
  for (const invalid of ['100-3', '0-3282', '0-49:2', '0-9999999999999999']) expect(() => reviewWindows([invalid], 3282)).toThrow();
});

it('按帧换算的输入跳转不越过目标帧，保留原声轨和帧率，不改写源文件', () => {
  const args = clipArgs('成片.mp4', { start: 1, end: 210 }, 60, '短片.mp4');
  expect(args.indexOf('-ss')).toBeLessThan(args.indexOf('-i'));
  expect(args[args.indexOf('-ss') + 1]).toBe('0.016666');
  expect(args[args.indexOf('-t') + 1]).toBe('3.500000');
  expect(args[args.indexOf('-c:a') + 1]).toBe('copy');
  expect(args).toContain('-n');
  expect(args).not.toContain('-r');
  expect(args).not.toContain('-frames:v');
  expect(args.at(-1)).toBe('短片.mp4');
});
