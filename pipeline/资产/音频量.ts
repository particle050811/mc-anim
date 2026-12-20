// 音频入库时顺手量出的元数据，作为可选字段写进资产锁：时长（秒）、峰值（采样峰值 dBFS）、响度（EBU R128 积分响度 LUFS）。
// 给按目标响度挂 cue 的助手用（比如「放(资产, 帧, 目标dB)」算增益），不用每次现解码。
// 指纹只认锁里的 sha256（指纹/默克尔.ts、资产/esbuild插件.ts），这几个字段加不加、变不变都不让段过期。
// ffmpeg 的 ebur128 出积分响度和峰值，ffprobe 出时长。量法全仓库（TS 这边）只有这一份：入库、assets measure 补老条目、anim cues 现量（段框架/音频数.ts）、
// 出片量成片和分享版（合成/成片.ts）、验收量整段响度（验收/比较.ts）、复看逐段量（验收/响度命令.ts）都调这里，锁里的数和 cue 助手 放() 现量的数才逐位一样。
// Python 的配音链（py/anim_py/配音/处理.py）自己调 ffmpeg 量，同一个滤镜。
import path from 'node:path';
import { config } from '../环境/配置.ts';
import { lowPriority, tryRun, tryRunAsync } from '../环境/子进程.ts';
import type { LockEntry } from './资产锁.ts';

export const audioExtensions = new Set(['.ogg', '.wav', '.mp3', '.m4a', '.flac', '.aac', '.opus']);
const isAudio = (file: string) => audioExtensions.has(path.extname(file).toLowerCase());

export type AudioMetadata = Pick<LockEntry, 'duration' | 'peakDb' | 'loudness'>;

/** ebur128 汇总里的积分响度（LUFS）、峰值（dBFS）；-inf 给 -Infinity，没有的不给 */
const readEbur128Summary = (stderr: string): { lufs?: number; peak?: number } => {
  const ebuSummary = stderr.slice(stderr.lastIndexOf('Summary:'));
  const matchNum = (re: RegExp) => {
    const m = re.exec(ebuSummary)?.[1];
    return m === undefined ? undefined : m === '-inf' ? -Infinity : Number(m);
  };
  return { lufs: matchNum(/I:\s+(-?[\d.]+|-inf) LUFS/), peak: matchNum(/Peak:\s+(-?[\d.]+|-inf) dBFS/) };
};

/** ebur128 逐块的一行：t 是这 100 毫秒块的末尾（秒），瞬时 M（向前 0.4 秒的窗）、短时 S（3 秒窗），framePeak 是这一块里各声道峰值最大的（peak=true 时是真峰） */
export type Ebur128Block = { t: number; momentary: number; shortTerm: number; framePeak?: number };

const loudnessValue = (s: string) => (s === '-inf' || s === 'nan' ? -Infinity : Number(s));
const blockLine = /\bt:\s*([\d.]+)\s+TARGET:\S+\s+LUFS\s+M:\s*(-?[\d.]+|-inf|nan)\s+S:\s*(-?[\d.]+|-inf|nan)(?:.*?\bF[ST]PK:\s*((?:(?:-?[\d.]+|-inf)\s+)+)dBFS)?/;

/** framelog=info 打的逐块行（t: … M: … S: … FTPK: 左 右 dBFS）；窗还没满的头几块 M、S 是 -120.7，照原样给 */
export const parseEbur128Blocks = (stderr: string): Ebur128Block[] =>
  stderr.split('\n').flatMap((line) => {
    const m = blockLine.exec(line);
    if (!m) return [];
    const peaks = m[4]?.trim().split(/\s+/).map(loudnessValue);
    return [{ t: Number(m[1]), momentary: loudnessValue(m[2]!), shortTerm: loudnessValue(m[3]!), ...(peaks?.length ? { framePeak: Math.max(...peaks) } : {}) }];
  });

type Ebur128Opts = { peak?: 'sample' | 'true'; lowPriority?: boolean; range?: { startSec: number; endSec: number }; blocks?: boolean };

