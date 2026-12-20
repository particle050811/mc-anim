// ffprobe 读数：视频帧数（按包数，不信容器里写的时长）、宽高、时长、帧率、像素格式、图片尺寸。
import { config } from '../环境/配置.ts';
import { runCapture } from '../环境/子进程.ts';

const parseFrameRate = (rate?: string): number | null => {
  const [n, d] = (rate ?? '').split('/').map(Number);
  return n && d ? n / d : null;
};

export const videoInfo = (file: string) => {
  const out = runCapture([config('ffprobe'), '-v', 'error', '-count_packets', '-select_streams', 'v:0', '-show_entries', 'stream=nb_read_packets,width,height,r_frame_rate', '-of', 'json', file]);
  const s = JSON.parse(out).streams[0] as { nb_read_packets: string; width: number; height: number; r_frame_rate?: string };
  const [n, d] = (s.r_frame_rate ?? '').split('/').map(Number);
  return { frameCount: Number(s.nb_read_packets), width: s.width, height: s.height, fps: n && d ? n / d : null };
};

export type VideoProbe = { frameCount: number; fps: number | null; width: number; height: number };

/** 帧数和帧率；r_frame_rate、avg_frame_rate 一样才算恒定帧率（fps 不是 null），不一样的从头解 */
export const probeVideo = (file: string): VideoProbe => {
  const out = runCapture([config('ffprobe'), '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height,r_frame_rate,avg_frame_rate,nb_frames', '-of', 'json', file]);
  const s = (JSON.parse(out) as { streams?: { width: number; height: number; r_frame_rate?: string; avg_frame_rate?: string; nb_frames?: string }[] }).streams?.[0];
  if (!s) throw new Error(`${file} 里没有视频流`);
  const rate = parseFrameRate(s.r_frame_rate);
  const fps = rate !== null && s.r_frame_rate === s.avg_frame_rate ? rate : null;
  const frameCount = Number(s.nb_frames) || videoInfo(file).frameCount;
  return { frameCount, fps, width: s.width, height: s.height };
};

/** 视频的帧率（r_frame_rate）；读不出按 60 */
export const probeFps = (file: string) => {
  const r = runCapture([config('ffprobe'), '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=r_frame_rate', '-of', 'csv=p=0', file]).trim();
  return parseFrameRate(r) ?? 60;
};

/** 视频第一条流的像素格式（如 yuv420p） */
export const probePixelFormat = (file: string) =>
  runCapture([config('ffprobe'), '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=pix_fmt', '-of', 'csv=p=0', file]).trim();

/** 静态图（png/jpg）的宽高 */
export const probeImage = (file: string) => {
  const out = runCapture([config('ffprobe'), '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'json', file]);
  const s = (JSON.parse(out) as { streams?: { width: number; height: number }[] }).streams?.[0];
  if (!s) throw new Error(`${file} 读不出宽高`);
  return { width: s.width, height: s.height };
};

export const hasAudioTrack = (file: string) =>
  runCapture([config('ffprobe'), '-v', 'error', '-select_streams', 'a', '-show_entries', 'stream=index', '-of', 'csv=p=0', file]).trim() !== '';

export const probeDurationSec = (file: string) => Number(runCapture([config('ffprobe'), '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]).trim());
