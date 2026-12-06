import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { judgeDelivery, readDeliveryManifest, type DeliveryManifest } from './交付核对.ts';

const fp = (c: string) => c.repeat(64);
const manifest = (o: Partial<DeliveryManifest> = {}): DeliveryManifest => ({
  work: '应力转动',
  name: '古城发布版',
  level: '视频',
  filmProfile: '4k60',
  fps: 60,
  totalFrameCount: 100,
  durationSec: 1.67,
  code: null,
  segment: [
    { key: '6-拆恼鬼', pictureFingerprint: fp('a') },
    { key: '6-古城无声', pictureFingerprint: fp('b') },
    { key: '6-拆恼鬼', pictureFingerprint: fp('a') },
  ],
  file: { film: '古城发布版.mp4' },
  ...o,
});

describe('交付和当前代码对不对得上', () => {
  it('指纹一样就对得上，同一段截几截只判一次', () => {
    const r = judgeDelivery(manifest(), new Map([['6-拆恼鬼', fp('a')], ['6-古城无声', fp('b')]]), () => [], null);
    expect(r.verdicts.map((v) => v.state)).toEqual(['一致', '一致']);
    expect(r.problems).toEqual([]);
  });

  it('现在的指纹是 anim reuse 从交付那个认下来的也算对得上；别的不一样算过期，清单里没了也报', () => {
    const reuse = (key: string, now: string) => (key === '6-拆恼鬼' && now === fp('c') ? [fp('x'), fp('a')] : []);
    const r = judgeDelivery(manifest(), new Map([['6-拆恼鬼', fp('c')], ['6-古城无声', fp('d')]]), reuse, null);
    expect(r.verdicts.map((v) => v.state)).toEqual(['认指纹沿用', '过期']);
    expect(r.problems).toEqual([`6-古城无声：交付用的画面指纹 ${'b'.repeat(16)}，这份代码现算是 ${'d'.repeat(16)}（anim stale 6-古城无声 看是哪项变了）`]);
    const gone = judgeDelivery(manifest(), new Map([['6-拆恼鬼', fp('a')]]), () => [], null);
    expect(gone.problems).toEqual(['6-古城无声：这份代码的清单里没有这段了']);
    const unknown = judgeDelivery(manifest({ segment: [{ key: '6-拆恼鬼', pictureFingerprint: null }] }), new Map([['6-拆恼鬼', fp('a')]]), () => [], null);
    expect(unknown.problems[0]).toMatch(/没记画面指纹/);
  });

  it('剪辑表出的再比表的原文；成片档变了提一句', () => {
    const m = manifest({ cut: { file: '作品/应力转动/发布/古城发布版.toml', text: '"片段" = []\n' } });
    const now = new Map([['6-拆恼鬼', fp('a')], ['6-古城无声', fp('b')]]);
    expect(judgeDelivery(m, now, () => [], '"片段" = []\n').cut).toEqual({ file: '作品/应力转动/发布/古城发布版.toml', same: true });
    expect(judgeDelivery(m, now, () => [], '"片段" = [1]\n').problems).toEqual(['剪辑表 作品/应力转动/发布/古城发布版.toml 和出交付时的原文不一样（交付 manifest 的 cut.text）']);
    expect(judgeDelivery(m, now, () => [], null).problems[0]).toMatch(/这份代码里没有了/);
    expect(judgeDelivery(m, now, () => [], '"片段" = []\n', '1080p60').notes[0]).toMatch(/4k60.*1080p60/);
  });

  it('读交付 manifest：没有、试看片、缺字段都报', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), '交付核对-'));
    try {
      expect(() => readDeliveryManifest(dir)).toThrow(/没有 manifest\.json/);
      fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify({ ...manifest(), trial: {} }));
      expect(() => readDeliveryManifest(dir)).toThrow(/试看片/);
      fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify({ work: '应力转动' }));
      expect(() => readDeliveryManifest(dir)).toThrow(/认不出/);
      fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify(manifest()));
      expect(readDeliveryManifest(dir).name).toBe('古城发布版');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
