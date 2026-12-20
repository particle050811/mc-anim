// 离线混音：给段框架的段（声音表.生成.ts + 声音地址.生成.ts，画面不手挂 <Audio> / LineTrack）在 Node 里直接按 segPlayPlan 混出 48 kHz 双声道 pcm_s16le WAV。
// 这样 anim film 渲画面时可对 Remotion 传 muted: true，彻底省去 Chrome 里逐帧 WebCodecs 解码和跨 CDP 搬运音频样本（原 6-迫击炮 单段等 Extracting audio 达 542 秒）。
// 指纹里 renderSettings.muted 保持 false（段产物.ts 不动），不让已有切片过期；不走段框架的段（如 核对-冒烟、核对-台词句轨）自动回退 Remotion separateAudioTo。
import fs from 'node:fs';
import path from 'node:path';
import spawn from 'cross-spawn';
import { segPlayPlan, type SoundItem } from '../../engine/段/放法.ts';
import type { SoundTable } from '../../engine/段/声音助手.ts';
import { config, dataRoot } from '../环境/配置.ts';
import { lowPriority, SubprocessError } from '../环境/子进程.ts';
import { registerCleanup } from '../环境/收尾.ts';
import { bytesPath, readWorkAssetLock, type AssetLock } from '../资产/资产锁.ts';
import { isPrivateMusic } from '../资产/私有配乐.ts';
import { soundTableFile, soundUrlFile } from '../段框架/生成.ts';
import type { SegInfo } from '../清单/清单.ts';

export const offlineAudioSampleRate = 48000;
const audioChannels = 2;
const wavHeaderBytes = 44;
const maxDecodeCacheBytes = 256 * 1024 * 1024;
const maxDecodeConcurrency = 6;

const customAudioPattern = /<Audio\b|<Html5Audio\b|<LineTrack\b|<LineSentenceTrack\b|sound\s*:\s*false/;
const overlayAudioPattern = /<Audio\b|<Html5Audio\b|<LineTrack\b|<LineSentenceTrack\b|<SegSound\b/;
const soundTableJsonPattern = /const soundTable:\s*SoundTable\s*=\s*(\{[\s\S]*\});\s*export default soundTable;/;

/** 同一批渲染会话内按资产 sha256 复用的 48 kHz 双声道 s16le PCM 解码缓存（LRU） */
export class AudioDecodeCache {
  private readonly entries = new Map<string, { pcm: Int16Array; bytes: number }>();
  private readonly inflight = new Map<string, Promise<Int16Array>>();
  private totalBytes = 0;

  async get(sha256: string, filePath: string): Promise<Int16Array> {
    const hit = this.entries.get(sha256);
    if (hit) {
      this.entries.delete(sha256);
      this.entries.set(sha256, hit);
      return hit.pcm;
    }
    let pending = this.inflight.get(sha256);
    if (!pending) {
      pending = decodeAudioToS16(filePath)
        .then((pcm) => {
          this.inflight.delete(sha256);
          const bytes = pcm.byteLength;
          if (bytes <= maxDecodeCacheBytes) {
            this.entries.set(sha256, { pcm, bytes });
            this.totalBytes += bytes;
            for (const [k, v] of this.entries) {
              if (this.totalBytes <= maxDecodeCacheBytes || k === sha256) break;
              this.entries.delete(k);
              this.totalBytes -= v.bytes;
            }
          }
          return pcm;
        })
        .catch((err) => {
          this.inflight.delete(sha256);
          throw err;
        });
      this.inflight.set(sha256, pending);
    }
    return pending;
  }

  clear() {
    this.entries.clear();
    this.inflight.clear();
    this.totalBytes = 0;
  }
}

