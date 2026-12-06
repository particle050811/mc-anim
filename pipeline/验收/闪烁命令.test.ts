// anim verify flicker 的 TS 这边：望远块、复查命令（帧对到段、段界、试看参数）、各段汇总。闪烁.py 本身的测试在 py/tests/test_闪烁.py。
import { describe, expect, it } from 'vitest';
import { segFrameFromManifest } from './对比配对.ts';
import { recheckCommand, segmentTotals, teleBlock } from './闪烁命令.ts';

// 剪辑表出的片：开头一截段内 222 起 276 帧，黑 15 帧，再接另一段。段键用哪部作品都没有的，复查命令不带 --work
const manifest = { segment: [{ key: '9-测甲', frameCount: 276, filmStartFrame: 0, inFrame: 222 }, { key: '9-测乙', frameCount: 177, filmStartFrame: 291, inFrame: 0 }] };
const locate = (f: number) => segFrameFromManifest(manifest, f);
// 框给原图像素，peak.bbox 是 960 宽分析像素（4 倍）
const peak = (frame: number, pulse: number, bboxSrc: number[]) => ({ peak: { frame, pulse, bbox: bboxSrc.map((v) => v / 4), area: 10, mean: 30, max: 40, polarity: '亮' } });
const meta4k = { src_w: 3840, src_h: 2160, w: 960, h: 540 };

describe('teleBlock', () => {
  it('以团为中心、宽取两倍，至少 320，整个落在画面里', () => {
    expect(teleBlock([1900, 1000, 1940, 1040], 3840, 2160)).toEqual([1760, 930, 320]);
    // 贴着右下角：夹回画面里
    const [x, y, w] = teleBlock([3800, 2120, 3840, 2160], 3840, 2160)!;
    expect(x + w).toBeLessThanOrEqual(3840);
    expect(y + (w * 2160) / 3840).toBeLessThanOrEqual(2160);
    // 高的团按宽高比算宽
    expect(teleBlock([100, 100, 200, 1000], 3840, 2160)).toBeNull();
    expect(teleBlock([100, 100, 200, 500], 3840, 2160)![2]).toBe(Math.round(2 * 400 * 3840 / 2160));
  });

  it('团占了大半个画面就不用望远', () => {
    expect(teleBlock([0, 0, 3840, 2160], 3840, 2160)).toBeNull();
  });
});

describe('recheckCommand', () => {
  it('成片帧换成段内帧，带前后各一帧和 --tele', () => {
    const c = recheckCommand(peak(100, 1, [1900, 1000, 1940, 1040]), { locate }, meta4k, '工作-闪烁复查');
    expect(c.command).toBe('anim still 9-测甲 321 322 323 --to-preview 工作-闪烁复查 --tele 1760,930,320');
  });

  it('前后帧落到黑场、别的段的不要；黑场里的串没有命令', () => {
    expect(recheckCommand(peak(274, 2, [0, 0, 3840, 2160]), { locate }, meta4k, 't').command).toBe('anim still 9-测甲 495 496 497 --to-preview t');
    expect(recheckCommand(peak(280, 1, [0, 0, 10, 10]), { locate }, meta4k, 't')).toEqual({ command: null, note: expect.stringContaining('黑场') });
    expect(recheckCommand(peak(291, 1, [0, 0, 3840, 2160]), { locate }, meta4k, 't').command).toBe('anim still 9-测乙 0 1 --to-preview t');
  });

  it('试看片照设试看参数；不是视频级尺寸不给 --tele', () => {
    const c = recheckCommand(peak(5, 1, [10, 10, 20, 20]), { locate: (f) => ({ segKey: '9-测丙', frame: f }), trial: { REMOTION_ANIM_TRIAL: '{"关":["光体"]}' } }, { src_w: 1920, src_h: 1080, w: 960, h: 540 }, 't');
    expect(c.command).toBe(`REMOTION_ANIM_TRIAL='{"关":["光体"]}' anim still 9-测丙 4 5 6 --to-preview t`);
    expect(c.note).toContain('1920');
  });
});

describe('segmentTotals', () => {
  it('串按第一帧归段、按片里先后排，整帧另数；同一段隔开又出现的另起一行', () => {
    const rows = segmentTotals([{ first: 300, weight: 5 }, { first: 10, weight: 2 }, { first: 20, weight: 3 }, { first: 285, weight: 1 }, { first: 480, weight: 7 }], [{ frame: 299 }], (f) => (f >= 470 ? { segKey: '9-测甲', frame: f } : locate(f)));
    expect(rows).toEqual([
      { seg: '9-测甲', firstFrame: 10, lastFrame: 20, runs: 2, weight: 5, globals: 0 },
      { seg: '（不在段里）', firstFrame: 285, lastFrame: 285, runs: 1, weight: 1, globals: 0 },
      { seg: '9-测乙', firstFrame: 299, lastFrame: 300, runs: 1, weight: 5, globals: 1 },
      { seg: '9-测甲', firstFrame: 480, lastFrame: 480, runs: 1, weight: 7, globals: 0 },
    ]);
  });
});
