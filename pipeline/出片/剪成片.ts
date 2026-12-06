// anim film --cut <剪辑表>：照作品 发布/<名>.toml 的剪辑表出片（用户 12-05 定古城单独发布：截段头尾、开头借后面的高光、黑场、定格；决策/0019）。
// 和整段接（拼成片.ts）是同一条出片路：表里用到的段缺切片照常渲（渲段.ts），有就复用；不同的是画面要截，不能拷流，按各截从切片截出来重压（同切片的编码参数），再拷流接起来。
//   画面：每截单独压一个小片（trim 按段内帧号截，黑场 lavfi 纯黑，定格 tpad 复制最后一帧），压完用 concat 拷流接、套成片时钟（视频时钟.ts）；重压在渲染闸里排；
//     小片按内容键缓存（缓存/剪辑截.ts）：截和源切片都没变就直接用上次压的，只重压没命中的；--no-cut-cache 不读也不写；
//   声音：各段 wav 按样本截、接，截点淡（剪辑表.ts 的 mixCutSound），表里写了 配乐 就整条叠上（mixMusicBed），再走整片那套拉响度（合成/成片.ts 的 normalizeFilmSound）；
//   字幕已画在切片里，SRT、字幕表按逐截重算；交付夹的拼接表换成 逐截表.tsv，manifest 记剪辑表原文和各段指纹，时间轴按逐截搬（剪辑表.ts 的 remapTimeline）。
import fs from 'node:fs';
import path from 'node:path';
import { filmStartFrameTable } from '../../engine/段/出帧.ts';
import { segFrameCount } from '../../engine/段/段定义.ts';
import type { RenderLevel } from '../../engine/段/设置值.ts';
import { cutPieceCacheDir, deliveryRoot } from '../环境/作品数据.ts';
import { config, dataRoot } from '../环境/配置.ts';
import { fileSha } from '../环境/去重.ts';
import { sweepDraftsOnce } from '../环境/草稿.ts';
import { commitStatus, relativeToCodeRoot } from '../环境/路径.ts';
import { workName, workRoot } from '../环境/作品.ts';
import { lowPriority, runCaptureBytes, runCmd } from '../环境/子进程.ts';
import { loadAllSegments, type SegInfo } from '../清单/清单.ts';
import { atomicWrite } from '../渲/母版.ts';
import { realBackend, type RenderBackend } from '../渲/后端.ts';
import { filmProfile, renderParams } from '../渲/设置.ts';
import { probeDurationSec, videoInfo } from '../渲/探测.ts';
import { utcTime, utcMonthDayTime, type RunRecord } from '../运行记录/记录.ts';
import { stageTiming } from '../运行记录/阶段.ts';
import { readWorkAssetLock, resolveAsset } from '../资产/资产锁.ts';
import { unnormalizedFile } from '../合成/交付.ts';
import { toFloat32 } from '../合成/音频.ts';
import { shareAudioKbps, compressShareAudio, encodeShareVersion, measureLoudness, normalizeFilmSound } from '../合成/成片.ts';
import { placeFilmSubtitles } from '../合成/段字幕.ts';
import { srt, subtitleTableTsv } from '../合成/字幕.ts';
import { cutPieceFormat, cutPieceKey, encoderIdentity, storeCutPiece, takeCutPiece, type CutPieceKeyInput } from '../缓存/剪辑截.ts';
import { cutSampleRate, cutTableTsv, expandCutList, mixCutSound, mixMusicBed, parseCutList, parseCutMusic, remapScreens, remapTimeline, type CutPiece, type CutSegInfo } from './剪辑表.ts';
import { renderSegments } from './渲段.ts';
import { draftFilmDir, resolveFilmTarget, type FilmOutputTarget } from './拼成片.ts';
import { checkFilmClock, packetClockArgs } from './视频时钟.ts';
import { timelineFileName } from './时间轴.ts';
import { buildFilmTimeline } from './时间轴文件.ts';

const truePeakLimit = -1;
/** 剪辑表配乐的增益：规矩「配乐」整条固定 −12 dB，和 engine/audio/混音.ts 的 musicVolume 同一条规矩（那个模块读渲染输入、不纯，pipeline 引不了，所以在这里另写） */
const cutMusicGain = 10 ** (-12 / 20);