/** 从 ffmpeg 流式输出的 RIFF WAV 缓冲里解出声道数与 pcm_s16le 样本，并按 @remotion/media 规则转为双声道（单声道按 1.0× 复制到左右声道，避免 ffmpeg -ac 2 的 -3 dB 衰减） */
const parseWavToStereoS16 = (raw: Buffer): Int16Array => {
  if (raw.byteLength < 12 || raw.toString('ascii', 0, 4) !== 'RIFF' || raw.toString('ascii', 8, 12) !== 'WAVE') {
    throw new Error('离线混音：ffmpeg 输出的 WAV 头格式异常');
  }
  let channels = 0;
  let dataStart = -1;
  let dataEnd = raw.byteLength;
  let off = 12;
  while (off + 8 <= raw.byteLength) {
    const id = raw.toString('ascii', off, off + 4);
    const size = raw.readUInt32LE(off + 4);
    off += 8;
    if (id === 'fmt ') {
      if (off + 4 > raw.byteLength) throw new Error('离线混音：WAV fmt 块不完整');
      channels = raw.readUInt16LE(off + 2);
    } else if (id === 'data') {
      dataStart = off;
      // 管道输出 WAV 时 ffmpeg 常把 data 块大小写成 0xFFFFFFFF，此时取到缓冲末尾
      if (size !== 0xffffffff && off + size <= raw.byteLength) dataEnd = off + size;
      break;
    }
    off += size + (size & 1);
  }
  if (channels <= 0 || dataStart < 0) throw new Error('离线混音：WAV 缺少 fmt 或 data 块');
  const frameBytes = channels * 2;
  const frameCount = Math.floor((dataEnd - dataStart) / frameBytes);
  if (frameCount <= 0) return new Int16Array(0);
  const srcBytes = frameCount * frameBytes;
  let src: Int16Array;
  if ((raw.byteOffset + dataStart) % 2 === 0) {
    src = new Int16Array(raw.buffer, raw.byteOffset + dataStart, srcBytes >> 1);
  } else {
    const copy = Buffer.allocUnsafe(srcBytes);
    raw.copy(copy, 0, dataStart, dataStart + srcBytes);
    src = new Int16Array(copy.buffer, copy.byteOffset, srcBytes >> 1);
  }
  if (channels === 2) return src;
  const stereo = new Int16Array(frameCount * 2);
  if (channels === 1) {
    for (let i = 0; i < frameCount; i++) {
      const m = src[i]!;
      stereo[i << 1] = m;
      stereo[(i << 1) + 1] = m;
    }
  } else if (channels === 4) {
    for (let i = 0; i < frameCount; i++) {
      const b = i * 4;
      stereo[i << 1] = Math.trunc(0.5 * (src[b]! + src[b + 2]!));
      stereo[(i << 1) + 1] = Math.trunc(0.5 * (src[b + 1]! + src[b + 3]!));
    }
  } else if (channels === 6) {
    const sq = Math.SQRT1_2;
    const norm = 1 / (1 + sq + sq);
    for (let i = 0; i < frameCount; i++) {
      const b = i * 6;
      const l = (src[b]! + sq * (src[b + 2]! + src[b + 4]!)) * norm;
      const r = (src[b + 1]! + sq * (src[b + 2]! + src[b + 5]!)) * norm;
      stereo[i << 1] = l < -32768 ? -32768 : l > 32767 ? 32767 : Math.trunc(l);
      stereo[(i << 1) + 1] = r < -32768 ? -32768 : r > 32767 ? 32767 : Math.trunc(r);
    }
  } else {
    for (let i = 0; i < frameCount; i++) {
      const b = i * channels;
      stereo[i << 1] = src[b]!;
      stereo[(i << 1) + 1] = src[b + 1]!;
    }
  }
  return stereo;
};

