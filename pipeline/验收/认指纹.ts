// 认指纹（用户 11-06 定，决策/0013）：指纹变了、画面其实没变（依赖升小版本、重构、和画面无关的打包规则）的段，抽几帧静帧和旧版比，
// 放行就把新指纹登记成沿用旧切片，不重渲。这里是不碰渲染的部分：抽哪几帧、找哪份旧切片、哪些差异静帧证明不了、怎么比一帧、怎么聚合分档、怎么登记。
// 比法（用户 11-17 定「新的单帧对比旧的单帧，旧的单帧用旧代码单独渲一次」）：旧帧不从切片解（x264 压过，4K 高动态段压缩噪声远超门槛），
//   在渲出旧切片的那个提交上用旧代码重出同几帧无损 PNG（旧代码出帧.ts），和新代码出的无损 PNG 比。帧号是输出帧（切片的帧）。
// 分档放行（用户 2026-11-30 拍板，改回贴合 11-11「逐字节不变不是死要求」口径）：
//   档 1（一样 / 像素同）：字节相同或解码后 maxDiff === 0，自动放行；
//   档 2（微差）：maxDiff <= 2 且块平均差在 verify/阈值.toml「容差内」，自动放行并打印/记录差值统计；
//   档 3（阈值内）：超 2 级（或触及「看一眼」）但块平均差未判「变了」，默认待确认并报最差帧与 --vs 复查命令，带 --accept-within-threshold 才登记；
//   档 4（不同）：块平均差判「变了」或解码/尺寸出错，任何参数下一律拒认。
// 只比切片（决策/0014）。旧切片要连着配的那份 wav 都在（声音不比，原样沿用）。
// 登记：在新指纹名下克隆（Mac 上 APFS clonefile，不占空间；别处退回硬链接、再不行整份复制）旧切片和 wav，段签照抄并记下 沿用（含档位与差值统计），.指纹.json 记像素源头的提交；
//   之后 stale、film、verify、cache gc 都把它当这个指纹渲出来的切片，不用改它们。
import fs from 'node:fs';
import path from 'node:path';
import { masterDir, segStampDir } from '../环境/作品数据.ts';
import { workName } from '../环境/作品.ts';
import { runCapture } from '../环境/子进程.ts';
import { canClone } from '../环境/去重.ts';
import { atomicWrite, fingerprintHistory, writeFingerprint, fingerprintFile, markUsed, type RenderCommit } from '../渲/母版.ts';
import { segPicturePath, segSoundPath, sameTier, pairedSoundFingerprint } from '../渲/段产物.ts';
import { videoInfo } from '../渲/探测.ts';
import { makeSegStamp, matchesSlice, readSegStamp, segStampComplete, segStampFile, soundFileName, stampFileName, historyFileName, type SegStamp, type ReuseRecord, type ReuseTier, type ReuseDiffSummary } from './段签.ts';
import type { Threshold } from './比较.ts';
import { frameDiff, frameDiffText, worseFirst, type FrameDiff } from './帧差.ts';
import { stableJson, type SegFingerprint, type FingerprintItem } from '../指纹/指纹.ts';

/** 默认抽几帧（含首、尾）：首尾加中间均匀 10 帧。12 帧在两部作品上出帧约 10～30 秒，比整段重渲省得多；用户点名的「首、尾 + 均匀抽十来帧」 */
export const DEFAULT_SAMPLE_COUNT = 12;
/** 档 2（微差）自动放行的逐像素最大通道差上限（级，0–255；用户 2026-11-30 拍板贴合 11-11 口径，覆盖浮点舍入与反走样 1～2 级微差，超 2 级必须走块差阈值内待确认流程） */
export const MICRO_DIFF_MAX = 2;
export const compareMethod =
  '旧帧用渲出旧切片的提交重出无损 PNG，和新帧先逐字节比再按逐像素与块平均差分四档（一样/像素同、微差 ≤2 级自动放行，块差阈值内需 --accept-within-threshold 确认，超阈值拒认）';

