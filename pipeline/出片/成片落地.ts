// 成片落地共用尾部（拼成片.ts、剪成片.ts 共用）：
// 落点目录判定、拉响度与静音告警、ffmpeg concat 拷流封成片 + 时钟/帧数核验、--share 1080p60 AV1 分享版、字幕表/SRT、manifest 落盘与 _工作 清理。
import fs from 'node:fs';
import path from 'node:path';
import { config, draftRoot } from '../环境/配置.ts';
import { lowPriority, runCmd } from '../环境/子进程.ts';
import { atomicWrite } from '../渲/母版.ts';
import { videoInfo } from '../渲/探测.ts';
import { utcMonthDayTime, type RunRecord } from '../运行记录/记录.ts';
import type { stageTiming } from '../运行记录/阶段.ts';
import { shareAudioKbps, compressShareAudio, encodeShareVersion, measureLoudness, normalizeFilmSound } from '../合成/成片.ts';
import { srt, subtitleTableTsv, type SubtitleScreen } from '../合成/字幕.ts';
import { checkFilmClock, packetClockArgs } from './视频时钟.ts';

type StageTimer = ReturnType<typeof stageTiming>;

export const filmTruePeakLimit = -1;

/** 普通出片直出到草稿夹（直接指定落到交付或草稿，不写两份不复制；复用切片缓存）。和别的草稿一样 5 小时没动就删（环境/草稿.ts） */
export const draftFilmDir = (startMs: number, name: string) =>
  path.join(draftRoot(), `${utcMonthDayTime(startMs)}-${name.startsWith('工作-') ? name : `工作-${name}`}`);

export type FilmOutputTarget = 'delivery' | 'draft';

/** 解析非试看出片的落点：显式 target 优先；否则 --name 以「工作-」开头默认进草稿，其余进交付 */
export const resolveFilmTarget = (name: string, target?: FilmOutputTarget): FilmOutputTarget =>
  target ?? (name.startsWith('工作-') ? 'draft' : 'delivery');

/** 拉响度并记录静音告警 */
export const normalizeFilmTrack = (unnormalizedPath: string, workDir: string, runRecord: RunRecord) => {
  const result = normalizeFilmSound(unnormalizedPath, workDir);
  if (result.silent) runRecord.log('警告', `整片几乎没声音（${result.loudness.lufs} LUFS），不拉响度`);
  return result;
};

/** 画面切片列表经 ffmpeg concat 拷流接成一条并与完成音轨封进 mp4，核验帧数与数据包时钟后原子改名落盘 */
export const muxConcatFilm = async (opts: {
  dir: string;
  workDir: string;
  name: string;
  fps: number;
  totalFrames: number;
  entries: readonly { file: string; frames: number }[];
  finishedAudioPath: string;
  frameMismatchLabel: string;
}): Promise<string> => {
  const ffmpeg = config('ffmpeg');
  const concatListPath = path.join(opts.workDir, '接.txt');
  fs.writeFileSync(
    concatListPath,
    opts.entries.map((e) => `file '${e.file.replace(/'/g, "'\\''")}'\nduration ${(e.frames / opts.fps).toFixed(9)}\n`).join(''),
  );
  const filmPath = path.join(opts.dir, `${opts.name}.mp4`);
  const writingPath = path.join(opts.workDir, '成片.写入中.mp4');
  await runCmd(
    lowPriority([
      ffmpeg,
      '-v',
      'error',
      '-y',
      '-f',
      'concat',
      '-safe',
      '0',
      '-i',
      concatListPath,
      '-i',
      opts.finishedAudioPath,
      '-map',
      '0:v',
      '-map',
      '1:a',
      '-c',
      'copy',
      ...packetClockArgs(opts.fps),
      '-movflags',
      '+faststart',
      writingPath,
    ]),
  );
  const outputFrames = videoInfo(writingPath).frameCount;
  if (outputFrames !== opts.totalFrames) throw new Error(`成片 ${outputFrames} 帧，${opts.frameMismatchLabel}是 ${opts.totalFrames} 帧`);
  checkFilmClock(writingPath, opts.fps, opts.totalFrames);
  fs.renameSync(writingPath, filmPath);
  return filmPath;
};

export type ShareVersionManifest = {
  videoKbps: number;
  audioKbps: number;
  MB: number;
  limitDbfs: number;
  truePeakDbtp: number;
};

/** 按需压 1080p60 AV1 分享版、量真峰值、登记产物，返回写入 manifest 的字段和文件名 */
export const maybeEncodeShareVersion = async (opts: {
  dir: string;
  workDir: string;
  name: string;
  filmPath: string;
  enabled?: boolean;
  progress: ReturnType<typeof normalizeFilmSound>['progress'];
  margin: number;
  runRecord: RunRecord;
  timer: StageTimer;
}): Promise<{ fileName: string; manifestEntry: ShareVersionManifest } | null> => {
  if (!opts.enabled) return null;
  const shareFile = path.join(opts.dir, `${opts.name}-分享版1080p60.mp4`);
  const shareAudio = compressShareAudio(opts.progress, opts.margin, opts.workDir);
  const encoded = await encodeShareVersion(opts.filmPath, shareAudio.sound, shareFile);
  const truePeak = measureLoudness(shareFile).truePeak;
  if (truePeak > filmTruePeakLimit) opts.runRecord.log('警告', `分享版真峰值 ${truePeak.toFixed(1)} dBTP，压低限幅 6 次还超过 ${filmTruePeakLimit}`);
  opts.runRecord.artifacts.push(shareFile);
  opts.timer('分享版');
  return {
    fileName: path.basename(shareFile),
    manifestEntry: {
      videoKbps: encoded.kbps,
      audioKbps: shareAudioKbps,
      MB: Number(encoded.MB.toFixed(2)),
      limitDbfs: Number(shareAudio.limitDbfs.toFixed(2)),
      truePeakDbtp: truePeak,
    },
  };
};

/** 有字幕屏时落盘 字幕表.tsv 与 <片名>.srt，并写入 files 登记表 */
export const writeSubtitleFiles = (dir: string, name: string, screens: SubtitleScreen[], fps: number, files: Record<string, string>) => {
  if (!screens.length) return;
  atomicWrite(path.join(dir, '字幕表.tsv'), subtitleTableTsv(screens, fps));
  atomicWrite(path.join(dir, `${name}.srt`), srt(screens, fps));
  Object.assign(files, { subtitleTable: '字幕表.tsv', SRT: `${name}.srt` });
};

/** 写 manifest.json、删 _工作、登记成片产物 */
export const finalizeFilmDelivery = (opts: {
  dir: string;
  workDir: string;
  filmPath: string;
  manifest: unknown;
  runRecord: RunRecord;
  timer: StageTimer;
}) => {
  atomicWrite(path.join(opts.dir, 'manifest.json'), JSON.stringify(opts.manifest, null, 2) + '\n');
  fs.rmSync(opts.workDir, { recursive: true, force: true });
  opts.timer('写表');
  opts.runRecord.artifacts.push(opts.filmPath);
};