/** 异步调用 ffmpeg 把单个音频文件按原声道解成 48 kHz s16le WAV，再按 @remotion/media 规则转为双声道 PCM */
export const decodeAudioToS16 = (filePath: string): Promise<Int16Array> =>
  new Promise((resolve, reject) => {
    const cmd = lowPriority([
      config('ffmpeg'),
      '-v', 'error',
      '-nostdin',
      '-i', filePath,
      '-map', '0:a:0',
      '-ar', String(offlineAudioSampleRate),
      '-c:a', 'pcm_s16le',
      '-f', 'wav',
      'pipe:1',
    ]);
    const child = spawn(cmd[0]!, cmd.slice(1), { stdio: ['ignore', 'pipe', 'pipe'] });
    const undo = registerCleanup(() => {
      child.kill('SIGTERM');
    });
    const chunks: Buffer[] = [];
    let stderr = '';
    child.stdout?.on('data', (chunk: Buffer) => chunks.push(chunk));
    child.stderr?.setEncoding('utf8');
    child.stderr?.on('data', (d: string) => {
      stderr = (stderr + d).slice(-8192);
    });
    child.on('error', (err) => {
      undo();
      reject(err);
    });
    child.on('close', (code) => {
      undo();
      if (code !== 0) {
        reject(new SubprocessError(cmd, code, stderr));
        return;
      }
      try {
        resolve(parseWavToStereoS16(Buffer.concat(chunks)));
      } catch (err) {
        reject(err);
      }
    });
  });

/** 这段是否能走纯声明离线混音：有生成的声音表和声音地址、画面通过声音地址放声且未手挂音频组件、叠层不含音频组件。能则返回解析后的 SoundTable，否则返回 null 回退 Remotion */
export const readOfflineSoundTable = (seg: SegInfo): SoundTable | null => {
  if (!seg.目录) return null;
  const tablePath = path.join(seg.目录, soundTableFile);
  const urlPath = path.join(seg.目录, soundUrlFile);
  const picPath = path.join(seg.目录, '画面.tsx');
  if (!fs.existsSync(tablePath) || !fs.existsSync(urlPath) || !fs.existsSync(picPath)) return null;
  const picSrc = fs.readFileSync(picPath, 'utf8');
  if (!picSrc.includes('声音地址.生成') || customAudioPattern.test(picSrc)) return null;
  for (const ov of seg.segment.overlay ?? []) {
    const ovPath = path.join(seg.目录, ov.entry);
    if (!fs.existsSync(ovPath)) return null;
    if (overlayAudioPattern.test(fs.readFileSync(ovPath, 'utf8'))) return null;
  }
  const tableSrc = fs.readFileSync(tablePath, 'utf8');
  const m = soundTableJsonPattern.exec(tableSrc);
  if (!m) return null;
  try {
    return JSON.parse(m[1]!) as SoundTable;
  } catch {
    return null;
  }
};

const fixFloat = (v: number): number => {
  const dec = ((v % 1) + 1) % 1;
  if (dec < 1e-7) return Math.round(v);
  if (dec > 1 - 1e-7) return Math.round(v);
  return v;
};

/** 按 @remotion/media 的区间加权平均重采样一帧的单个通道（避免变速加速时混叠，且与 Remotion resampleAudioData 同算法） */
const sampleBoxChannel = (
  src: Int16Array,
  srcFrames: number,
  startUnfixed: number,
  endUnfixed: number,
  channel: number,
  loop: boolean,
): number => {
  const start = fixFloat(startUnfixed);
  const end = fixFloat(endUnfixed);
  const startFloor = Math.floor(start);
  const startCeil = Math.ceil(start);
  const endFloor = Math.floor(end);
  const startFrac = start - startFloor;
  const endFrac = end - endFloor;
  let weightedSum = 0;
  let totalWeight = 0;
  const sampleAt = (k: number): number => {
    if (loop) {
      const idx = ((k % srcFrames) + srcFrames) % srcFrames;
      return src[(idx << 1) + channel]!;
    }
    return k >= 0 && k < srcFrames ? src[(k << 1) + channel]! : 0;
  };
  if (startFrac > 0) {
    const w = 1 - startFrac;
    weightedSum += sampleAt(startFloor) * w;
    totalWeight += w;
  }
  for (let k = startCeil; k < endFloor; k++) {
    weightedSum += sampleAt(k);
    totalWeight += 1;
  }
  if (endFrac > 0) {
    weightedSum += sampleAt(endFloor) * endFrac;
    totalWeight += endFrac;
  }
  return totalWeight > 0 ? weightedSum / totalWeight : sampleAt(startFloor);
};

