import { describe, expect, it } from 'vitest';
import { agentLongEdge, agentMjpegQscale, clusterFrames, decodedFrames, extractArgs, frameFileName, parseFrameSpec, selectExpr } from './抽帧.ts';

describe('看片抽帧', () => {
  it('帧号：N、起-止、起-止:步长，空格逗号都能隔，去重排好；写错报错', () => {
    expect(parseFrameSpec(['120', '300-420:60,90', ' 5-7 ', '120'])).toEqual([5, 6, 7, 90, 120, 300, 360, 420]);
    expect(parseFrameSpec(['10-15:4'])).toEqual([10, 14]);
    expect(() => parseFrameSpec(['9-3'])).toThrow(/起点比终点大/);
    expect(() => parseFrameSpec(['0-9:0'])).toThrow(/步长/);
    expect(() => parseFrameSpec(['0-539:4:2'])).toThrow(/a-b:步长/);
    expect(() => parseFrameSpec(['-3'])).toThrow();
  });

  it('隔得远的分开跳：组内相邻两帧隔不到 600 帧', () => {
    expect(clusterFrames([0, 10, 599, 1300, 1400, 5000])).toEqual([[0, 10, 599], [1300, 1400], [5000]]);
    expect(clusterFrames([])).toEqual([]);
  });

  it('要解的帧数：跳着解按各组首尾算，从头解算到最后一帧（放行闸看它）', () => {
    expect(decodedFrames([120, 300, 420, 4800, 5000], 60)).toBe(301 + 201);
    expect(decodedFrames([0, 500, 1000, 1500], 60)).toBe(1501);
    expect(decodedFrames([30, 40], null)).toBe(41);
    expect(decodedFrames([], 60)).toBe(0);
  });

  it('恒定帧率：先跳到第一帧前半帧，select 从 0 数；不恒定：从头解、按原帧号选', () => {
    const seek = extractArgs({ video: 'a.mp4', frames: [4800, 5000], fps: 60, full: false, pattern: 'o-%06d.jpg' });
    expect(seek.slice(seek.indexOf('-ss'), seek.indexOf('-ss') + 2)).toEqual(['-ss', ((4800 - 0.5) / 60).toFixed(6)]);
    expect(seek.indexOf('-ss')).toBeLessThan(seek.indexOf('-i'));
    const vf = seek[seek.indexOf('-vf') + 1]!;
    expect(vf).toBe(`select='eq(n\\,0)+eq(n\\,200)',format=rgb24,scale='if(gt(iw,ih),min(${agentLongEdge},iw),-2)':'if(gt(iw,ih),-2,min(${agentLongEdge},ih))':flags=lanczos,format=yuvj420p`);
    expect(seek).toEqual(expect.arrayContaining(['-fps_mode', 'passthrough', '-frames:v', '2', '-q:v', String(agentMjpegQscale)]));
    expect(seek).not.toContain('-vsync');
    const whole = extractArgs({ video: 'a.mp4', frames: [3, 9], fps: null, full: true, pattern: 'o-%06d.png' });
    expect(whole).not.toContain('-ss');
    expect(whole[whole.indexOf('-vf') + 1]).toBe(`select='eq(n\\,3)+eq(n\\,9)',format=rgb24`);
    expect(whole).not.toContain('-q:v');
    expect(extractArgs({ video: 'a.mp4', frames: [0, 1], fps: 60, full: false, pattern: 'o' })).not.toContain('-ss');
    expect(selectExpr([10, 12], 10)).toBe('eq(n\\,0)+eq(n\\,2)');
  });

  it('文件名按视频里的帧号，至少补到 4 位', () => {
    expect(frameFileName('/x/古城发布版.mp4', 42, 4, 'jpg')).toBe('古城发布版-第0042帧.jpg');
    expect(frameFileName('b.mkv', 12345, 5, 'png')).toBe('b-第12345帧.png');
  });
});
