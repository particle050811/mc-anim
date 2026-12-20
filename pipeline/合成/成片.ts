// 出片共用的声音、分享版小工具（拼成片.ts 用）。旧的整片重压流程（合成成片）在 4K60「母版 = 成片切片」以后没人调了，
// 连同剪辑包一起删了（用户 11-06 定不要剪辑包，以后统一在 image-flow 插件里看），要看从 Git 历史找。
import fs from 'node:fs';
import path from 'node:path';
import { config } from '../环境/配置.ts';
import { lowPriority, runCmd, runCapture } from '../环境/子进程.ts';
import { measureEbur128 } from '../资产/音频量.ts';

const truePeakLimit = -1;
const targetLoudness = -16;
const sampleRate = 48000;
type EncodeAudio = (margin: number, kbps: number, outPath: string) => void;

/** 积分响度（LUFS）和真峰值（dBTP） */
export const measureLoudness = (file: string) => {
  const { lufs, peak, stderr } = measureEbur128(file, { peak: 'true' });
  if (lufs === undefined || peak === undefined) throw new Error(`量不出 ${file} 的响度：${stderr.slice(-300)}`);
  return { lufs, truePeak: peak };
};

/**
 * 整片声音拉响度（anim film 整段接、剪辑表出片共用）：整片一个固定增益拉到 −16 LUFS + 限幅，压 AAC 192k 量真峰值，超 −1 dBTP 就压低限幅重做（最多 4 次）。
 * 返回压好的 m4a、量的数；encodeAudio 给分享版按同样的增益、限幅另压声音（compressShareAudio）
 */
export const normalizeFilmSound = (unnormalizedPath: string, workDir: string) => {
  const ffmpeg = config('ffmpeg');
  const loudness = measureLoudness(unnormalizedPath);
  // ebur128 对静音、低于绝对门限或不足 400 毫秒的输入会报 −70。它不是实测响度，不能据此加 54 dB。
  const noLoudness = !Number.isFinite(loudness.lufs) || loudness.lufs <= -70;
  const gain = noLoudness ? 0 : targetLoudness - loudness.lufs;
  const finishedAudioPath = path.join(workDir, '全片声音.m4a');
  let margin = 0.5;
  let finalSound = loudness;
  const encodeAudio: EncodeAudio = (levelDb, kbps, outPath) => {
    const limit = 10 ** ((truePeakLimit - levelDb) / 20);
    // 直接把滤镜的浮点输出压 AAC 会改变采样。用 FFmpeg 的回环解码器保留原来的 24 位 PCM 量化，
    // 第一条输出送空封装，第二条取同一进程里解出的采样，不为正片和分享版各写一份全长 WAV。
    runCapture([ffmpeg, '-v', 'error', '-y', '-i', unnormalizedPath, '-map', '0:a:0',
      '-af', `volume=${gain.toFixed(2)}dB,alimiter=limit=${limit.toFixed(4)}:attack=1:release=50:level=disabled:asc=0`,
      '-ar', String(sampleRate), '-c:a', 'pcm_s24le', '-f', 'null', '-',
      '-dec', '0:0', '-filter_complex', '[dec:0]anull[aac]', '-map', '[aac]', '-c:a', 'aac', '-b:a', `${kbps}k`, outPath]);
  };
  for (let i = 0; i < 4; i++) {
    encodeAudio(margin, 192, finishedAudioPath);
    finalSound = measureLoudness(finishedAudioPath);
    console.log(`响度：原 ${loudness.lufs.toFixed(1)} LUFS → 加 ${gain.toFixed(1)} dB、限幅 ${(truePeakLimit - margin).toFixed(1)} dBFS → ${finalSound.lufs.toFixed(1)} LUFS、真峰值 ${finalSound.truePeak.toFixed(1)} dBTP`);
    // 最后一次仍超峰时，清单必须记实际用过的限幅值。
    if (finalSound.truePeak <= truePeakLimit || i === 3) break;
    margin += finalSound.truePeak - truePeakLimit + 0.2;
  }
  return { loudness, noLoudness, gain, margin, finalSound, finishedAudioPath, encodeAudio, manifestEntry: { sourceLufs: loudness.lufs, gainDb: Number(gain.toFixed(2)), limitDbfs: Number((truePeakLimit - margin).toFixed(2)), filmLufs: finalSound.lufs, truePeakDbtp: finalSound.truePeak } };
};

// 分享版从成片压：段已按 BT.709 压好（渲/设置.ts，用户 11-05 定「成品颜色标签改成规范的」），这里只补标签
const bt709Args = ['-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv'];

// 分享版：照 B 站给观众的 1080P60 AV1 档压（用户 11-05「和 B 站的 AV1 1080p 高码率 60fps 对齐」）。
// 2750 kbps 是 11-05 实测 B 站普通 1080P60 AV1 档的平均码率（任意 1 秒最高 4.5 Mbps，archive/预览/1105-1358-B站实际码率-把回忆）；
// 「1080P 高码率」那档（大会员）没量过，用户 11-05 定先用这个数、量到再换。不卡大小（用户同日定去掉 50 MB 上限）。
// SVT-AV1 单遍 VBR：第 2 章 56 秒实测平均 2.73 Mbps、19.1 MB，任意 1 秒最高 5.7 Mbps，不用两遍。
const shareVideoKbps = 2750;
// 用户 2026-12-20 定。60 帧分享片每两秒一个关键帧，局部直拷时减少切口之前必须携带的数据。
const shareGopFrames = 60 * 2;
// 96k 真峰超规矩，用户 10-31 定 128k
export const shareAudioKbps = 128;
// AAC 的过冲不随码率、限幅单调变，声音差几十个样本也会差 0.5 dB（第 6-7 章量过），只能压完量：超 −1 dBTP 就压低限幅重压。只动分享版的声音，成片不变
export const compressShareAudio = (encodeAudio: EncodeAudio, startMargin: number, workDir: string) => {
  const outPath = path.join(workDir, '分享声音.m4a');
  let margin = startMargin;
  let truePeak = Infinity;
  for (let i = 0; i < 6; i++) {
    encodeAudio(margin, shareAudioKbps, outPath);
    truePeak = measureLoudness(outPath).truePeak;
    console.log(`分享版声音：限幅 ${(truePeakLimit - margin).toFixed(1)} dBFS → 真峰值 ${truePeak.toFixed(1)} dBTP`);
    if (truePeak <= truePeakLimit || i === 5) break;
    margin += truePeak - truePeakLimit + 0.1;
  }
  return { sound: outPath, limitDbfs: truePeakLimit - margin };
};
export const encodeShareVersion = async (filmPath: string, soundFile: string, outPath: string) => {
  const ffmpeg = config('ffmpeg');
  await runCmd(
    lowPriority([
      ffmpeg, '-v', 'error', '-y', '-i', filmPath, '-i', soundFile, '-map', '0:v', '-map', '1:a',
      '-vf', 'scale=1920:1080:flags=lanczos,setsar=1', '-c:v', 'libsvtav1', '-preset', '6', '-g', String(shareGopFrames), '-b:v', `${shareVideoKbps}k`,
      '-pix_fmt', 'yuv420p', ...bt709Args, '-c:a', 'copy', '-movflags', '+faststart', outPath,
    ]),
  );
  const mb = fs.statSync(outPath).size / 1e6;
  console.log(`分享版 ${mb.toFixed(1)} MB（视频目标 ${shareVideoKbps} kbps）`);
  return { kbps: shareVideoKbps, MB: mb };
};
