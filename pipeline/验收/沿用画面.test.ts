// 只改了声音的段：画面钥匙一样的旧切片拿来用（逐字节一样），声音照现在的代码重混，段签的画面、声音两边都对得上新落盘的文件；
// 钥匙不同、没钥匙、档位不同、切片不在、画面自己挂音轨、帧数对不上的都不沿用。切片用 ffmpeg 现造，声音走真的离线混音（空声音表，混出来是静音）。
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SegInfo } from '../清单/清单.ts';
import type { SegArtifact } from '../渲/段产物.ts';
import type { SegFingerprint } from '../指纹/指纹.ts';

const dataRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'anim-沿用画面测试-'));
process.env.ANIM_DATA = dataRoot;
vi.mock('../环境/作品.ts', async (actual) => ({ ...(await actual<object>()), workName: () => '测试作品', workRoot: () => path.join(process.env.ANIM_DATA!, '作品') }));

const { adoptMethod, adoptSamePicture, samePictureRecords, soundOnlyChange } = await import('./沿用画面.ts');
const { fileSha, matchesSlice, readSegStamp, segStampComplete, segStampFile } = await import('./段签.ts');
const { fingerprintHistory, rememberPictureKey, writeFingerprint } = await import('../渲/母版.ts');
const { segPicturePath, segSoundPath } = await import('../渲/段产物.ts');
const { masterDir } = await import('../环境/作品数据.ts');