/**
 * 按 engine/段/段画面.tsx（PlaySound）与 @remotion/media 的精确时间/音量规则，把 SoundItem 列表混成 48 kHz 双声道 WAV 字节。
 * frameRange 为段内输出帧号闭区间 [firstFrame, lastFrame]（0 起）。
 */
export const mixSoundItemsToWav = (
  items: readonly SoundItem[],
  pcmOf: (assetId: string) => Int16Array,
  fps: number,
  frameRange: readonly [number, number],
): Buffer => {
  const [firstFrame, lastFrame] = frameRange;
  const frameCount = lastFrame - firstFrame + 1;
  if (frameCount <= 0) throw new Error(`离线混音帧范围无效：[${firstFrame}, ${lastFrame}]`);
  const totalSamples = Math.round((frameCount * offlineAudioSampleRate) / fps);
  const mix = new Float32Array(totalSamples * audioChannels);

  for (const sound of items) {
    const src = pcmOf(sound.asset);
    const srcFrames = src.length >> 1;
    if (srcFrames === 0) continue;
    const rate = sound.速率;
    if (!(rate > 0)) continue;
    // 与 段画面.tsx PlaySound 对齐：无入点且不循环时前移到前一输出帧并用负起偏移补静音，起点按样本精确
    const start = sound.startSec * fps;
    const fraction = ((start % 1) + 1) % 1;
    const d = sound.入点秒 === 0 && !sound.循环 && fraction > 1e-6 && fraction < 1 - 1e-6 ? fraction : 0;
    const from = start - d;
    const durFrames = sound.durSec * fps + d;
    const fStart = Math.max(firstFrame, Math.ceil(from - 1e-9));
    const fEnd = Math.min(lastFrame, Math.ceil(from + durFrames - 1e-9) - 1);
    if (fStart > fEnd) continue;

    const fastCopy = rate === 1 && !sound.循环;
    for (let f = fStart; f <= fEnd; f++) {
      // 与 PlaySound volume={(f) => sound.增益((f + shiftFrames - d) / r)} 一致，一帧取一次音量
      const vol = sound.增益((f - from - d) / fps);
      if (!(vol > 0) || !Number.isFinite(vol)) continue;
      const outS0 = Math.round(((f - firstFrame) * offlineAudioSampleRate) / fps);
      const outS1 = Math.round(((f - firstFrame + 1) * offlineAudioSampleRate) / fps);
      const nOut = outS1 - outS0;
      if (nOut <= 0) continue;
      const tRel = f / fps - sound.startSec;
      const srcStart = (sound.入点秒 + tRel * rate) * offlineAudioSampleRate;
      const clampS16 = (v: number) => (v < -32768 ? -32768 : v > 32767 ? 32767 : Math.trunc(v));
      if (fastCopy) {
        const baseSrc = Math.round(srcStart);
        const sLo = baseSrc < 0 ? -baseSrc : 0;
        const sHi = baseSrc + nOut > srcFrames ? srcFrames - baseSrc : nOut;
        if (vol === 1) {
          for (let s = sLo; s < sHi; s++) {
            const si = (baseSrc + s) << 1;
            const di = (outS0 + s) << 1;
            mix[di] += src[si]!;
            mix[di + 1] += src[si + 1]!;
          }
        } else {
          for (let s = sLo; s < sHi; s++) {
            const si = (baseSrc + s) << 1;
            const di = (outS0 + s) << 1;
            mix[di] += clampS16(src[si]! * vol);
            mix[di + 1] += clampS16(src[si + 1]! * vol);
          }
        }
      } else {
        for (let s = 0; s < nOut; s++) {
          const p0 = srcStart + s * rate;
          const p1 = p0 + rate;
          if (!sound.循环 && (p1 <= 0 || p0 >= srcFrames)) continue;
          const di = (outS0 + s) << 1;
          const l = Math.trunc(sampleBoxChannel(src, srcFrames, p0, p1, 0, sound.循环));
          const r = Math.trunc(sampleBoxChannel(src, srcFrames, p0, p1, 1, sound.循环));
          mix[di] += vol === 1 ? l : clampS16(l * vol);
          mix[di + 1] += vol === 1 ? r : clampS16(r * vol);
        }
      }
    }
  }

  return encodeStereoWav(mix, totalSamples);
};

