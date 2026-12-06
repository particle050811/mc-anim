// anim verify loudness：按 manifest 切截（段、黑场、剪辑表的段内起帧）、最响最静、长静。量法本身（measureEbur128）的测试在 资产/音频量.test.ts。
import { describe, expect, it } from 'vitest';
import type { Ebur128Block } from '../资产/音频量.ts';
import { findSilences, pieceExtremes, piecesFromManifest } from './响度命令.ts';

const blocks = (values: number[], peaks: number[] = []): Ebur128Block[] => values.map((m, i) => ({ t: (i + 1) / 10, momentary: m, shortTerm: m, ...(peaks[i] !== undefined ? { framePeak: peaks[i] } : {}) }));

describe('piecesFromManifest', () => {
  it('段一截一行，段之间和片尾空着的是黑场；剪辑表的段内起帧照算', () => {
    const m = { totalFrameCount: 600, segment: [{ key: '6-拆恼鬼', frameCount: 276, filmStartFrame: 0, inFrame: 222 }, { key: '6-古城无声', frameCount: 177, filmStartFrame: 291, inFrame: 0 }] };
    const p = piecesFromManifest(m, 600, 60);
    expect(p.map((x) => [x.label, x.kind, x.segFrames, x.startSec, x.endSec])).toEqual([
      ['6-拆恼鬼', '段', [222, 497], 0, 4.6],
      ['黑场', '黑场', null, 4.6, 4.85],
      ['6-古城无声', '段', [0, 176], 4.85, 7.8],
      ['黑场', '黑场', null, 7.8, 10],
    ]);
    expect(p[0]!.segStartSec).toBeCloseTo(3.7, 6);
  });
});

describe('pieceExtremes', () => {
  it('只算窗整个落在截里的块，时刻取窗的中点；窗没满的头 0.3 秒不算', () => {
    // t = 0.1 … 1.0；第 2 块（t 0.2）窗没满，再响也不算
    const b = blocks([-120.7, 0, -120.7, -20, -30, -10, -40, -35, -25, -15], [-5, -1, -6, -7, -3, -2, -8, -9, -4, -6]);
    const r = pieceExtremes(b, 0, 1);
    expect(r.loudest).toEqual({ lufs: -10, at: expect.closeTo(0.4, 6) });
    expect(r.quietest).toEqual({ lufs: -40, at: expect.closeTo(0.5, 6) });
    expect(r.truePeakAt).toBeCloseTo(0.15, 6);
    // [0.5, 1)：窗要从 0.5 起，只剩 t 0.9、1.0 两块
    expect(pieceExtremes(b, 0.5, 1).loudest).toEqual({ lufs: -15, at: expect.closeTo(0.8, 6) });
    expect(pieceExtremes(b, 0.5, 0.7).loudest).toBeNull();
  });
});

describe('findSilences', () => {
  it('瞬时 < −50 连着 3 块以上算长静，起止是静下来的那段音频；开头窗没满的不算', () => {
    const b = blocks([-120.7, -120.7, -120.7, -20, -60, -70, -55, -20, -60, -60, -20]);
    expect(findSilences(b)).toEqual([{ startSec: expect.closeTo(0.1, 6), endSec: expect.closeTo(0.7, 6), minLufs: -70 }]);
    expect(findSilences(blocks([-120.7, -120.7, -120.7, -20, -20, -60, -60, -60]))).toEqual([{ startSec: expect.closeTo(0.2, 6), endSec: expect.closeTo(0.8, 6), minLufs: -60 }]);
    expect(findSilences(blocks([-120.7, -120.7, -120.7, -20, -60, -60, -20]))).toEqual([]);
  });
});
