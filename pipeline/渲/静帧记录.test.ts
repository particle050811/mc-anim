// anim still 往运行记录写的 stills（渲.ts 的 renderStillFrames）：段指纹、帧、出帧方式、各变体的键；指纹算不成只记原因、照样出图。
// 渲染后端换假的（渲/假后端.ts），段指纹（段产物.ts 的 segmentProducts）换成假的。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import type { SegInfo } from '../清单/清单.ts';
import type { RunRecord } from '../运行记录/记录.ts';

const dataRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'anim-静帧记录测试-'));
process.env.ANIM_DATA = dataRoot;

const fake = vi.hoisted(() => ({ segments: [] as unknown[], fingerprint: 'f'.repeat(64) as string | Error }));
vi.mock('./段产物.ts', async (actual) => ({
  ...(await actual<object>()),
  segPictureParams: (_all: unknown, segs: unknown[]) => segs.map(() => ({ inputProps: {}, scale: 1 })),
  segmentProducts: async (_all: unknown, segs: unknown[]) => {
    if (fake.fingerprint instanceof Error) throw fake.fingerprint;
    return segs.map(() => ({ pictureFingerprint: { fingerprint: fake.fingerprint } }));
  },
}));
vi.mock('../清单/清单.ts', async (actual) => ({ ...(await actual<object>()), loadAllSegments: async () => fake.segments }));
vi.mock('../环境/温度.ts', () => {
  const noTempReading = () => ({ chipMaxTemp: null, thermalLevel: null });
  return { readTemperature: noTempReading, readTempParallel: async () => noTempReading(), noTempReading };
});
vi.mock('../环境/作品.ts', async (actual) => ({ ...(await actual<object>()), workName: () => '测试' }));

const { renderStillFrames } = await import('./渲.ts');
const { fakeBackend } = await import('./假后端.ts');
const { codeRoot } = await import('../环境/路径.ts');

const seg = {
  key: '核对-记录',
  章: '核对',
  serial: null,
  segmentName: '核对-记录',
  目录: path.join(codeRoot(), '作品', '测试', '段', '核对-记录'),
  segmentFile: path.join(codeRoot(), '作品', '测试', '段', '核对-记录', '段.ts'),
  segment: { scene: '测试', sec: 1, width: 320, height: 180, terrain: [] },
} as unknown as SegInfo;
fake.segments = [seg];

const runRecord = () => ({ log: vi.fn(), artifacts: [] as string[], stage: [], stills: [] }) as unknown as RunRecord;
const backend = () =>
  fakeBackend({
    renderStill: (async (o: { output: string }) => fs.writeFileSync(o.output, 'png')) as never,
    renderFrames: (async (o: { frames: number[]; onFrameBuffer: (png: Buffer, f: number) => void }) => {
      for (const f of o.frames) o.onFrameBuffer(Buffer.from('png'), f);
    }) as never,
  }).backend;

describe('still 的运行记录', () => {
  it('记段指纹、帧（去重）、连出还是逐帧、各变体的键', async () => {
    const r = runRecord();
    const out = fs.mkdtempSync(path.join(dataRoot, '出-'));
    await renderStillFrames(seg, [3, 1, 3], '视频', out, r, { backend: backend() });
    expect(r.stills).toEqual([{ segment: '核对-记录', level: '视频', fingerprint: 'f'.repeat(64), frames: [3, 1], perFrame: false, variants: [{ suffix: '', key: expect.stringMatching(/^[0-9a-f]{12}$/) }] }]);
    const r2 = runRecord();
    await renderStillFrames(seg, [5], '视频', fs.mkdtempSync(path.join(dataRoot, '出-')), r2, { backend: backend(), frameByFrame: true });
    expect(r2.stills[0]!.perFrame).toBe(true);
    // 同样的试看（这里都没有）键一样
    expect(r2.stills[0]!.variants[0]!.key).toBe(r.stills[0]!.variants[0]!.key);
  });

  it('段指纹算不成：记 null 和原因，图照出', async () => {
    fake.fingerprint = new Error('打包失败');
    const r = runRecord();
    const files = await renderStillFrames(seg, [0], '视频', fs.mkdtempSync(path.join(dataRoot, '出-')), r, { backend: backend() });
    expect(fs.existsSync(files[0]!)).toBe(true);
    expect(r.stills[0]).toMatchObject({ fingerprint: null, note: expect.stringContaining('打包失败') });
  });
});