/** 首帧、末帧，中间均匀取，共 n 帧（段比 n 短就全取）；升序去重 */
export const pickFrames = (frameCount: number, n = DEFAULT_SAMPLE_COUNT): number[] => {
  if (!Number.isInteger(frameCount) || frameCount <= 0) throw new Error(`帧数要是正整数：${frameCount}`);
  if (!Number.isInteger(n) || n < 2) throw new Error(`至少抽 2 帧（首、尾）：${n}`);
  if (n >= frameCount) return Array.from({ length: frameCount }, (_, i) => i);
  return [...new Set(Array.from({ length: n }, (_, i) => Math.round((i * (frameCount - 1)) / (n - 1))))];
};

/**
 * 静帧证明不了的差异：只影响编码或声音的输入变了，抽帧比得再像也不能沿用。
 * 渲染设置（编码参数、尺寸、帧数、inputProps 都在里面）、私有配乐（只是声音）、ogg 解码规则（只是声音），和新指纹记了缺字节（打进的是占位，指纹不可信）
 */
export const stillCannotProve = (oldItem: FingerprintItem, newItem: FingerprintItem): string[] => {
  const blockers: string[] = [];
  if (stableJson(oldItem.renderSettings) !== stableJson(newItem.renderSettings)) {
    const keys = [...new Set([...Object.keys(oldItem.renderSettings ?? {}), ...Object.keys(newItem.renderSettings)])].filter((k) => stableJson(oldItem.renderSettings?.[k]) !== stableJson(newItem.renderSettings[k]));
    blockers.push(`渲染设置变了（${keys.join('、')}）：编码参数、尺寸、帧数这些静帧看不出`);
  }
  if (stableJson(oldItem.privateMusic ?? {}) !== stableJson(newItem.privateMusic ?? {})) blockers.push('私有配乐变了：只影响声音，静帧证明不了');
  const ogg = 'pipeline/资产/ogg解码.cjs';
  if (oldItem.bundleRules?.[ogg] !== newItem.bundleRules?.[ogg]) blockers.push(`打包规则 ${ogg} 变了：只影响声音，静帧证明不了`);
  if (newItem.缺字节?.length) blockers.push(`新指纹里记了缺字节 ${newItem.缺字节.length} 件（打进的是占位，先 anim assets seed / pull）`);
  return blockers;
};

/** 记录：这个指纹的 .指纹.json（stale 比差异用的那份，含算法、明细）；母版、声音：旧切片和配的 wav */
export type OldVersion = { fingerprint: string; items: FingerprintItem; segFingerprintRecord: SegFingerprint & { renderCommit?: RenderCommit }; segStamp: SegStamp; master: string; sound: string; soundFingerprint: string };

/** 新指纹这边已经有东西了（渲过、认过）：不是过期的段，不用认。认到一半断掉的（段签有 沿用、切片还没改名过来）不算，可以重认 */
export const hasNewFingerprint = (segKey: string, newSeg: { 画面: string; sound: string; pictureFingerprint: { fingerprint: string } }, work = workName()): string | null => {
  if (fs.existsSync(newSeg.画面) && fs.existsSync(newSeg.sound)) return '切片在';
  const segStamp = readSegStamp(segKey, newSeg.pictureFingerprint.fingerprint, work);
  if (segStamp && !segStamp.reuse) return '渲过（有段签），切片不在：要用时重渲';
  if (!segStamp && fs.existsSync(fingerprintFile(segKey, newSeg.pictureFingerprint.fingerprint, masterDir(segKey, work)))) return '渲过（有 .指纹.json），切片不在：要用时重渲';
  return null;
};

/**
 * 拿来比的旧版：同一档（渲染级别、输出帧率一样）渲过的画面指纹里最近一份（和 anim stale 比差异的是同一串，新的在前），
 * 切片和配的 wav 都在、切片帧数和这段现在的输出帧数一样、check 不拦（认指纹拿它挡静帧证明不了的、找不到旧提交的，再往前找）。段签缺了、不是这一对派生的，过放行闸当场补。
 * 都不行返回 null 和每份为什么不行
 */
