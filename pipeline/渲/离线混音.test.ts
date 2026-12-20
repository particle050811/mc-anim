// 离线混音测试：纯声明资格识别、单声道 1.0× 升双声道、小数起秒按样本对齐、入点/变速/循环/包络/帧切片、去台词、私有配乐缺字节静音与解码缓存。
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { afterAll, describe, expect, it } from 'vitest';
import type { SoundItem } from '../../engine/段/放法.ts';
import type { SoundTable } from '../../engine/段/声音助手.ts';
import type { AssetLock } from '../资产/资产锁.ts';
import type { SegInfo } from '../清单/清单.ts';
import { AudioDecodeCache, decodeAudioToS16, mixSoundItemsToWav, offlineAudioSampleRate, prepareOfflineMix, readOfflineSoundTable } from './离线混音.ts';

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'anim-离线混音测试-'));
afterAll(() => fs.rmSync(tmpRoot, { recursive: true, force: true }));

const hasFfmpeg = spawnSync('ffmpeg', ['-version']).status === 0;

/** 造一个标准 PCM WAV（mono 或 stereo，值固定为 amp） */
const makeConstWav = (filePath: string, frames: number, channels: 1 | 2, amp: number): string => {
  const dataBytes = frames * channels * 2;
  const buf = Buffer.alloc(44 + dataBytes);
  buf.write('RIFF', 0, 'ascii');
  buf.writeUInt32LE(36 + dataBytes, 4);
  buf.write('WAVEfmt ', 8, 'ascii');
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(channels, 22);
  buf.writeUInt32LE(offlineAudioSampleRate, 24);
  buf.writeUInt32LE(offlineAudioSampleRate * channels * 2, 28);
  buf.writeUInt16LE(channels * 2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36, 'ascii');
  buf.writeUInt32LE(dataBytes, 40);
  for (let i = 0; i < frames * channels; i++) buf.writeInt16LE(amp, 44 + i * 2);
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, buf);
  return filePath;
};

const readWavSamples = (buf: Buffer): Int16Array => {
  expect(buf.toString('ascii', 0, 4)).toBe('RIFF');
  expect(buf.toString('ascii', 8, 12)).toBe('WAVE');
  expect(buf.readUInt16LE(22)).toBe(2);
  expect(buf.readUInt32LE(24)).toBe(offlineAudioSampleRate);
  const dataBytes = buf.readUInt32LE(40);
  const count = dataBytes >> 1;
  const out = new Int16Array(count);
  for (let i = 0; i < count; i++) out[i] = buf.readInt16LE(44 + i * 2);
  return out;
};

const makeSegDir = (name: string, files: Record<string, string>, overlay?: { name: string; entry: string }[]): SegInfo => {
  const dir = path.join(tmpRoot, 'seg', name);
  fs.mkdirSync(dir, { recursive: true });
  for (const [k, v] of Object.entries(files)) fs.writeFileSync(path.join(dir, k), v, 'utf8');
  return {
    key: name,
    章: 0,
    serial: null,
    segmentName: name,
    目录: dir,
    segmentFile: path.join(dir, '段.ts'),
    segment: { scene: '测', sec: 1, width: 64, height: 36, terrain: [], ...(overlay ? { overlay } : {}) },
  } as unknown as SegInfo;
};

const sampleTableText = (table: SoundTable) =>
  `// gen\nimport type { SoundTable } from '@engine/段/声音助手.ts';\n\nconst soundTable: SoundTable = ${JSON.stringify(table, null, 2)};\nexport default soundTable;\n`;

