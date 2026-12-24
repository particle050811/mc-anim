// 从同版成片取带原声的短段。只生成 Agent 审看用的草稿，不上传、不改交付件。
import fs from 'node:fs';
import path from 'node:path';
import { UsageError } from '../cli/参数.ts';
import { config } from '../环境/配置.ts';
import { lowPriority, runCapture, runCmd } from '../环境/子进程.ts';
import { hasAudioTrack } from '../渲/探测.ts';
import { checkFilmClock } from '../出片/视频时钟.ts';
import { readFilmManifest, segFrameFromManifest } from '../验收/对比配对.ts';
import { passShortGate } from '../闸/闸.ts';
import { isDraft, newPreviewDir } from './预览.ts';
import { gateAboveFrames, probeVideo } from './抽帧.ts';

type Clip = { start: number; end: number };

// 整片无法直接读取时按约 12 秒均分，避免末段只剩几帧。切点前后各留半秒，两边都能看到动作如何衔接。
export const splitReviewWindows = (frameCount: number, fps: number): Clip[] => {
  const count = Math.ceil(frameCount / Math.max(1, Math.floor(12 * fps)));
  const margin = Math.round(fps / 2);
  return Array.from({ length: count }, (_, i) => ({
    start: Math.max(0, Math.floor(i * frameCount / count) - margin),
    end: Math.min(frameCount, Math.floor((i + 1) * frameCount / count) + margin) - 1,
  }));
};

export const reviewWindows = (ranges: readonly string[], frameCount: number): Clip[] => ranges.map((range) => {
  const m = /^(\d+)-(\d+)$/.exec(range);
  if (!m) throw new UsageError(`看片要给连续的起帧-止帧，两端都算：${range}`);
  const start = Number(m[1]);
  const end = Number(m[2]);
  if (end < start || end >= frameCount) throw new UsageError(`看片范围应在 0～${frameCount - 1} 内且起帧不晚于止帧：${range}`);
  return { start, end };
});

export const clipArgs = (video: string, { start, end }: Clip, fps: number, file: string, copyVideo = false) => {
  // 起点向下取到微秒，向上舍入可能把目标帧裁掉。不要用 -frames:v 让带 B 帧的编码器提前结束音轨。
  const seek = start ? ['-ss', (Math.floor(start * 1e6 / fps) / 1e6).toFixed(6)] : [];
  const scale = "scale='min(960,iw)':'min(960,ih)':force_original_aspect_ratio=decrease:force_divisible_by=2:flags=fast_bilinear";
  const picture = copyVideo ? ['-c:v', 'copy'] : [
    // 粒子密集的 12 秒片段单用 CRF 曾到 26 MB。限制短时码率，精确细节仍看原片。
    '-vf', scale, '-fps_mode', 'passthrough', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-maxrate', '3600k', '-bufsize', '3600k',
    '-threads', '2', '-pix_fmt', 'yuv420p'];
  return ['-v', 'error', '-nostdin', '-n', '-threads', '2', ...seek, '-i', video,
    '-map', '0:v:0', '-map', '0:a:0?', '-t', ((end - start + 1) / fps).toFixed(6),
    ...picture, '-c:a', 'copy', '-movie_timescale', '48000', '-movflags', '+faststart', file];
};

export const reviewClips = async (video: string, ranges: readonly string[] | 'split', topic: string, forceH264 = false) => {
  if (!isDraft(topic)) throw new UsageError('看片短段只用于自查，主题以「工作-」开头。给用户看的片子用 anim film');
  if (!fs.statSync(video, { throwIfNoEntry: false })?.isFile()) throw new UsageError(`没有 ${video} 这个视频文件`);
  const { frameCount, fps, width, height } = probeVideo(video);
  if (!fps) throw new UsageError('看片按成片帧号定位，需要恒定帧率的视频');
  const clips = ranges === 'split' ? splitReviewWindows(frameCount, fps) : reviewWindows(ranges, frameCount);
  const manifest = readFilmManifest(video, { frameCount, fps });
  const sound = hasAudioTrack(video);
  // 只对分享规格的 AV1 MP4 直拷。母版和显式兼容模式仍走轻量 H.264。
  const copyVideo = !forceH264 && width === 1920 && height === 1080 && fps === 60 && /\.mp4$/i.test(video)
    && runCapture([config('ffprobe'), '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=codec_name', '-of', 'csv=p=0', video]).trim() === 'av1';
  const dir = newPreviewDir(topic);
  const table = path.join(dir, '00-帧表.tsv');
  fs.writeFileSync(table, '短片\t短片帧\t成片帧\t段\t段内帧\t片源\n', { flag: 'wx' });
  const digits = Math.max(2, String(clips.length).length);
  const files: string[] = [];
  const run = async () => {
    for (const [i, clip] of clips.entries()) {
      const { start, end } = clip;
      const name = `${String(i + 1).padStart(digits, '0')}-第${start}-${end}帧.mp4`;
      const file = path.join(dir, name);
      await runCmd(lowPriority([config('ffmpeg'), ...clipArgs(video, clip, fps, file, copyVideo)]));
      checkFilmClock(file, fps, end - start + 1, copyVideo ? 'frame' : 'packet');
      if (sound && !hasAudioTrack(file)) throw new Error(`${name} 未保留原声`);
      const rows: string[] = [];
      for (let f = start; f <= end; f++) {
        const ref = manifest && segFrameFromManifest(manifest, f);
        rows.push([name, f - start, f, ref?.segKey, ref?.frame, f === start ? video : ''].join('\t'));
      }
      fs.appendFileSync(table, rows.join('\n') + '\n');
      files.push(file);
      console.log(`${file}（第 0 帧对应原片第 ${start} 帧，${fps} fps，${sound ? '原声直拷' : '原片无声轨'}）`);
    }
  };
  const frames = clips.reduce((sum, { start, end }) => {
    const key = manifest?.file?.film === path.basename(video) ? manifest.segment?.findLast((s) => s.filmStartFrame <= start)?.filmStartFrame : undefined;
    return sum + end - (key ?? start) + 1;
  }, 0);
  if (frames > gateAboveFrames) await passShortGate(run, undefined, {}, { kind: 'preview clip' });
  else await run();
  return [...files, table];
};
