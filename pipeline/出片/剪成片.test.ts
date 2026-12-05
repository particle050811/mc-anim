// anim film --cut（剪成片.ts）：两段现造的切片（testsrc2 画面、两种频率的正弦声）照剪辑表截、插黑场、定格，查帧数、截点帧对不对、声音样本数、
// 逐截表、manifest、SRT；渲染那步（渲段.ts）、时间轴 mock 掉，重压用真 ffmpeg。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { SegInfo } from '../清单/清单.ts';
import type { RunRecord } from '../运行记录/记录.ts';
import type { RenderBackend } from '../渲/后端.ts';

const dataRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'anim-剪成片测试-'));
process.env.ANIM_DATA = dataRoot;

const fake = vi.hoisted(() => ({ segments: [] as unknown[], outputs: [] as unknown[] }));
vi.mock('./渲段.ts', () => ({ renderSegments: async () => fake.outputs }));
vi.mock('./时间轴文件.ts', () => ({ buildFilmTimeline: async () => { throw new Error('测试里不算时间轴'); } }));
vi.mock('../清单/清单.ts', async (actual) => ({ ...(await actual<object>()), loadAllSegments: async () => fake.segments }));
vi.mock('../环境/作品.ts', async (actual) => ({ ...(await actual<object>()), workName: () => '测试' }));
// 字幕：乙第 30–70 帧一屏（全片 150–190）
vi.mock('../合成/段字幕.ts', () => ({ placeFilmSubtitles: () => ({ 屏们: [{ char: '你好', 位置: '下', 起帧: 150, 止帧: 190, 句: '1-甲-你好', character: '甲', segment: '乙', basis: '开口' }], 起帧: new Map() }) }));

const { assembleCutFilm } = await import('./剪成片.ts');
const { videoInfo } = await import('../渲/探测.ts');
const { codeRoot } = await import('../环境/路径.ts');

const hasFfmpeg = spawnSync('ffmpeg', ['-version']).status === 0 && spawnSync('ffprobe', ['-version']).status === 0;

const makeSeg = (segKey: string, durSec: number): SegInfo =>
  ({ key: segKey, 章: 1, serial: `1-${segKey}`, segmentName: segKey, segmentFile: path.join(codeRoot(), '作品', '测试', '段', segKey, '段.ts'), segment: { scene: '测试', sec: durSec, width: 320, height: 180, terrain: [] } }) as unknown as SegInfo;

const runFfmpeg = (args: string[]) => {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-y', ...args]);
  if (r.status !== 0) throw new Error(String(r.stderr));
};

/** testsrc2 每帧不一样；声音正弦，比段长多 0.5 秒 */
const makeOutput = (segKey: string, outputFrames: number, outputStartFrame: number, frequency: number) => {
  const d = path.join(dataRoot, '切片', segKey);
  fs.mkdirSync(d, { recursive: true });
  const pictureMp4 = path.join(d, '画面.mp4');
  const soundFile = path.join(d, '声音.wav');
  runFfmpeg(['-f', 'lavfi', '-i', 'testsrc2=size=320x180:rate=60', '-frames:v', String(outputFrames), '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p', pictureMp4]);
  runFfmpeg(['-f', 'lavfi', '-t', String(outputFrames / 60 + 0.5), '-i', `sine=frequency=${frequency}:sample_rate=48000`, '-ac', '2', '-c:a', 'pcm_s16le', soundFile]);
  const fp = { segment: segKey, fingerprint: segKey === '甲' ? 'a'.repeat(64) : 'b'.repeat(64), items: {} };
  return { segment: makeSeg(segKey, outputFrames / 60), pictureFingerprint: fp, soundFingerprint: fp, 画面: pictureMp4, sound: soundFile, outputFrames, outputStartFrame, soundStartSec: outputStartFrame / 60, soundEndSec: (outputStartFrame + outputFrames) / 60 };
};

/** 一帧的灰度（160×90），比两帧像不像 */
const gray = (file: string, frame: number) => spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-vf', `select=eq(n\\,${frame}),scale=160:90,format=gray`, '-vframes', '1', '-f', 'rawvideo', '-'], { maxBuffer: 1 << 24 }).stdout as Buffer;
const meanDiff = (a: Buffer, b: Buffer) => a.reduce((s, v, i) => s + Math.abs(v - b[i]!), 0) / a.length;

const heartbeat = vi.fn();
const backend = { passRenderGate: async (fn: () => Promise<unknown>) => fn(), gateHeartbeat: heartbeat } as unknown as RenderBackend;
const makeRunRecord = () => ({ log: vi.fn(), artifacts: [] as string[], stage: [] }) as unknown as RunRecord;

