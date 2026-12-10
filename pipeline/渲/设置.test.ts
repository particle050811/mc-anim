// 编码线程（ANIM_X264_THREADS）：默认不传、渲染参数和 ffmpeg 命令都不变（指纹不变）；设了才进渲染参数，并接到压 x264 的那条命令上。
import { afterEach, describe, expect, it } from 'vitest';
import { resetConfigCache } from '../环境/配置.ts';
import { encoderArgsOverride, renderParams } from './设置.ts';

// Remotion 4.0.537 边出帧边压那条（prespawn-ffmpeg.js）和最后封装那条（并行编码时画面只拷流）的样子
const encodeArgs = ['-nostdin', '-threads:v', '1', '-f', 'remotionshm', '-i', 'remotion', '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-bufsize', '80M', '-maxrate', '40M', '-y', 'pre-encode.mp4'];
const muxArgs = ['-i', 'pre-encode.mp4', '-c:v', 'copy', '-an', '-y', 'out.mp4'];

const withThreads = (value: string | undefined) => {
  if (value === undefined) delete process.env.ANIM_X264_THREADS;
  else process.env.ANIM_X264_THREADS = value;
  resetConfigCache();
};
const before = process.env.ANIM_X264_THREADS;
afterEach(() => withThreads(before));

describe('编码线程', () => {
  it('没设：渲染参数里没有这一项，ffmpeg 参数原样', () => {
    withThreads(undefined);
    const p = renderParams('视频');
    expect('x264Threads' in p).toBe(false);
    expect(encoderArgsOverride(p)({ args: encodeArgs })).toBe(encodeArgs);
  });

  it('设 1：进渲染参数，-threads 1 插在 -c:v libx264 后面；只拷流的封装命令不动', () => {
    withThreads('1');
    const p = renderParams('视频');
    expect(p).toMatchObject({ x264Threads: 1 });
    const args = encoderArgsOverride(p)({ args: encodeArgs });
    const at = args.indexOf('libx264');
    expect(args.slice(at - 1, at + 3)).toEqual(['-c:v', 'libx264', '-threads', '1']);
    expect(args.filter((a) => a !== '-threads' && a !== '1')).toEqual(encodeArgs.filter((a) => a !== '1'));
    expect(encoderArgsOverride(p)({ args: muxArgs })).toBe(muxArgs);
  });

  it('不是正整数就报错', () => {
    withThreads('auto');
    expect(() => renderParams('视频')).toThrow('编码线程');
    withThreads('0');
    expect(() => renderParams('视频')).toThrow('编码线程');
  });
});

describe('预览级与试看片快速/硬件编码', () => {
  const prevHw = process.env.ANIM_HW_ENCODE;
  afterEach(() => {
    if (prevHw === undefined) delete process.env.ANIM_HW_ENCODE;
    else process.env.ANIM_HW_ENCODE = prevHw;
    withThreads(before);
  });

  it('预览级与试看片在 macOS 默认切换 h264_videotoolbox 并剥离 x264 专用参数，正式视频级原样不动', () => {
    withThreads(undefined);
    delete process.env.ANIM_HW_ENCODE;
    const video = renderParams('视频');
    const preview = renderParams('预览');

    // 正式视频级保持 libx264 medium 原样
    expect(encoderArgsOverride(video, { platform: 'darwin' })({ args: encodeArgs })).toBe(encodeArgs);

    // 预览级与试看片切硬件编码
    for (const args of [
      encoderArgsOverride(preview, { platform: 'darwin' })({ args: encodeArgs }),
      encoderArgsOverride(video, { fastEncode: true, platform: 'darwin' })({ args: encodeArgs }),
    ]) {
      expect(args).toContain('h264_videotoolbox');
      expect(args).toContain('-allow_sw');
      expect(args).not.toContain('libx264');
      expect(args).not.toContain('-preset');
      expect(args).not.toContain('-crf');
      expect(args).not.toContain('-bufsize');
      expect(args).not.toContain('-maxrate');
    }
    // mux 命令原样返回
    expect(encoderArgsOverride(preview, { platform: 'darwin' })({ args: muxArgs })).toBe(muxArgs);
  });

  it('非 macOS 或 ANIM_HW_ENCODE=0 回落 libx264 -preset veryfast；设了 ANIM_X264_THREADS 优先守确定性 x264', () => {
    withThreads(undefined);
    const preview = renderParams('预览');
    const linuxArgs = encoderArgsOverride(preview, { platform: 'linux' })({ args: encodeArgs });
    expect(linuxArgs).toContain('libx264');
    expect(linuxArgs[linuxArgs.indexOf('-preset') + 1]).toBe('veryfast');

    process.env.ANIM_HW_ENCODE = '0';
    const disabledHwArgs = encoderArgsOverride(preview, { platform: 'darwin' })({ args: encodeArgs });
    expect(disabledHwArgs).toContain('libx264');
    expect(disabledHwArgs[disabledHwArgs.indexOf('-preset') + 1]).toBe('veryfast');

    delete process.env.ANIM_HW_ENCODE;
    withThreads('1');
    const deterministicPreview = renderParams('预览');
    const detArgs = encoderArgsOverride(deterministicPreview, { platform: 'darwin' })({ args: encodeArgs });
    expect(detArgs).toContain('libx264');
    expect(detArgs).toContain('-threads');
  });
});