const segKey = '甲';
const segDir = path.join(dataRoot, '作品', '段', segKey);
const hasFfmpeg = spawnSync('ffmpeg', ['-version']).status === 0 && spawnSync('ffprobe', ['-version']).status === 0;
const runFfmpeg = (args: string[]) => {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-y', ...args]);
  if (r.status !== 0) throw new Error(String(r.stderr));
};
const pcmSha = (file: string) => crypto.createHash('sha256').update(spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-f', 's16le', '-ac', '2', '-ar', '48000', '-'], { maxBuffer: 1 << 26 }).stdout).digest('hex');

const segment = { key: segKey, 章: 0, serial: null, segmentName: segKey, 目录: segDir, segmentFile: path.join(segDir, '段.ts'), 画面: path.join(segDir, '画面.tsx'), segment: { scene: '测试', sec: 0.5, width: 64, height: 36, terrain: [] } } as unknown as SegInfo;
const artifact = (name: string, pictureKey: string | undefined, level = '视频'): SegArtifact => {
  const fingerprint = crypto.createHash('sha256').update(name).digest('hex');
  const fp = { segment: segKey, fingerprint, algorithm: 'merkle-v1', items: { renderSettings: { inputProps: { level, outputFps: 60 }, codec: 'h264', muted: false } }, detail: { modules: {}, asset: {} }, ...(pictureKey ? { pictureKey } : {}) } as unknown as SegFingerprint;
  return { segment, pictureFingerprint: fp, soundFingerprint: fp, 画面: segPicturePath(segKey, fingerprint), sound: segSoundPath(segKey, fingerprint), outputFrames: 30, outputStartFrame: 0, soundStartSec: 0, soundEndSec: 0.5, params: { inputProps: { level }, audioCodec: 'pcm-16' } } as unknown as SegArtifact;
};
/** 渲过的一版：30 帧画面、一声 440 Hz、指纹记录 */
const renderedBefore = (name: string, pictureKey: string | undefined) => {
  const r = artifact(name, pictureKey);
  fs.mkdirSync(path.dirname(r.画面), { recursive: true });
  runFfmpeg(['-f', 'lavfi', '-i', 'testsrc2=size=64x36:rate=60', '-frames:v', '30', '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', r.画面]);
  runFfmpeg(['-f', 'lavfi', '-t', '0.5', '-i', 'sine=frequency=440:sample_rate=48000', '-ac', '2', '-c:a', 'pcm_s16le', r.sound]);
  writeFingerprint(r.pictureFingerprint, undefined, { commit: '源头提交', dirty: false });
  return r;
};
const letThrough = { waitGate: async () => {} };

beforeEach(() => {
  for (const x of ['cache', '段签']) fs.rmSync(path.join(dataRoot, x), { recursive: true, force: true });
  fs.mkdirSync(segDir, { recursive: true });
  fs.writeFileSync(path.join(segDir, '声音表.生成.ts'), "import type { SoundTable } from '@engine/段/声音助手.ts';\nconst soundTable: SoundTable = { \"asset\": {}, \"lines\": {} };\nexport default soundTable;\n");
  fs.writeFileSync(path.join(segDir, '声音地址.生成.ts'), 'export default { urls: {}, 表: { asset: {}, lines: {} } };\n');
  fs.writeFileSync(path.join(segDir, '画面.tsx'), "import soundUrl from './声音地址.生成.ts';\nexport default definePicture(seg, soundUrl, () => null);\n");
});
afterAll(() => fs.rmSync(dataRoot, { recursive: true, force: true }));

describe.skipIf(!hasFfmpeg)('沿用画面', () => {
  it('画面切片逐字节沿用，声音换成重混的；段签两边都对得上，记明没出帧比；半截留下的旧 wav 也换掉', async () => {
    const old = renderedBefore('旧', 'k');
    const now = artifact('新', 'k');
    fs.copyFileSync(old.sound, now.sound);
    expect(soundOnlyChange(now)).toBe(true);
    const adopted = await adoptSamePicture(now, letThrough);
    expect(adopted).toMatchObject({ from: old.pictureFingerprint.fingerprint, soundChanged: true });
    expect(await fileSha(now.画面)).toBe(await fileSha(old.画面));
    expect(fs.statSync(now.sound).size).toBe(44 + 0.5 * 48000 * 4);
    expect(pcmSha(now.sound)).not.toBe(pcmSha(old.sound));

    const stamp = readSegStamp(segKey, now.pictureFingerprint.fingerprint)!;
    expect(segStampComplete(stamp)).toBe(true);
    expect(await matchesSlice(stamp, now.画面, now.sound)).toBe(true);
    expect(stamp.signature.audioSha).toBe(pcmSha(now.sound));
    expect(pcmSha(segStampFile(stamp, stamp.sound!.file))).toBe(pcmSha(now.sound));
    expect(stamp.reuse).toMatchObject({ reusedFrom: old.pictureFingerprint.fingerprint, origRender: old.pictureFingerprint.fingerprint, frame: [], compareMethod: adoptMethod, soundRemixed: true });
    // 旧版自己的声音没动，像素源头的提交接着传
    expect(readSegStamp(segKey, old.pictureFingerprint.fingerprint)!.signature.audioSha).toBe(pcmSha(old.sound));
    expect(fingerprintHistory(segKey).find((h) => h.fingerprint === now.pictureFingerprint.fingerprint)).toMatchObject({ pictureKey: 'k', renderCommit: { commit: '源头提交', dirty: false } });
    expect(fs.readdirSync(path.dirname(now.画面)).filter((n) => n.includes('写入中'))).toEqual([]);

    // 声音没变成别的（比如只改了注释外的声音常量）：重混出来一样，照样沿用
    const again = artifact('再改', 'k');
    expect(await adoptSamePicture(again, letThrough)).toMatchObject({ soundChanged: false });
  });

  it('钥匙不同、这一版没钥匙、旧记录没钥匙、档位不同、切片不在：都不算只改了声音', () => {
    const old = renderedBefore('旧', 'k');
    renderedBefore('更旧', undefined);
    expect(samePictureRecords(segKey, artifact('新', 'k').pictureFingerprint).map((h) => h.fingerprint)).toEqual([old.pictureFingerprint.fingerprint]);
    for (const now of [artifact('新', 'k2'), artifact('新', undefined), artifact('新', 'k', '预览')]) expect(soundOnlyChange(now)).toBe(false);
    fs.rmSync(old.画面);
    expect(soundOnlyChange(artifact('新', 'k'))).toBe(false);
  });

  it('画面自己挂音轨的混不了、帧数对不上的不能用：交回 null，不留东西', async () => {
    renderedBefore('旧', 'k');
    const now = artifact('新', 'k');
    expect(await adoptSamePicture({ ...now, outputFrames: 31 }, letThrough)).toBeNull();
    fs.appendFileSync(path.join(segDir, '画面.tsx'), 'const x = <Audio src="a" />;\n');
    expect(soundOnlyChange(now)).toBe(false);
    expect(await adoptSamePicture(now, letThrough)).toBeNull();
    expect([now.画面, now.sound].map((f) => fs.existsSync(f))).toEqual([false, false]);
    expect(readSegStamp(segKey, now.pictureFingerprint.fingerprint)).toBeNull();
  });

  it('给以前的记录补钥匙：指纹一样才补，修改时间照旧', () => {
    const old = renderedBefore('旧', undefined);
    const file = path.join(masterDir(segKey), fs.readdirSync(masterDir(segKey)).find((n) => n.endsWith('.指纹.json'))!);
    fs.utimesSync(file, 1000, 1000);
    rememberPictureKey({ ...old.pictureFingerprint, pictureKey: 'k' });
    expect(fingerprintHistory(segKey)[0]).toMatchObject({ pictureKey: 'k', renderCommit: { commit: '源头提交' } });
    expect(fs.statSync(file).mtimeMs).toBe(1_000_000);
    expect(soundOnlyChange(artifact('新', 'k'))).toBe(true);
    rememberPictureKey({ ...artifact('没渲过', 'k').pictureFingerprint });
    expect(fingerprintHistory(segKey)).toHaveLength(1);
  });
});