/** --cut 的值：带 .toml 或路径分隔符的当文件路径，否则是作品 发布/ 下的表名 */
export const resolveCutFile = (arg: string, root = workRoot()) => (/\.toml$/i.test(arg) || /[\\/]/.test(arg) ? path.resolve(arg) : path.join(root, '发布', `${arg}.toml`));
/** 剪辑表默认的片名：表的文件名去掉 .toml */
export const cutFilmName = (cutFile: string) => path.basename(cutFile).replace(/\.toml$/i, '');

/** 一截压成一个小片：同切片的 x264 参数（渲/设置.ts 的 renderParams），按帧号截、时间戳按帧号重排，不丢帧不补帧 */
const encodePieceArgs = (p: CutPiece, slice: string | null, out: string, fps: number, size: { width: number; height: number }, level: RenderLevel): string[] => {
  const q = renderParams(level);
  const encode = ['-an', '-c:v', 'libx264', '-preset', q.x264Preset, '-crf', String(q.crf), '-maxrate', q.encodingMaxRate, '-bufsize', q.encodingBufferSize, '-pix_fmt', q.pixelFormat,
    '-colorspace', q.colorSpace, '-color_primaries', q.colorSpace, '-color_trc', q.colorSpace, '-color_range', 'tv', ...(q.x264Threads === undefined ? [] : ['-threads', String(q.x264Threads)]),
    '-fps_mode', 'passthrough', '-frames:v', String(p.frameCount), out];
  const retime = `settb=1/${fps},setpts=N`;
  if (p.kind === 'black') return ['-f', 'lavfi', '-i', `color=c=black:s=${size.width}x${size.height}:r=${fps}`, '-vf', retime, ...encode];
  const base = p.kind === 'freeze' ? `trim=start_frame=${p.from}:end_frame=${p.to},${retime},tpad=stop_mode=clone:stop=${p.frameCount - 1}` : `trim=start_frame=${p.from}:end_frame=${p.to},${retime}`;
  // 画淡入、画淡出：截好（定格补好帧）以后按这一截自己的帧号淡，黑是 tv 范围的黑（Y=16），和黑场一样
  const fades = [
    ...(p.pictureFadeInFrames > 0 ? [`fade=t=in:s=0:n=${p.pictureFadeInFrames}`] : []),
    ...(p.pictureFadeOutFrames > 0 ? [`fade=t=out:s=${p.frameCount - p.pictureFadeOutFrames}:n=${p.pictureFadeOutFrames}`] : []),
  ];
  return ['-i', slice!, '-vf', [base, ...fades].join(','), ...encode];
};

/** 一截的缓存键各项（缓存/剪辑截.ts）：参数照 encodePieceArgs 现拼、路径换成占位，影响输出字节的都在里面；成片里的位置、注、声淡不影响画面，不进键 */
export const pieceKeyInput = (p: CutPiece, sliceSha: string | null, fps: number, size: { width: number; height: number }, level: RenderLevel, encoder: string): CutPieceKeyInput => ({
  encoder, sliceSha, level, fps, width: size.width, height: size.height,
  kind: p.kind, from: p.from, to: p.to, frameCount: p.frameCount, pictureFadeInFrames: p.pictureFadeInFrames, pictureFadeOutFrames: p.pictureFadeOutFrames,
  args: encodePieceArgs(p, p.kind === 'black' ? null : '<源切片>', '<小片>', fps, size, level),
});

/** 这次各截用没用上缓存：hits 命中几截、几帧、当初一共压了几秒（就是这次省下的）；misses 重压几截、几帧、几秒 */
export type PieceCacheStats = { enabled: boolean; hits: number; hitFrames: number; savedSec: number; misses: number; missFrames: number; encodeSec: number };
const pieceCacheLine = (s: PieceCacheStats, total: number) =>
  !s.enabled
    ? `截缓存没开（--no-cut-cache）：${s.misses} 截全部重压，${s.missFrames} 帧，${s.encodeSec.toFixed(1)} 秒`
    : `截缓存：命中 ${s.hits}/${total} 截（${s.hitFrames} 帧，省约 ${s.savedSec.toFixed(1)} 秒），重压 ${s.misses} 截（${s.missFrames} 帧，${s.encodeSec.toFixed(1)} 秒）`;