export const findOldVersion = async (segKey: string, newFingerprint: SegFingerprint, o: { frameCount: number; waitGate: () => Promise<void>; work?: string; check?: (oldVersion: OldVersion) => string | null }): Promise<{ oldVersion: OldVersion | null; unused: string[] }> => {
  const work = o.work ?? workName();
  const unused: string[] = [];
  for (const h of fingerprintHistory(segKey, masterDir(segKey, work)).filter((h) => h.fingerprint !== newFingerprint.fingerprint && sameTier(h, newFingerprint))) {
    const shortFpName = h.fingerprint.slice(0, 16);
    const master = segPicturePath(segKey, h.fingerprint, work);
    if (!fs.existsSync(master)) continue;
    const soundFingerprint = pairedSoundFingerprint(h);
    if (!soundFingerprint) {
      unused.push(`${shortFpName}：11-06 以前另出声音的旧切片，不沿用`);
      continue;
    }
    const soundFile = segSoundPath(segKey, soundFingerprint, work);
    if (!fs.existsSync(soundFile)) {
      unused.push(`${shortFpName}：切片在，配的声音 ${soundFingerprint.slice(0, 16)}.wav 不在`);
      continue;
    }
    const frameCount = videoInfo(master).frameCount;
    if (frameCount !== o.frameCount) {
      unused.push(`${shortFpName}：切片 ${frameCount} 帧，段现在 ${o.frameCount} 帧`);
      continue;
    }
    let segStamp = readSegStamp(segKey, h.fingerprint, work);
    if (!segStampComplete(segStamp) || !(await matchesSlice(segStamp, master, soundFile))) {
      await o.waitGate();
      console.log(`== 补段签 ${segKey}（${shortFpName}）`);
      segStamp = (await makeSegStamp(master, soundFile, { segKey: segKey, fingerprint: h.fingerprint, soundFingerprint: soundFingerprint, level: (h.items.renderSettings.inputProps as { level?: string } | undefined)?.level ?? null, derive: '补', work: work })).segStamp;
    }
    const oldVersion: OldVersion = { fingerprint: h.fingerprint, items: h.items, segFingerprintRecord: h, segStamp, master: master, sound: soundFile, soundFingerprint: soundFingerprint };
    const why = o.check?.(oldVersion);
    if (why) {
      unused.push(`${shortFpName}：${why}`);
      continue;
    }
    return { oldVersion, unused };
  }
  return { oldVersion: null, unused };
};

export type FrameVerdict = '一样' | '像素同' | '微差' | '阈值内' | '不同';

export type FrameCompare = { frame: number; verdict: FrameVerdict; diff?: FrameDiff; note?: string };

/**
 * 一帧四档判定（无损 PNG 对无损 PNG，2026-11-30 拍板）：
 * - 档 1（一样 / 像素同）：PNG 逐字节相等，或解码后 maxDiff === 0；
 * - 档 2（微差）：maxDiff > 0 && maxDiff <= MICRO_DIFF_MAX（2 级），且块平均差满足 verify/阈值.toml 的「容差内」（未触及 glanceThreshold 与 block*Threshold）；
 * - 档 3（阈值内）：未判「变了」（块平均差为「容差内」或「看一眼」），但超过 2 级微差上限或触及「看一眼」；
 * - 档 4（不同）：块平均差判「变了」，或 PNG 解码/尺寸失败。
 */
export const comparePng = (frame: number, newPng: Buffer, oldPng: Buffer, threshold: Pick<Threshold, 'block8Threshold' | 'block16Threshold' | 'block64Threshold' | 'glanceThreshold'>): FrameCompare => {
  if (newPng.equals(oldPng)) return { frame, verdict: '一样' };
  try {
    const diff = frameDiff(newPng, oldPng, threshold);
    if (diff.maxDiff === 0) return { frame, verdict: '像素同', diff, note: 'PNG 字节不同，解码后逐像素一样' };
    const note = frameDiffText(diff);
    if (diff.verdict === '变了') return { frame, verdict: '不同', diff, note };
    if (diff.maxDiff <= MICRO_DIFF_MAX && diff.verdict === '容差内') return { frame, verdict: '微差', diff, note };
    return { frame, verdict: '阈值内', diff, note };
  } catch (e) {
    return { frame, verdict: '不同', note: `比不了：${(e as Error).message.split('\n')[0]}` };
  }
};

