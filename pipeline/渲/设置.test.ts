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
