// 只改了声音的段不重渲：画面钥匙（指纹/指纹.ts 的 pictureKey）和渲过的某一版一样，画面的输入就逐项相同，沿用那版切片，声音照现在的代码重混（重混声音.ts）。
// 和认指纹（认指纹.ts）的分工：那边画面代码变了、抽帧比；这边画面的输入没变，不出帧。登记是同一个 registerReuse。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { masterDir } from '../环境/作品数据.ts';
import { registerCleanup } from '../环境/收尾.ts';
import { commitStatus } from '../环境/路径.ts';
import type { SegFingerprint } from '../指纹/指纹.ts';
import type { AudioDecodeCache } from '../渲/离线混音.ts';
import { fingerprintHistory } from '../渲/母版.ts';
import { sameTier, segPicturePath, type SegArtifact } from '../渲/段产物.ts';
import { findOldVersion, registerReuse } from './认指纹.ts';
import { canRemix, remixSound } from './重混声音.ts';

export const adoptMethod = '画面钥匙相同：去掉声音定义后，代码、地形、渲染设置、依赖版本逐项和那一版一样，没出帧比';

/** 画面钥匙和现在一样、切片还在的那几版（只看记录和文件在不在，不解码） */
export const samePictureRecords = (segKey: string, now: SegFingerprint, work?: string) =>
  !now.pictureKey ? [] : fingerprintHistory(segKey, masterDir(segKey, work)).filter((h) => h.fingerprint !== now.fingerprint && h.pictureKey === now.pictureKey && sameTier(h, now) && fs.existsSync(segPicturePath(segKey, h.fingerprint, work)));

/** 只改了声音、出片时不用重渲画面：有同样画面的一版，这段的声音又能单独混 */
export const soundOnlyChange = (r: Pick<SegArtifact, 'segment' | 'pictureFingerprint'>): boolean => samePictureRecords(r.segment.key, r.pictureFingerprint).length > 0 && canRemix(r.segment);

/** 沿用旧画面、重混声音；做不了返回 null，照常渲。按段选材质包的作品要在那一组里调 */
export const adoptSamePicture = async (r: SegArtifact, o: { waitGate: () => Promise<void>; cache?: AudioDecodeCache }): Promise<{ from: string; soundChanged: boolean; sec: number } | null> => {
  if (!soundOnlyChange(r)) return null;
  const startMs = Date.now();
  const now = r.pictureFingerprint;
  const { oldVersion } = await findOldVersion(r.segment.key, now, { frameCount: r.outputFrames, waitGate: o.waitGate, only: (h) => h.pictureKey === now.pictureKey });
  if (!oldVersion) return null;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'anim-重混-'));
  const undo = registerCleanup(() => fs.rmSync(dir, { recursive: true, force: true }));
  try {
    const sound = await remixSound(r, dir, o.cache);
    if (!sound) return null;
    const code = commitStatus();
    registerReuse(r.segment.key, oldVersion, r, {
      reason: '只改了声音',
      frame: [],
      method: adoptMethod,
      commit: code ? `${code.commit}${code.dirty ? '+未提交改动' : ''}` : '不在 git 里',
      renderCommit: oldVersion.segFingerprintRecord.renderCommit ?? null,
      sound,
      level: r.params.inputProps.level,
    });
    return { from: oldVersion.fingerprint, soundChanged: sound.signature.audioSha !== oldVersion.segStamp.signature.audioSha, sec: (Date.now() - startMs) / 1000 };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
    undo();
  }
};