export type SegReuseTier = FrameVerdict;

export type SegReuseEvaluation = {
  /** 段级最终档位：取所有抽样帧里最严重的一档 */
  tier: SegReuseTier;
  /** 本次选项下是否允许登记沿用（档 4 任何参数下均为 false） */
  accepted: boolean;
  /** 按严重度降序排列的非精确帧（不同 / 阈值内 / 微差） */
  diffFrames: FrameCompare[];
  /** 档 4：超块差阈值或解码失败的帧（按严重度降序） */
  rejectedFrames: FrameCompare[];
  /** 档 3：块差阈值内待确认帧（按严重度降序） */
  withinThresholdFrames: FrameCompare[];
  /** 档 2：微差自动放行帧（按严重度降序） */
  microDiffFrames: FrameCompare[];
  /** 档 1 中字节不同但逐像素相同的帧数 */
  pixelSameCount: number;
  /** 档 3 中块平均差落入「看一眼」的帧数 */
  glanceCount: number;
  /** 最差的一帧（存在非精确帧时非空） */
  worstFrame: FrameCompare | null;
  /** 存在带数值帧差的非精确帧时的汇总统计（供段签记录与终端打印） */
  diffSummary: ReuseDiffSummary | null;
};

const frameSeverity = (f: FrameCompare): number => {
  if (f.verdict === '不同') return 4;
  if (f.verdict === '阈值内') return f.diff?.verdict === '看一眼' ? 3 : 2;
  if (f.verdict === '微差') return 1;
  return 0;
};

/** 严重度排序：先按档位严重度（不同 > 阈值内·看一眼 > 阈值内·容差内 > 微差），同档解码失败优先于数值差，其余按 帧差.ts 的 worseFirst，最后按帧号升序 */
const compareFrameSeverity = (a: FrameCompare, b: FrameCompare): number => {
  const sevDiff = frameSeverity(b) - frameSeverity(a);
  if (sevDiff !== 0) return sevDiff;
  if (a.diff && b.diff) return worseFirst(a.diff, b.diff) || a.frame - b.frame;
  if (!a.diff && b.diff) return -1;
  if (a.diff && !b.diff) return 1;
  return a.frame - b.frame;
};

/** 段级四档聚合：决定整段档位、是否放行、最差帧与写入段签的差值摘要 */
export const evaluateReuseFrames = (frames: readonly FrameCompare[], o: { acceptWithinThreshold?: boolean } = {}): SegReuseEvaluation => {
  const rejectedFrames = frames.filter((f) => f.verdict === '不同').sort(compareFrameSeverity);
  const withinThresholdFrames = frames.filter((f) => f.verdict === '阈值内').sort(compareFrameSeverity);
  const microDiffFrames = frames.filter((f) => f.verdict === '微差').sort(compareFrameSeverity);
  const diffFrames = [...rejectedFrames, ...withinThresholdFrames, ...microDiffFrames];
  const pixelSameCount = frames.filter((f) => f.verdict === '像素同').length;
  const glanceCount = withinThresholdFrames.filter((f) => f.diff?.verdict === '看一眼').length;

  const tier: SegReuseTier =
    rejectedFrames.length > 0 ? '不同' : withinThresholdFrames.length > 0 ? '阈值内' : microDiffFrames.length > 0 ? '微差' : pixelSameCount > 0 ? '像素同' : '一样';
  // 档 4 任何参数下一律拒认；档 3 默认不自动登记，仅显式带 --accept-within-threshold 时放行；档 1、档 2 自动放行
  const accepted = tier === '不同' ? false : tier === '阈值内' ? Boolean(o.acceptWithinThreshold) : true;

  const worstFrame = diffFrames[0] ?? null;
  const framesWithDiff = diffFrames.filter((f): f is FrameCompare & { diff: FrameDiff } => !!f.diff);
  const worstWithDiff = framesWithDiff[0] ?? null;
  const diffSummary: ReuseDiffSummary | null = worstWithDiff
    ? {
        diffFrameCount: framesWithDiff.length,
        worstFrame: worstWithDiff.frame,
        maxDiff: worstWithDiff.diff.maxDiff,
        overallMaxDiff: Math.max(...framesWithDiff.map((f) => f.diff.maxDiff)),
        over0Ratio: worstWithDiff.diff.over[0] / worstWithDiff.diff.pixelCount,
        over8Ratio: worstWithDiff.diff.over[8] / worstWithDiff.diff.pixelCount,
        over32Ratio: worstWithDiff.diff.over[32] / worstWithDiff.diff.pixelCount,
        block16: worstWithDiff.diff.block[16].差,
        block64: worstWithDiff.diff.block[64].差,
        block8: worstWithDiff.diff.block[8].差,
        blockVerdict: worstWithDiff.diff.verdict,
      }
    : null;

  return { tier, accepted, diffFrames, rejectedFrames, withinThresholdFrames, microDiffFrames, pixelSameCount, glanceCount, worstFrame, diffSummary };
};