describe.skipIf(!hasFfmpeg)('剪成片', () => {
  beforeAll(() => {
    // 甲 2 秒、乙 3 秒，全片的窗 [0, 120)、[120, 300)
    fake.outputs = [makeOutput('甲', 120, 0, 440), makeOutput('乙', 180, 120, 660)];
    fake.segments = (fake.outputs as { segment: SegInfo }[]).map((r) => r.segment);
  });
  afterAll(() => fs.rmSync(dataRoot, { recursive: true, force: true }));

  it('截一截、黑场、整段、定格：帧数照表，截点帧就是原段那一帧，声音按样本截接，逐截表、manifest、SRT 按新时间轴', async () => {
    const cutFile = path.join(dataRoot, '发布', '测试版.toml');
    fs.mkdirSync(path.dirname(cutFile), { recursive: true });
    fs.writeFileSync(cutFile, '"片段" = [\n  { "段" = "乙", "起" = 0.5, "止" = 1.0, "注" = "高光" },\n  { "黑场" = 0.05 },\n  { "段" = "甲", "到" = "乙", "止" = 0.75, "定格" = 0.2 },\n]\n');
    const { dir, film, manifest } = await assembleCutFilm(cutFile, { level: '预览', name: '工作-剪辑测试', target: 'draft', runRecord: makeRunRecord(), backend });
    // 30 + 3 + 120 + 45 + 12
    expect(videoInfo(film).frameCount).toBe(210);
    // 重压时帧进度报给闸：一路涨到总帧数
    const frames = heartbeat.mock.calls.map((c) => c[0] as number);
    expect(frames.at(-1)).toBe(210);
    expect(frames.every((f, i) => i === 0 || f >= frames[i - 1]!)).toBe(true);
    expect(manifest.totalFrameCount).toBe(210);
    // 截点：成片第 0 帧 = 乙第 30 帧、第 33 帧 = 甲第 0 帧、第 197 帧 = 乙第 44 帧、定格最后一帧 = 乙第 44 帧
    const [ja, yi] = [fake.outputs[0] as { 画面: string }, fake.outputs[1] as { 画面: string }];
    for (const [f, src, s] of [[0, yi, 30], [29, yi, 59], [33, ja, 0], [152, ja, 119], [153, yi, 0], [197, yi, 44], [209, yi, 44]] as const) {
      const out = gray(film, f);
      const same = meanDiff(out, gray(src.画面, s));
      expect(same, `成片第 ${f} 帧`).toBeLessThan(meanDiff(out, gray(src.画面, s === 0 ? 1 : s - 1)));
      expect(same).toBeLessThan(3);
    }
    // 黑场 Y=16
    expect(Math.max(...gray(film, 31))).toBeLessThanOrEqual(17);
    const audioSamples = Number(spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'a:0', '-count_packets', '-show_entries', 'stream=duration_ts', '-of', 'csv=p=0', path.join(dir, '全片-未拉响度.flac')], { encoding: 'utf8' }).stdout.trim());
    expect(audioSamples).toBe(210 * 800);
    expect(Math.abs(manifest.loudness.filmLufs - -16)).toBeLessThan(0.6);
    expect(manifest.loudness.truePeakDbtp).toBeLessThanOrEqual(-1);
    const rows = fs.readFileSync(path.join(dir, '逐截表.tsv'), 'utf8').trim().split('\n').slice(1).map((l) => l.split('\t'));
    expect(rows.map((r) => [r[2], r[4], r[6], r[7], r[10], r[14]])).toEqual([
      ['段', '乙', '30', '60', '0', '30'],
      ['黑场', '', '', '', '30', '3'],
      ['段', '甲', '0', '120', '33', '120'],
      ['段', '乙', '0', '45', '153', '45'],
      ['定格', '乙', '44', '45', '198', '12'],
    ]);
    expect(manifest.segment.map((s) => [s.key, s.filmStartFrame, s.frameCount, s.inFrame])).toEqual([['乙', 0, 30, 30], ['甲', 33, 120, 0], ['乙', 153, 45, 0], ['乙', 198, 12, 44]]);
    expect(manifest.cut.text).toContain('高光');
    // 字幕在乙 30–70 帧：头一截里是成片 [0, 30)，正片那截乙 0–45 帧里是成片 [183, 198)，定格停在乙 44 帧也在屏里，延续到 210
    expect(fs.readFileSync(path.join(dir, '工作-剪辑测试.srt'), 'utf8')).toBe('1\n00:00:00,000 --> 00:00:00,500\n你好\n\n2\n00:00:03,050 --> 00:00:03,500\n你好\n\n');
    expect(path.basename(dir)).toMatch(/^\d{4}-\d{4}-工作-剪辑测试$/);
    expect(fs.existsSync(path.join(dir, '_工作'))).toBe(false);
  }, 120_000);
});