describe('离线混音', () => {
  it('资格识别：纯声明段框架放行，缺文件、手挂 Audio/LineTrack、sound: false、含音频叠层回退 null', () => {
    const table: SoundTable = { asset: {}, lines: {} };
    const baseFiles = {
      '声音表.生成.ts': sampleTableText(table),
      '声音地址.生成.ts': 'export default { urls: {}, 表: { asset: {}, lines: {} } };\n',
      '画面.tsx': "import soundUrl from './声音地址.生成.ts';\nexport default definePicture(seg, soundUrl, () => null);\n",
    };
    expect(readOfflineSoundTable(makeSegDir('合格', baseFiles))).toEqual(table);
    expect(readOfflineSoundTable(makeSegDir('间接工厂', { ...baseFiles, '画面.tsx': "import soundUrl from './声音地址.生成.ts';\nexport default storySegPicture('x', seg, soundUrl);\n" }))).toEqual(table);
    expect(readOfflineSoundTable(makeSegDir('缺声音表', { '声音地址.生成.ts': baseFiles['声音地址.生成.ts'], '画面.tsx': baseFiles['画面.tsx'] }))).toBeNull();
    expect(readOfflineSoundTable(makeSegDir('手挂Audio', { ...baseFiles, '画面.tsx': `${baseFiles['画面.tsx']}<Audio src="x" />` }))).toBeNull();
    expect(readOfflineSoundTable(makeSegDir('关自动声音', { ...baseFiles, '画面.tsx': `${baseFiles['画面.tsx']}definePicture(seg, soundUrl, () => null, { sound: false })` }))).toBeNull();
    expect(readOfflineSoundTable(makeSegDir('叠层带声', { ...baseFiles, '叠层.tsx': '<Audio src="a" />' }, [{ name: '层', entry: '叠层.tsx' }]))).toBeNull();
    expect(readOfflineSoundTable(makeSegDir('纯画叠层', { ...baseFiles, '叠层.tsx': 'export default () => <div />;' }, [{ name: '层', entry: '叠层.tsx' }]))).toEqual(table);
  });

  it('混音算法：小数起秒按样本精确补前导静音、变速/循环/逐帧增益/切片范围与削波都正确', () => {
    // 0.1 秒恒定 10000 的立体声源（4800 样本）
    const src = new Int16Array(4800 * 2);
    for (let i = 0; i < 4800; i++) {
      src[i * 2] = 10000;
      src[i * 2 + 1] = -10000;
    }
    // 起秒 0.025 秒 = 1.5 帧（60fps），精确落在第 1200 样本（第 1 帧中间）
    const item: SoundItem = {
      asset: 'a',
      name: '半帧起',
      startSec: 0.025,
      durSec: 0.05,
      入点秒: 0,
      速率: 1,
      循环: false,
      增益: () => 0.5,
    };
    const wav = mixSoundItemsToWav([item], () => src, 60, [0, 5]); // 6 帧 = 4800 样本
    const samples = readWavSamples(wav);
    expect(samples.length).toBe(4800 * 2);
    // 第 1199 样本之前全 0，第 1200 样本起立刻 5000 / -5000
    expect(samples[1199 * 2]).toBe(0);
    expect(samples[1200 * 2]).toBe(5000);
    expect(samples[1200 * 2 + 1]).toBe(-5000);

    // 帧切片 [2, 3]：对应第 1600..3200 样本，全程在声段内
    const sliced = readWavSamples(mixSoundItemsToWav([item], () => src, 60, [2, 3]));
    expect(sliced.length).toBe(1600 * 2);
    expect(sliced[0]).toBe(5000);
    expect(sliced[1]).toBe(-5000);

    // 循环 + 2× 变速 + 削波：循环源 400 样本交替 20000 / 20000，vol = 2 → 单轨夹到 32767
    const tiny = new Int16Array(400 * 2).fill(20000);
    const loopItem: SoundItem = {
      asset: 'loop',
      name: '循环变速',
      startSec: 0,
      durSec: 0.05,
      入点秒: 0,
      速率: 2,
      循环: true,
      增益: () => 2,
    };
    const looped = readWavSamples(mixSoundItemsToWav([loopItem], () => tiny, 60, [0, 2]));
    expect(looped.length).toBe(2400 * 2);
    expect(looped[0]).toBe(32767);
    expect(looped[2399 * 2]).toBe(32767);
  });

  it.skipIf(!hasFfmpeg)('单声道解码按 1.0× 升双声道（不 -3 dB），私有配乐缺字节出静音，去台词置 0，缓存复用', async () => {
    const monoFile = makeConstWav(path.join(tmpRoot, 'mono.wav'), 4800, 1, 12000);
    const pcm = await decodeAudioToS16(monoFile);
    expect(pcm.length).toBe(4800 * 2);
    // 单声道原样复制到左右声道，振幅仍为 12000（ffmpeg -ac 2 会掉到 ~8485）
    expect(pcm[100 * 2]).toBe(12000);
    expect(pcm[100 * 2 + 1]).toBe(12000);

    const storeRoot = path.join(tmpRoot, 'data');
    const bytes = fs.readFileSync(monoFile);
    const sha = crypto.createHash('sha256').update(bytes).digest('hex');
    const storeFile = path.join(storeRoot, 'store', sha.slice(0, 2), sha);
    fs.mkdirSync(path.dirname(storeFile), { recursive: true });
    fs.writeFileSync(storeFile, bytes);

    const lock: AssetLock = {
      '音效/测试': { sha256: sha, size: bytes.length, lib: 'store', suffix: '.wav' },
      '配音/测句': { sha256: sha, size: bytes.length, lib: 'store', suffix: '.wav' },
      '配乐/私有缺': { sha256: '0'.repeat(64), size: 100, lib: '私有', suffix: '.wav' },
    };
    const table: SoundTable = {
      asset: {
        '音效/测试': { duration: 0.1, sha: sha.slice(0, 12) },
        '配音/测句': { duration: 0.1, sha: sha.slice(0, 12) },
        '配乐/私有缺': { duration: 1, sha: '0'.repeat(12) },
      },
      lines: { '台词1': { voice: '配音/测句', mouthOpen: 0, duration: 0.1 } },
    };
    const seg = makeSegDir('端到端', {
      '声音表.生成.ts': sampleTableText(table),
      '声音地址.生成.ts': 'export default { urls: {}, 表: {} };\n',
      '画面.tsx': "import soundUrl from './声音地址.生成.ts';\nexport default definePicture(seg, soundUrl, () => null);\n",
    });
    seg.segment.sound = [
      { sec: 0, asset: '音效/测试', name: 'sfx', 长秒: 0.1, 增益: 0.5 },
      { sec: 0, lines: '台词1', 长秒: 0.1 },
      { sec: 0, asset: '配乐/私有缺', name: 'bgm', 长秒: 0.1 },
    ];
    const cache = new AudioDecodeCache();
    const outNormal = path.join(tmpRoot, 'out-normal.wav');
    const outNoLine = path.join(tmpRoot, 'out-noline.wav');
    await prepareOfflineMix(seg, { workDir: tmpRoot, fps: 60, frameRange: [0, 5], assetLock: lock, root: storeRoot, cache })!.renderTo(outNormal);
    await prepareOfflineMix(seg, { workDir: tmpRoot, fps: 60, frameRange: [0, 5], inputProps: { '去台词': true }, assetLock: lock, root: storeRoot, cache })!.renderTo(outNoLine);
    const sNormal = readWavSamples(fs.readFileSync(outNormal));
    const sNoLine = readWavSamples(fs.readFileSync(outNoLine));
    // 正常：sfx 6000 + 台词 12000 + 缺失私有配乐 0 = 18000；去台词：仅 sfx 6000
    expect(sNormal[100 * 2]).toBe(18000);
    expect(sNoLine[100 * 2]).toBe(6000);
  });
});