/** Float32（S16 量纲）双声道样本夹限并封成标准 44 字节头 pcm_s16le WAV */
export const encodeStereoWav = (samples: Float32Array, frameCount: number): Buffer => {
  const dataBytes = frameCount * audioChannels * 2;
  const buf = Buffer.allocUnsafe(wavHeaderBytes + dataBytes);
  buf.write('RIFF', 0, 'ascii');
  buf.writeUInt32LE(36 + dataBytes, 4);
  buf.write('WAVEfmt ', 8, 'ascii');
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20); // PCM
  buf.writeUInt16LE(audioChannels, 22);
  buf.writeUInt32LE(offlineAudioSampleRate, 24);
  buf.writeUInt32LE(offlineAudioSampleRate * audioChannels * 2, 28);
  buf.writeUInt16LE(audioChannels * 2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36, 'ascii');
  buf.writeUInt32LE(dataBytes, 40);
  const totalValues = frameCount * audioChannels;
  for (let i = 0; i < totalValues; i++) {
    const v = Math.round(samples[i]!);
    const clamped = v < -32768 ? -32768 : v > 32767 ? 32767 : v;
    buf.writeInt16LE(clamped, wavHeaderBytes + (i << 1));
  }
  return buf;
};

const mapWithConcurrency = async <T, R>(items: readonly T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> => {
  const results = new Array<R>(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i]!);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
};

export type OfflineMixPlan = {
  /** 把混好的 WAV 写到目标路径 */
  renderTo: (outPath: string) => Promise<void>;
};

/**
 * 为一段准备离线混音计划；不符合纯声明条件时返回 null（调用方回退 Remotion separateAudioTo）。
 * 资产锁按当前材质包选用与作品换用读取，私有配乐缺字节时与 preparePrivateMusic 一致输出静音。
 */
export const prepareOfflineMix = (
  seg: SegInfo,
  opts: {
    workDir: string;
    fps: number;
    frameRange: readonly [number, number];
    inputProps?: Record<string, unknown>;
    assetLock?: AssetLock;
    root?: string;
    cache?: AudioDecodeCache;
  },
): OfflineMixPlan | null => {
  const soundTable = readOfflineSoundTable(seg);
  if (!soundTable) return null;
  const lineGain = opts.inputProps?.['去台词'] ? 0 : 1;
  const items = segPlayPlan(seg.segment, soundTable, { lineGain });
  const assetLock = opts.assetLock ?? readWorkAssetLock(opts.workDir);
  const root = opts.root ?? dataRoot();
  const cache = opts.cache ?? new AudioDecodeCache();
  const uniqueIds = [...new Set(items.map((x) => x.asset))];
  const resolved = uniqueIds.map((id) => {
    const entry = assetLock[id];
    if (!entry) throw new Error(`离线混音：资产锁里没有「${id}」`);
    const filePath = bytesPath(entry, root);
    if (!fs.existsSync(filePath)) {
      if (isPrivateMusic(id, assetLock)) return { id, entry, filePath: null };
      throw new Error(`离线混音：资产「${id}」的字节不在 ${filePath}`);
    }
    return { id, entry, filePath };
  });

  return {
    renderTo: async (outPath: string) => {
      const decoded = await mapWithConcurrency(resolved, maxDecodeConcurrency, async (r) => {
        const pcm = r.filePath ? await cache.get(r.entry.sha256, r.filePath) : new Int16Array(0);
        return [r.id, pcm] as const;
      });
      const pcmMap = new Map<string, Int16Array>(decoded);
      const wav = mixSoundItemsToWav(items, (id) => pcmMap.get(id) ?? new Int16Array(0), opts.fps, opts.frameRange);
      fs.mkdirSync(path.dirname(outPath), { recursive: true });
      fs.writeFileSync(outPath, wav);
    },
  };
};