/** 构造最差帧的静帧并排复查命令 */
export const recheckCommand = (segKey: string, worstFrame: number, sourceCommit: string) =>
  `anim still ${segKey} ${worstFrame} --vs ${sourceCommit.slice(0, 12)} --to-preview 工作-认指纹复查`;

/** 大文件复制：Mac 上 cp -c（APFS clonefile，不占空间；和 环境/去重.ts 同一种克隆），不行退回硬链接，再不行整份复制。到 已经在就抛 */
export const cloneFile = (fromPath: string, destPath: string): '克隆' | '硬链接' | '复制' => {
  if (fs.existsSync(destPath)) throw new Error(`${destPath} 已经在了，不覆盖`);
  if (canClone()) {
    try {
      runCapture(['cp', '-c', fromPath, destPath]);
      return '克隆';
    } catch {
      fs.rmSync(destPath, { force: true });
    }
  }
  try {
    fs.linkSync(fromPath, destPath);
    return '硬链接';
  } catch {
    fs.copyFileSync(fromPath, destPath, fs.constants.COPYFILE_EXCL);
    return '复制';
  }
};

/** commit：认下时的提交（记进段签的 沿用）；sourceCommit：像素源头那次渲的提交（记进新 .指纹.json 的 renderCommit，下次认指纹在它上面重出旧帧）；tier/acceptedWithinThreshold/diff 记本次分档放行情况 */
export type RegisterInfo = {
  reason: string;
  frame: number[];
  commit: string;
  sourceCommit: string;
  level: string | null;
  now?: Date;
  tier?: ReuseTier;
  acceptedWithinThreshold?: boolean;
  diff?: ReuseDiffSummary;
};

/** 克隆到临时名，返回临时名和怎么复制的；目标已经在就抛 */
const cloneToTemp = (fromPath: string, destPath: string) => {
  if (fs.existsSync(destPath)) throw new Error(`${destPath} 已经在了，不覆盖`);
  const tempPath = destPath.replace(/(\.\w+)$/, `.写入中-${process.pid}$1`);
  fs.rmSync(tempPath, { force: true });
  return { tempPath, copyHow: cloneFile(fromPath, tempPath) };
};

/**
 * 把新指纹登记成沿用旧版：段签（声音.flac 克隆过来、签.json 照抄并记 沿用）、两份 .指纹.json 先写，切片和 wav 克隆到临时名、最后改名成新指纹的名字。
 * 中途断了：切片没改名过来，stale 看到的是「渲过、切片不在」，重跑 认指纹 会接着认。
 * 不删旧指纹的任何东西（主检出的 anim film、cache gc 照常按钉清；克隆的块不跟着删）
 */
