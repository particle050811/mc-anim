// anim preview frames：从成片（任何 ffmpeg 读得了的视频）按帧号抽图，代替看片时自己写 ffmpeg 抽 4K PNG（12-05 草稿里这种夹一个 0.4～0.9 GB）。
// 默认给 Agent 自己看：长边缩到 1920（4K 成片出 1920×1080）、JPEG；--full 出原样 PNG（原分辨率、无损），要当证据时用。
// 文件名 <视频名>-第NNNN帧.<jpg|png>，帧号是视频里的第几帧（从 0 数）。视频旁边有 anim film 的 manifest.json 就另写 00-帧表.tsv（成片帧 → 段、段内帧），
// 好接着 anim still <段> <段内帧> --tele 看细节。
// 抽法：恒定帧率的视频按帧号算时刻先跳（-ss 放在 -i 前面，跳到前一个关键帧再解到那一帧，和从头解逐字节一样），隔得远的几帧各跳一次；
// 帧率不恒定的从头解、按帧序号选。ffmpeg 9 没有 -vsync，用 -fps_mode passthrough。
import fs from 'node:fs';
import path from 'node:path';
import { config } from '../环境/配置.ts';
import { lowPriority, runCapture, runCmd } from '../环境/子进程.ts';
import { frameSelectExpr, pickFrameBatch } from '../验收/帧流.ts';
import { videoInfo } from '../渲/探测.ts';

/** 给 Agent 看的长边（Claude 看图长边超过约 1568 像素先缩小，再大没用） */
export const agentLongEdge = 1920;
/**
 * ffmpeg mjpeg 编码器的 -q:v（2～31，越小越好）。Agent 定的：和 anim still 的 JPEG 质量 85（Chrome 截图，libjpeg 的质量刻度）同几帧比过体积、清楚程度，
 * 取 3（见 .agents/memory/代码/望远.md「Agent 自己看的图」）
 */
export const agentMjpegQscale = 3;
/** 两帧隔得比这远就分开跳（一次跳转只省掉前面的解码，隔得近的连着解更快） */
const seekGapFrames = 600;

/** 帧号写法：空格、逗号隔开的 N、a-b、a-b:步长（闭区间）；返回去重排好的帧号 */
export const parseFrameSpec = (items: readonly string[], frameCount?: number): number[] => {
  const frames = new Set<number>();
  for (const item of items.flatMap((x) => x.trim().split(/\s*,\s*|\s+/)).filter(Boolean)) {
    const m = /^(\d+)(?:-(\d+)(?::(\d+))?)?$/.exec(item);
    if (!m) throw new Error(`帧号要写成 N、a-b 或 a-b:步长：${item}`);
    const [a, b, step] = [Number(m[1]), Number(m[2] ?? m[1]), Number(m[3] ?? 1)];
    if (![a, b, step].every(Number.isSafeInteger)) throw new Error(`帧号或步长过大：${item}`);
    if (a > b) throw new Error(`帧范围起点比终点大：${item}`);
    if (step < 1) throw new Error(`步长要是正整数：${item}`);
    if (frameCount !== undefined && (a >= frameCount || a + Math.floor((b - a) / step) * step >= frameCount))
      throw new Error(`只有 ${frameCount} 帧（0～${frameCount - 1}），请求超出范围：${item}`);
    for (let f = a; f <= b; f += step) frames.add(f);
  }
  if (!frames.size) throw new Error('请指定要抽取的帧号');
  return [...frames].sort((x, y) => x - y);
};

/** 排好的帧号按间隔分组：组内相邻两帧隔不到 gap 帧 */
export const clusterFrames = (frames: readonly number[], gap = seekGapFrames, starts: readonly number[] = []): number[][] => {
  const groups: number[][] = [];
  for (const f of frames) {
    const last = groups.at(-1);
    // 成片每段从关键帧开始。中间隔过一个段首时，跳到目标前半帧可略掉前段尾巴。
    // 留 40 帧给另起进程和解码预滚；目标正好是段首时前半帧仍在上一段，不能据此拆开。
    const previous = last?.at(-1);
    if (last && previous !== undefined && f - previous < gap && !(f - previous > 40 && starts.some((k) => k > previous + 40 && k < f))) last.push(f);
    else groups.push([f]);
  }
  return groups;
};

/** 一次要解的帧超过这么多才排放行闸：4K 成片解 600 帧十来秒（12-06 量的，整片 5052 帧从头解 111 秒） */
export const gateAboveFrames = 600;

/** 组间按段首跳解，组内帧号连续；超长列表再按平台命令行预算切批。 */
export const extractionGroups = (frames: readonly number[], fps: number | null, starts: readonly number[] = []) =>
  (fps === null ? [frames] : clusterFrames(frames, seekGapFrames, starts)).flatMap(pickFrameBatch);