/** checkSegments：渲之前查用到的段（命令里查段框架的声音表和 cue 对没对齐）；backend 默认真的（渲/后端.ts），测试传假的；pieceCache: false 不读也不写截缓存 */
export const assembleCutFilm = async (cutFile: string, opts: { level: RenderLevel; name: string; rerender?: boolean; shareVersion?: boolean; target?: FilmOutputTarget; loadLimit?: number; pieceCache?: boolean; runRecord: RunRecord; backend?: RenderBackend; checkSegments?: (segments: SegInfo[]) => void }) => {
  const startMs = Date.now();
  if (!fs.existsSync(cutFile)) throw new Error(`剪辑表 ${cutFile} 不存在（表放在作品目录 发布/<名>.toml，--cut 给表名或路径）`);
  const cutText = fs.readFileSync(cutFile, 'utf8');
  const entries = parseCutList(cutText, path.basename(cutFile));
  // 配乐的字节先找到，缺了在渲段之前就报
  const music = parseCutMusic(cutText, path.basename(cutFile));
  const musicFile = music ? resolveAsset(music.asset, readWorkAssetLock(workRoot())).file : null;
  const allSegments = await loadAllSegments();
  const fps = filmProfile().fps;
  const mainCut = allSegments.filter((s) => s.章 !== '核对');
  const startFrames = filmStartFrameTable(allSegments, fps);
  const segInfos: CutSegInfo[] = mainCut.map((s) => ({ key: s.key, serial: s.serial, frameCount: segFrameCount(s.segment, fps), workStartFrame: startFrames.get(s.key)! }));
  const segMap = new Map(segInfos.map((s) => [s.key, s]));
  const pieces = expandCutList(entries, segInfos, fps);
  const totalFrames = pieces.reduce((a, p) => a + p.frameCount, 0);
  console.log(`== 剪辑表 ${path.basename(cutFile)}：${entries.length} 条展开成 ${pieces.length} 截，${totalFrames} 帧（${(totalFrames / fps).toFixed(3)} 秒）`);
  const timer = stageTiming(opts.runRecord.stage, `film剪辑:${workName()}/${opts.name}:${opts.level}`);

  // 用到的段按清单顺序渲（缺的渲，有的复用）
  const used = mainCut.filter((s) => pieces.some((p) => p.segment === s.key));
  opts.checkSegments?.(used);
  const outputs = await renderSegments(allSegments, used, opts.level, { rerender: opts.rerender, loadLimit: opts.loadLimit, runRecord: opts.runRecord, backend: opts.backend });
  const skipped = used.filter((s) => !outputs.some((r) => r.segment === s));
  if (skipped.length) throw new Error(`${skipped.map((s) => s.key).join('、')} 没渲（本机没有区段包），剪不成；别的段已渲好`);
  const artifact = new Map(outputs.map((r) => [r.segment.key, r]));
  timer('渲段');

  const outputTarget = resolveFilmTarget(opts.name, opts.target);
  if (outputTarget === 'draft') sweepDraftsOnce();
  const dir = outputTarget === 'draft' ? draftFilmDir(startMs, opts.name) : path.join(deliveryRoot(), `${utcMonthDayTime(startMs)}-${opts.name}`);
  if (fs.existsSync(dir)) throw new Error(`${dir} 已经有了，不覆盖（过一分钟再出或换 --name）`);
  const workDir = path.join(dir, '_工作');
  fs.mkdirSync(workDir, { recursive: true });
  const ffmpeg = config('ffmpeg');

  // 声音：各段 wav 解成 48k 双声道 float，按样本截接淡，存无损的未拉响度整片
  const pcm = new Map<string, Float32Array>();
  const read = (segKey: string) => {
    let x = pcm.get(segKey);
    if (!x) {
      x = toFloat32(runCaptureBytes([ffmpeg, '-v', 'error', '-i', artifact.get(segKey)!.sound, '-vn', '-ac', '2', '-ar', String(cutSampleRate), '-f', 'f32le', '-']));
      pcm.set(segKey, x);
    }
    return x;
  };
  const sound = mixCutSound(pieces, read, fps);
  if (music && musicFile) {
    // 配乐整条固定 −12 dB 直接叠（规矩「配乐」），再和音效一起拉响度
    const bed = toFloat32(runCaptureBytes([ffmpeg, '-v', 'error', '-i', musicFile, '-vn', '-ac', '2', '-ar', String(cutSampleRate), '-f', 'f32le', '-']));
    const span = mixMusicBed(sound, bed, music, cutMusicGain);
    console.log(`== 配乐 ${music.asset}：成片第 ${(span.fromSample / cutSampleRate).toFixed(2)}～${(span.toSample / cutSampleRate).toFixed(2)} 秒`);
  }
  const unnormalizedPath = path.join(dir, unnormalizedFile);
  runCaptureBytes([ffmpeg, '-v', 'error', '-y', '-f', 'f32le', '-ar', String(cutSampleRate), '-ac', '2', '-i', '-', '-c:a', 'flac', '-sample_fmt', 's16', unnormalizedPath], { input: Buffer.from(sound.buffer, sound.byteOffset, sound.byteLength) });
  const { loudness, silent, margin, finishedAudioPath, progress, manifestEntry: loudnessEntry, finalSound } = normalizeFilmSound(unnormalizedPath, workDir);
  if (silent) opts.runRecord.log('警告', `整片几乎没声音（${loudness.lufs} LUFS），不拉响度`);
  timer('声音');

  // 画面：一截一个小片，缓存里有的直接链接过来，没有的重压（在渲染闸里排，4K 重压吃满 CPU），再拷流接上、和声音封进一个 mp4
  const size = videoInfo(outputs[0]!.画面);
  const piecePaths = pieces.map((_, k) => path.join(workDir, `截${String(k + 1).padStart(3, '0')}.mp4`));
  const pieceLabel = (p: CutPiece) => (p.kind === 'black' ? '黑场' : `${p.kind === 'freeze' ? '定格 ' : ''}${p.segment} ${p.from}-${p.to - 1}`);
  const sliceOf = (p: CutPiece) => (p.segment ? artifact.get(p.segment)!.画面 : null);
  const useCache = opts.pieceCache !== false;
  const cacheDir = cutPieceCacheDir();
  const stats: PieceCacheStats = { enabled: useCache, hits: 0, hitFrames: 0, savedSec: 0, misses: 0, missFrames: 0, encodeSec: 0 };
  // 源切片记相对数据根的路径（gc 看它还在不在）
  const sliceRef = (p: CutPiece) => {
    const slice = sliceOf(p);
    return slice === null ? null : path.relative(dataRoot(), slice).split(path.sep).join('/');
  };
  const keyed: ({ input: CutPieceKeyInput; key: string } | null)[] = pieces.map(() => null);
  const todo: number[] = [];
  if (useCache) {
    const encoder = encoderIdentity(ffmpeg);
    const sliceSha = new Map<string, string>();
    for (const r of outputs) sliceSha.set(r.画面, await fileSha(r.画面));
    for (const [k, p] of pieces.entries()) {
      const slice = sliceOf(p);
      const input = pieceKeyInput(p, slice === null ? null : sliceSha.get(slice)!, fps, size, opts.level, encoder);
      const key = cutPieceKey(input);
      keyed[k] = { input, key };
      const hit = takeCutPiece(cacheDir, key, piecePaths[k]!, sliceRef(p));
      // 存进去的都核过帧数；这里再核一遍（ffprobe 数包，很快），对不上当没命中
      if (hit && videoInfo(piecePaths[k]!).frameCount === p.frameCount) {
        stats.hits++;
        stats.hitFrames += p.frameCount;
        stats.savedSec += hit.encodeSec ?? 0;
        console.log(`== 第 ${k + 1}/${pieces.length} 截：${pieceLabel(p)}（${p.frameCount} 帧）命中截缓存${hit.encodeSec === null ? '' : `，当初压了 ${hit.encodeSec.toFixed(1)} 秒`}`);
        continue;
      }
      if (hit) {
        fs.rmSync(piecePaths[k]!, { force: true });
        opts.runRecord.log('警告', `截缓存 ${key} 帧数不对，当没命中、重压`);
      }
      todo.push(k);
    }
  } else todo.push(...pieces.keys());
  const backend = opts.backend ?? realBackend;
  const todoFrames = todo.reduce((n, k) => n + pieces[k]!.frameCount, 0);
  if (todo.length) {
    await backend.passRenderGate(async () => {
      // 帧进度报给闸（-progress 每半秒一行 frame=N），调度才看得到在出帧、不报「无帧」
      let done = 0;
      for (const k of todo) {
        const p = pieces[k]!;
        const label = pieceLabel(p);
        console.log(`== 重压 第 ${k + 1}/${pieces.length} 截：${label}（${p.frameCount} 帧）`);
        const progress = (line: string) => {
          const m = /^frame=(\d+)/.exec(line);
          if (m) backend.gateHeartbeat(done + Math.min(Number(m[1]), p.frameCount));
        };
        const t0 = Date.now();
        await runCmd(lowPriority([ffmpeg, '-v', 'error', '-nostats', '-progress', 'pipe:1', '-y', ...encodePieceArgs(p, sliceOf(p), piecePaths[k]!, fps, size, opts.level)]), { onStdoutLine: progress });
        const got = videoInfo(piecePaths[k]!).frameCount;
        if (got !== p.frameCount) throw new Error(`第 ${k + 1} 截（${label}）压出来 ${got} 帧，应该是 ${p.frameCount} 帧`);
        const sec = (Date.now() - t0) / 1000;
        stats.misses++;
        stats.missFrames += p.frameCount;
        stats.encodeSec += sec;
        // 压一截存一截：中途被杀，下次从没压完的那截接着压
        const c = keyed[k];
        if (c) {
          try {
            storeCutPiece(cacheDir, c.key, piecePaths[k]!, { format: cutPieceFormat, key: c.key, work: workName(), segment: p.segment, slice: sliceRef(p), input: c.input, encodeSec: Number(sec.toFixed(2)), createdAt: utcTime() });
          } catch (e) {
            opts.runRecord.log('警告', `第 ${k + 1} 截没存进截缓存（${(e as Error).message}），这次出片照常`);
          }
        }
        done += p.frameCount;
        backend.gateHeartbeat(done);
      }
    }, undefined, {}, { kind: '剪辑重压', work: workName(), frameCount: todoFrames, itemCount: todo.length, purpose: process.env.ANIM_PURPOSE ?? '产出' });
  }
  const cacheLine = pieceCacheLine(stats, pieces.length);
  console.log(`== ${cacheLine}`);
  opts.runRecord.log('信息', cacheLine);
  const concatListPath = path.join(workDir, '接.txt');
  fs.writeFileSync(concatListPath, pieces.map((p, k) => `file '${piecePaths[k]!.replace(/'/g, "'\\''")}'\nduration ${(p.frameCount / fps).toFixed(9)}\n`).join(''));
  const filmPath = path.join(dir, `${opts.name}.mp4`);
  const writingPath = path.join(workDir, '成片.写入中.mp4');
  await runCmd(lowPriority([ffmpeg, '-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', concatListPath, '-i', finishedAudioPath, '-map', '0:v', '-map', '1:a', '-c', 'copy', ...packetClockArgs(fps), '-movflags', '+faststart', writingPath]));
  const outputFrames = videoInfo(writingPath).frameCount;
  if (outputFrames !== totalFrames) throw new Error(`成片 ${outputFrames} 帧，剪辑表算的是 ${totalFrames} 帧`);
  checkFilmClock(writingPath, fps, totalFrames);
  fs.renameSync(writingPath, filmPath);
  timer('压成片');

  let shareInfo: { kbps: number; MB: number; truePeak: number; limitDbfs: number } | null = null;
  const shareFile = path.join(dir, `${opts.name}-分享版1080p60.mp4`);
  if (opts.shareVersion) {
    const shareAudio = compressShareAudio(progress, margin, workDir);
    shareInfo = { ...(await encodeShareVersion(filmPath, shareAudio.sound, shareFile)), truePeak: measureLoudness(shareFile).truePeak, limitDbfs: shareAudio.limitDbfs };
    if (shareInfo.truePeak > truePeakLimit) opts.runRecord.log('警告', `分享版真峰值 ${shareInfo.truePeak.toFixed(1)} dBTP，压低限幅 6 次还超过 ${truePeakLimit}`);
    opts.runRecord.artifacts.push(shareFile);
    timer('分享版');
  }

  // 表：逐截表、字幕表、SRT（成片帧，从 0 起）
  const fingerprints = new Map(outputs.map((r) => [r.segment.key, r.pictureFingerprint.fingerprint]));
  atomicWrite(path.join(dir, '逐截表.tsv'), cutTableTsv(pieces, fps, fingerprints));
  const files: Record<string, string> = { film: path.basename(filmPath), cutTable: '逐截表.tsv', unnormalizedAudio: unnormalizedFile };
  if (shareInfo) files.shareVersion = path.basename(shareFile);
  const screens = remapScreens(placeFilmSubtitles(allSegments, fps).屏们, pieces, segMap);
  if (screens.length) {
    atomicWrite(path.join(dir, '字幕表.tsv'), subtitleTableTsv(screens, fps));
    atomicWrite(path.join(dir, `${opts.name}.srt`), srt(screens, fps));
    Object.assign(files, { subtitleTable: '字幕表.tsv', SRT: `${opts.name}.srt` });
  }
  try {
    const doc = await buildFilmTimeline({ work: workName(), workRoot: workRoot(), film: opts.name, video: path.basename(filmPath), keys: mainCut.map((s) => s.key), fps, remap: (body) => remapTimeline(body, pieces, segMap, fps) });
    if (doc.frameCount !== totalFrames) throw new Error(`时间轴 ${doc.frameCount} 帧，成片 ${totalFrames} 帧`);
    atomicWrite(path.join(dir, timelineFileName(path.basename(filmPath))), JSON.stringify(doc, null, 2) + '\n');
    files.timeline = timelineFileName(path.basename(filmPath));
  } catch (e) {
    opts.runRecord.log('警告', `时间轴没写成：${(e as Error).message}（成片照常）`);
  }
  const manifest = {
    version: 4,
    work: workName(),
    name: opts.name,
    bounds: [relativeToCodeRoot(cutFile)],
    cut: { file: relativeToCodeRoot(cutFile), text: cutText, pieceCount: pieces.length },
    level: opts.level,
    startedAt: utcTime(startMs),
    completed: utcTime(),
    code: commitStatus(),
    host: config('主机'),
    filmProfile: filmProfile().name,
    fps,
    totalFrameCount: totalFrames,
    durationSec: probeDurationSec(filmPath),
    loudness: loudnessEntry,
    // 一截一项（黑场不列）：frameCount、filmStartFrame 是这一截在成片里的，inFrame 是段内起帧；定格每一帧都是 inFrame 那帧
    segment: pieces.filter((p) => p.kind !== 'black').map((p) => {
      const r = artifact.get(p.segment!)!;
      return { serial: r.segment.serial, key: p.segment!, segmentFile: relativeToCodeRoot(r.segment.segmentFile), pictureFingerprint: r.pictureFingerprint.fingerprint, soundFingerprint: r.soundFingerprint.fingerprint, frameCount: p.frameCount, filmStartFrame: p.filmStart, inFrame: p.from, ...(p.kind === 'freeze' ? { freeze: true } : {}) };
    }),
    subtitles: { screenCount: screens.length },
    shareVersion: shareInfo && { videoKbps: shareInfo.kbps, audioKbps: shareAudioKbps, MB: Number(shareInfo.MB.toFixed(2)), limitDbfs: Number(shareInfo.limitDbfs.toFixed(2)), truePeakDbtp: shareInfo.truePeak },
    file: files,
  };
  atomicWrite(path.join(dir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  fs.rmSync(workDir, { recursive: true, force: true });
  timer('写表');
  opts.runRecord.artifacts.push(filmPath);
  console.log(`成片 ${filmPath}：${manifest.durationSec.toFixed(3)} 秒，${totalFrames} 帧，${finalSound.lufs.toFixed(1)} LUFS，真峰值 ${finalSound.truePeak.toFixed(1)} dBTP`);
  if (outputTarget === 'draft') console.log(`成片已直出草稿（没进交付：草稿只给 Agent 自己看，5 小时没动就删；给人看的不加 --draft，出到交付）在 ${dir}`);
  return { dir, film: filmPath, manifest, pieces, pieceCache: stats };
};