export const registerReuse = (segKey: string, oldVersion: OldVersion, newFingerprints: { pictureFingerprint: SegFingerprint; soundFingerprint: SegFingerprint }, info: RegisterInfo, work = workName()): { segStamp: SegStamp; master: string; sound: string; copyHow: string } => {
  const atIso = (info.now ?? new Date()).toISOString();
  const fingerprint = newFingerprints.pictureFingerprint.fingerprint;
  const stampDir = segStampDir(segKey, fingerprint, work);
  fs.mkdirSync(stampDir, { recursive: true });
  const picturePath = segPicturePath(segKey, fingerprint, work);
  const soundPath = segSoundPath(segKey, newFingerprints.soundFingerprint.fingerprint, work);
  const masterClone = cloneToTemp(oldVersion.master, picturePath);
  // 声音指纹没变（只改了画面代码）时 wav 本来就在，不用克隆
  const soundClone = fs.existsSync(soundPath) ? null : cloneToTemp(oldVersion.sound, soundPath);
  try {
    let soundRecord: SegStamp['sound'] = null;
    if (oldVersion.segStamp.sound) {
      const destPath = path.join(stampDir, soundFileName);
      fs.rmSync(destPath, { force: true });
      cloneFile(segStampFile(oldVersion.segStamp, oldVersion.segStamp.sound.file), destPath);
      soundRecord = { ...oldVersion.segStamp.sound, file: soundFileName };
    }
    const reuse: ReuseRecord = {
      reusedFrom: oldVersion.fingerprint,
      origRender: oldVersion.segStamp.reuse?.origRender ?? oldVersion.fingerprint,
      reason: info.reason,
      frame: [...info.frame],
      compareMethod: compareMethod,
      at: atIso,
      commit: info.commit,
      ...(info.tier ? { tier: info.tier } : {}),
      ...(info.acceptedWithinThreshold ? { acceptedWithinThreshold: true } : {}),
      ...(info.diff ? { diff: info.diff } : {}),
    };
    const soundSource = soundClone ? { ...oldVersion.segStamp.soundSource!, modifiedAt: fs.statSync(soundClone.tempPath).mtimeMs } : { ...oldVersion.segStamp.soundSource!, modifiedAt: fs.statSync(soundPath).mtimeMs };
    const segStamp: SegStamp = { ...oldVersion.segStamp, version: 3, work: work, segment: segKey, fingerprint: fingerprint, soundFingerprint: newFingerprints.soundFingerprint.fingerprint, level: info.level, master: { ...oldVersion.segStamp.master, modifiedAt: fs.statSync(masterClone.tempPath).mtimeMs }, soundSource: soundSource, sound: soundRecord, reuse: reuse };
    fs.appendFileSync(
      path.join(stampDir, historyFileName),
      JSON.stringify({
        recordedAt: atIso,
        reuse: true,
        reusedFrom: oldVersion.fingerprint,
        origRender: reuse.origRender,
        byteSha: segStamp.master.byteSha,
        frame: reuse.frame,
        reason: info.reason,
        copyMethod: masterClone.copyHow,
        ...(info.tier ? { tier: info.tier } : {}),
        ...(info.acceptedWithinThreshold ? { acceptedWithinThreshold: true } : {}),
        ...(info.diff ? { diff: info.diff } : {}),
      }) + '\n',
      'utf8',
    );
    atomicWrite(path.join(stampDir, stampFileName), JSON.stringify(segStamp, null, 1) + '\n');
    const renderCommit = { commit: info.sourceCommit, dirty: false };
    writeFingerprint(newFingerprints.pictureFingerprint, masterDir(segKey, work), renderCommit);
    writeFingerprint(newFingerprints.soundFingerprint, masterDir(segKey, work), renderCommit);
    if (soundClone) fs.renameSync(soundClone.tempPath, soundPath);
    fs.renameSync(masterClone.tempPath, picturePath);
    markUsed(masterDir(segKey, work), fingerprint);
    markUsed(masterDir(segKey, work), newFingerprints.soundFingerprint.fingerprint);
    return { segStamp, master: picturePath, sound: soundPath, copyHow: masterClone.copyHow };
  } finally {
    fs.rmSync(masterClone.tempPath, { force: true });
    if (soundClone) fs.rmSync(soundClone.tempPath, { force: true });
  }
};