export const decodedFrames = (frames: readonly number[], fps: number | null, starts: readonly number[] = []) =>
  extractionGroups(frames, fps, starts).reduce((n, group) => {
    // -ss 跳到目标前半帧。新拆的小组也要把段首关键帧到目标的预滚计入放行闸，不能只数选中的帧。
    const first = group[0]!;
    const from = fps === null ? 0 : (starts.findLast((k) => k < first) ?? first);
    return n + group.at(-1)! - from + 1;
  }, 0);

/** select 表达式：帧序号 n（跳转后从 0 数）是不是要的 */
export const selectExpr = (frames: readonly number[], offset: number) => frameSelectExpr(frames.map((f) => f - offset)).replaceAll(',', '\\,');

export type VideoProbe = { frameCount: number; fps: number | null; width: number; height: number };

/** 帧数和帧率；r_frame_rate、avg_frame_rate 一样才算恒定帧率（fps 不是 null），不一样的从头解 */
export const probeVideo = (file: string): VideoProbe => {
  const out = runCapture([config('ffprobe'), '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height,r_frame_rate,avg_frame_rate,nb_frames', '-of', 'json', file]);
  const s = (JSON.parse(out) as { streams?: { width: number; height: number; r_frame_rate?: string; avg_frame_rate?: string; nb_frames?: string }[] }).streams?.[0];
  if (!s) throw new Error(`${file} 里没有视频流`);
  const rate = (r?: string) => {
    const [n, d] = (r ?? '').split('/').map(Number);
    return n && d ? n / d : null;
  };
  const fps = rate(s.r_frame_rate) !== null && s.r_frame_rate === s.avg_frame_rate ? rate(s.r_frame_rate) : null;
  const frameCount = Number(s.nb_frames) || videoInfo(file).frameCount;
  return { frameCount, fps, width: s.width, height: s.height };
};

/** 一组帧的 ffmpeg 参数：给了 fps 就先跳到 (第一帧 − 半帧) 秒，跳完从这一帧数 n */
export const extractArgs = (o: { video: string; frames: readonly number[]; fps: number | null; full: boolean; pattern: string }): string[] => {
  const offset = o.fps === null ? 0 : o.frames[0]!;
  const seek = o.fps === null || offset === 0 ? [] : ['-ss', ((offset - 0.5) / o.fps).toFixed(6)];
  // 先照视频标的色彩（成片标 bt709）转 RGB 再缩：先在 YUV 里缩再转，整张暗 2～3 级（12-06 量过）。
  // JPEG 存 4:2:0（同 anim still 的 Chrome 截图），比 4:4:4 小三成、亮度一样清楚
  const scale = `scale='if(gt(iw,ih),min(${agentLongEdge},iw),-2)':'if(gt(iw,ih),-2,min(${agentLongEdge},ih))':flags=lanczos`;
  const vf = [`select='${selectExpr(o.frames, offset)}'`, 'format=rgb24', ...(o.full ? [] : [scale, 'format=yuvj420p'])].join(',');
  const encode = o.full ? [] : ['-q:v', String(agentMjpegQscale)];
  return ['-v', 'error', '-nostdin', ...seek, '-i', o.video, '-map', '0:v:0', '-vf', vf, '-fps_mode', 'passthrough', '-frames:v', String(o.frames.length), ...encode, o.pattern];
};

export const frameFileName = (video: string, frame: number, digits: number, ext: string) => `${path.parse(video).name}-第${String(frame).padStart(digits, '0')}帧.${ext}`;

/** 抽到 dir 里；返回各帧的文件（按帧号） */
export const extractFrames = async (video: string, frames: readonly number[], dir: string, o: { full: boolean; probe: VideoProbe; starts?: readonly number[] }): Promise<string[]> => {
  const ext = o.full ? 'png' : 'jpg';
  const digits = Math.max(4, String(frames.at(-1) ?? 0).length);
  const groups = extractionGroups(frames, o.probe.fps, o.starts);
  const files: string[] = [];
  for (const [i, group] of groups.entries()) {
    const tmpPrefix = `.抽帧-${process.pid}-${i}-`;
    await runCmd(lowPriority([config('ffmpeg'), ...extractArgs({ video, frames: group, fps: o.probe.fps, full: o.full, pattern: path.join(dir, `${tmpPrefix}%06d.${ext}`) })]));
    for (const [k, f] of group.entries()) {
      const tmp = path.join(dir, `${tmpPrefix}${String(k + 1).padStart(6, '0')}.${ext}`);
      if (!fs.existsSync(tmp)) throw new Error(`ffmpeg 没出第 ${f} 帧（视频可能比它报的短，或者帧率不是真的恒定）`);
      const dest = path.join(dir, frameFileName(video, f, digits, ext));
      fs.renameSync(tmp, dest);
      files.push(dest);
    }
  }
  return files;
};