const ebur128Cmd = (file: string, o: Ebur128Opts) => {
  const trim = o.range ? `atrim=start=${o.range.startSec.toFixed(6)}:end=${o.range.endSec.toFixed(6)},` : '';
  const cmd = [config('ffmpeg'), '-hide_banner', '-nostats', '-nostdin', '-i', file, '-map', '0:a:0', '-af', `${trim}ebur128=peak=${o.peak ?? 'sample'}:framelog=${o.blocks ? 'info' : 'quiet'}`, '-f', 'null', '-'];
  return o.lowPriority ? lowPriority(cmd) : cmd;
};

const finishEbur128 = (file: string, r: { exitCode: number | null; stderr: string }, blocks?: boolean) => {
  if (r.exitCode !== 0) throw new Error(`量不了 ${file}：${r.stderr.slice(-300)}`);
  return { ...readEbur128Summary(r.stderr), stderr: r.stderr, ...(blocks ? { blocks: parseEbur128Blocks(r.stderr) } : {}) };
};

/**
 * ffmpeg 的 ebur128 量第一条音轨：积分响度（LUFS）、峰值（dBFS，peak 选采样峰或真峰）；静音是 -Infinity，汇总里没有的不给。ffmpeg 失败就抛。
 * range 只量 [起秒, 止秒) 这一截（atrim 按样本截，逐段响度用）；blocks 另给逐 100 毫秒块（找最响、最静处用）
 */
export const measureEbur128 = (file: string, o: Ebur128Opts = {}) => finishEbur128(file, tryRun(ebur128Cmd(file, o)), o.blocks);

/** 异步版 measureEbur128：与 PCM 流扫描、视频解帧并发跑，不阻塞事件循环 */
export const measureEbur128Async = async (file: string, o: Ebur128Opts = {}) => finishEbur128(file, await tryRunAsync(ebur128Cmd(file, o)), o.blocks);

/** 解析 ffmpeg -af ebur128=peak=sample 的 stderr 和 ffprobe 的时长；静音的峰值是 -inf，量不出的字段不给 */
export const parseEbur128 = (stderr: string, durationText?: string): AudioMetadata => {
  const r: AudioMetadata = {};
  const { lufs, peak } = readEbur128Summary(stderr);
  const t = Number(durationText?.trim());
  if (durationText?.trim() && Number.isFinite(t)) r.duration = Math.round(t * 1e6) / 1e6;
  if (peak !== undefined && Number.isFinite(peak)) r.peakDb = Math.round(peak * 100) / 100;
  if (lufs !== undefined && Number.isFinite(lufs)) r.loudness = Math.round(lufs * 100) / 100;
  return r;
};

/** 量一个音频文件；ffmpeg 失败就抛 */
const measureAudioFile = (file: string): AudioMetadata => {
  const { stderr } = measureEbur128(file);
  const d = tryRun([config('ffprobe'), '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]);
  return parseEbur128(stderr, d.exitCode === 0 ? d.stdout : undefined);
};

/** 量一个音频文件，时长必须量得出（声音表、补锁都要时长）；峰值、响度量不出（静音）照常不给 */
export const measureAudio = (file: string): AudioMetadata & { duration: number } => {
  const r = measureAudioFile(file);
  if (r.duration === undefined || !(r.duration > 0)) throw new Error(`ffprobe 量不出 ${file} 的时长`);
  return { ...r, duration: r.duration };
};

/** 是音频就量了并进锁条目，不是原样返回。量不出（没装 ffmpeg、文件解不开）只警告：这几个字段可选，不挡入库 */
export const withAudioMetadata = (entry: LockEntry, file: string): LockEntry => {
  if (!isAudio(file) && !audioExtensions.has(entry.suffix)) return entry;
  try {
    return { ...entry, ...measureAudioFile(file) };
  } catch (e) {
    console.warn(`（没量出时长、响度：${(e as Error).message.split('\n')[0]}）`);
    return entry;
  }
};
