// anim stale [<选择器…>] [--level …] [--verbose] [--strict]：每段现在的切片分三态：✓ 渲过、切片（mp4 + wav）在；◐ 渲过（有 .指纹.json 或段签）、切片不在，要用时重渲；
// ✗ 过期（这个画面指纹没渲过），和同一档最近一次渲过的指纹比，说明是哪项变了。切片在、段签缺的另标「缺段签」（verify、认指纹 用到时自动补）。
// 指纹和 anim film 同一套算法（渲/段产物.ts：带这段的字幕、按成片输出帧率）；所有段一次建图算；没给选择器、也没指定作品（--work、当前目录）时各部作品挨个列。默认退出码总是 0；--strict 时有过期段（✗）退出码 1（给脚本、CI 用），◐ 不算过期。
// ✓ 里 anim reuse 登记的另标「沿用 <旧指纹>」：切片是旧指纹那份的克隆，没真渲过。
// anim reuse <选择器…> --reason … [--sample <n>] [--fresh-source] [--accept-within-threshold] [--dry-run]：过期的段抽帧，新代码和渲出旧切片的旧代码比较无损 PNG，
// 按四档判定（一样/像素同、微差 ≤2 级自动放行并记数，块差阈值内默认待确认、加 --accept-within-threshold 放行，超阈值一律拒认；认指纹.ts、旧代码出帧.ts，决策/0013）。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Command } from '../cli/命令.ts';
import { UsageError, parseArgs } from '../cli/参数.ts';
import { loadAllSegments, selectSegs } from '../清单/清单.ts';
import { fingerprintHistory, fingerprintFile, rememberPictureKey } from '../渲/母版.ts';
import { readSegStamp, segStampComplete, type SourceProof } from '../验收/段签.ts';
import { segmentProducts, sameTier, isPictureRecord, type SegArtifact } from '../渲/段产物.ts';
import { renderLabel } from '../渲/渲.ts';
import { masterSize } from '../渲/设置.ts';
import { timingEstimator } from '../运行记录/记录.ts';
import { renderLevels, type RenderLevel } from '../../engine/段/设置值.ts';
import { fingerprintDiff, stableJson, type SegFingerprint } from './指纹.ts';
import type { SegInfo } from '../清单/清单.ts';
import type { RunRecord } from '../运行记录/记录.ts';
import { workName, workRoot, allWorksIfUnspecified, runEachWork } from '../环境/作品.ts';
import { commitStatus } from '../环境/路径.ts';
import { segStampDir } from '../环境/作品数据.ts';
import { registerCleanup } from '../环境/收尾.ts';
import { openTempCheckout } from '../环境/开worktree.ts';
import { sourceProof, matchingProof, readSourceFingerprints } from '../验收/旧帧摘要.ts';
import { sha } from '../验收/帧流.ts';
import { findRenderSource, commitExists, renderOldFrames, supportsSegmentSampling, type RenderSource } from '../验收/旧代码出帧.ts';
import { findComposition, renderFramesSamePage, missingLocalTerrain } from '../渲/渲.ts';
import { realBackend, type RenderBackend } from '../渲/后端.ts';
import { segRenderEnv } from '../渲/地形注入.ts';
import { withPagePlan } from '../渲/加载计划.ts';
import { recordMeasuredFrames } from '../渲/地形用量.ts';
import { waitSolveCacheWrites } from '../渲/求解缓存收集.ts';
import { withShortGate } from '../闸/闸.ts';
import { recordPhase } from '../运行记录/阶段.ts';
import { DetailCollector } from '../运行记录/渲染明细.ts';
import { readThresholds } from '../验收/比较.ts';
import { frameNumText } from '../验收/逐帧校验.ts';
import { checkSelectedSegCues, runCuesBeforeRender } from '../段框架/自动.ts';
import { canRemix, remixSound, type RemixedSound } from '../验收/重混声音.ts';
import { AudioDecodeCache } from '../渲/离线混音.ts';
import { samePictureRecords, soundOnlyChange } from '../验收/沿用画面.ts';
import { DEFAULT_SAMPLE_COUNT, MICRO_DIFF_MAX, pickFrames, findOldVersion, hasNewFingerprint, comparePng, evaluateReuseFrames, recheckCommand, registerReuse, soundInputsChanged, stillCannotProve, type FrameCompare, type OldVersion, type SegReuseEvaluation } from '../验收/认指纹.ts';

const parseLevel = (v: string | undefined): RenderLevel => {
  const level = (v ?? '视频') as RenderLevel;
  if (!renderLevels.includes(level)) throw new UsageError(`--level 只能是 ${renderLevels.join('、')}`);
  return level;
};

// 只渲一截时第一帧的读地形摊不到，单独加上（和 逐帧校验 的估法一样）
const FIRST_FRAME_SEC = 15;
const maxListedDiffFrames = 8;
// 旧代码出帧用的是 verify frames，它只出视频档
const level: RenderLevel = '视频';
// 首次实渲就留一批旧图，避免一两个像素的舍入差让整个旧检出再跑一次。
// 164 张 4K 样本平均每像素约 1 字节。按此估下一批，已经写出的按实际字节扣减。
// 2 GiB 是决定是否留图的软预算，明确要求重新取源或已知有微差时仍直接留图。
const oldPngBudget = 2 * 1024 ** 3;
// 一段只差一两张是常态。旧图齐时在本段的渲染票内核完，避免为零星差图再排一次队。
// 多了另占短活位，不能为了比一大批图占住渲染锁。
const inlineDiffLimit = 2;

type SegPlan = { segment: SegInfo; artifacts: SegArtifact; 新: SegFingerprint; oldVersion: OldVersion; source: RenderSource; frame: number[] };
type OldSide = { png: Map<number, string>; sec: number; hashes: string[]; reused?: boolean };

// 上次已知 PNG 字节不同的段，多半仍需解码判微差。直接随同提交、同帧序一起出图，别先只取摘要再逐段补图。
const expectDifferentBytes = (x: SegPlan) => {
  const tier = x.oldVersion.segStamp.reuse?.tier;
  return tier !== undefined && tier !== '一样';
};

export type ReuseVerdictInput = {
  segKey: string;
  frames: readonly number[];
  frameCompares: readonly FrameCompare[];
  oldVersion: OldVersion;
  artifacts: Pick<SegArtifact, 'pictureFingerprint' | 'soundFingerprint'>;
  sourceCommit: string;
  sourceProof?: SourceProof;
  sourceProofHit?: boolean;
  commit: string;
  reason: string;
  level: RenderLevel;
  acceptWithinThreshold: boolean;
  timeNote: string;
  /** 照现在的代码重混的声音；不给是混不了，沿用旧 wav */
  sound?: RemixedSound;
  work?: string;
};

export type ReuseVerdictOutcome =
  | { status: 'accepted'; evaluation: SegReuseEvaluation; master: string; sound: string; copyHow: string; message: string }
  | { status: 'pending_confirm' | 'rejected'; evaluation: SegReuseEvaluation; message: string };

const formatDiffFrameLines = (frames: readonly FrameCompare[], worstFrame: FrameCompare | null): string[] => {
  if (!frames.length) return [];
  const head = worstFrame ?? frames[0]!;
  const rest = frames.filter((f) => f !== head);
  const lines = [`最差第 ${head.frame} 帧：${head.note ?? head.verdict}`, ...rest.slice(0, maxListedDiffFrames - 1).map((f) => `第 ${f.frame} 帧：${f.note ?? f.verdict}`)];
  if (frames.length > maxListedDiffFrames) lines.push(`另 ${frames.length - maxListedDiffFrames} 帧`);
  return lines;
};

const withinThresholdDetail = (evaluation: SegReuseEvaluation): string => {
  const total = evaluation.withinThresholdFrames.length;
  if (evaluation.glanceCount === 0) return '块差均为「容差内」';
  if (evaluation.glanceCount === total) return '块差均为「看一眼」';
  return `含 ${evaluation.glanceCount} 帧「看一眼」、${total - evaluation.glanceCount} 帧「容差内」`;
};

/**
 * 单段四档裁决与登记（决策/0013，2026-11-30 拍板）：
 * - 档 1（一样/像素同）：自动放行登记；
 * - 档 2（微差，≤2 级且块差容差内）：自动放行登记，打印详细差值并写入段签 reuse；
 * - 档 3（阈值内）：默认待确认（报最差帧、--vs 复查命令和批量确认提示），带 --accept-within-threshold 时登记并记数；
 * - 档 4（不同）：任何参数下一律拒认，报最差帧与 --vs 复查命令。
 */
export const applyReuseVerdict = (input: ReuseVerdictInput): ReuseVerdictOutcome => {
  const { segKey, frames, oldVersion, artifacts, sourceCommit, commit, reason, level: segLevel, acceptWithinThreshold, timeNote, work } = input;
  const evaluation = evaluateReuseFrames(input.frameCompares, { acceptWithinThreshold });
  const newShort = artifacts.pictureFingerprint.fingerprint.slice(0, 16);
  const oldShort = oldVersion.fingerprint.slice(0, 16);

  if (evaluation.tier === '不同') {
    const worst = evaluation.worstFrame!;
    const rejectedNums = evaluation.rejectedFrames.map((f) => f.frame).sort((a, b) => a - b);
    const extraWithin = evaluation.withinThresholdFrames.length ? `（另 ${evaluation.withinThresholdFrames.length} 帧在块差阈值内）` : '';
    const lines = [
      `${segKey}：${frames.length} 帧里 ${evaluation.rejectedFrames.length} 帧超块差阈值（${frameNumText(rejectedNums)}）${extraWithin}，一律拒认，照常过期；${timeNote}`,
      ...formatDiffFrameLines(evaluation.rejectedFrames, worst),
      `复查：${recheckCommand(segKey, worst.frame, sourceCommit)}`,
    ];
    return { status: 'rejected', evaluation, message: lines.join('\n    ') };
  }

  if (evaluation.tier === '阈值内' && !evaluation.accepted) {
    const worst = evaluation.worstFrame!;
    const summary = evaluation.diffSummary!;
    const withinNums = evaluation.withinThresholdFrames.map((f) => f.frame).sort((a, b) => a - b);
    const maxDiffText = summary.overallMaxDiff > MICRO_DIFF_MAX ? `最大差 ${summary.overallMaxDiff} 级 > ${MICRO_DIFF_MAX}` : `最大差 ${summary.overallMaxDiff} 级`;
    const lines = [
      `${segKey}：${frames.length} 帧里 ${evaluation.withinThresholdFrames.length} 帧在块差阈值内（可批量确认；帧 ${frameNumText(withinNums)}，${maxDiffText}，${withinThresholdDetail(evaluation)}），默认不自动登记；${timeNote}`,
      ...formatDiffFrameLines(evaluation.withinThresholdFrames, worst),
      `复查：${recheckCommand(segKey, worst.frame, sourceCommit)}`,
      '确认无误后加 --accept-within-threshold 可批量认下',
    ];
    return { status: 'pending_confirm', evaluation, message: lines.join('\n    ') };
  }

  const r = registerReuse(
    segKey,
    oldVersion,
    artifacts,
    {
      reason,
      frame: [...frames],
      commit,
      renderCommit: { commit: sourceCommit, dirty: false },
      sound: input.sound,
      sourceProof: input.sourceProof,
      sourceProofHit: input.sourceProofHit,
      level: segLevel,
      tier: evaluation.tier,
      ...(evaluation.tier === '阈值内' ? { acceptedWithinThreshold: true } : {}),
      ...(evaluation.diffSummary ? { diff: evaluation.diffSummary } : {}),
    },
    work,
  );

  const soundNote = !input.sound ? '画面自己挂音轨、混不了，沿用旧声音（没比）' : input.sound.signature.audioSha === oldVersion.segStamp.signature.audioSha ? '声音重混过，和旧切片一样' : '声音照现在的代码重混，换成新的了';
  if (evaluation.tier === '微差') {
    const summary = evaluation.diffSummary!;
    const lines = [
      `✓ ${segKey}：${frames.length} 帧里 ${evaluation.microDiffFrames.length} 帧有微差（最大差 ${summary.overallMaxDiff} 级 ≤ ${MICRO_DIFF_MAX}，块平均差容差内），自动放行并记数，${newShort} 沿用 ${oldShort} 的切片（${r.copyHow}）；${soundNote}；${timeNote}`,
      ...formatDiffFrameLines(evaluation.microDiffFrames, evaluation.worstFrame),
    ];
    return { status: 'accepted', evaluation, master: r.master, sound: r.sound, copyHow: r.copyHow, message: lines.join('\n    ') };
  }

  if (evaluation.tier === '阈值内') {
    const summary = evaluation.diffSummary!;
    const lines = [
      `✓ ${segKey}：${frames.length} 帧里 ${evaluation.withinThresholdFrames.length} 帧在块差阈值内（最大差 ${summary.overallMaxDiff} 级，${withinThresholdDetail(evaluation)}），经 --accept-within-threshold 放行并记数，${newShort} 沿用 ${oldShort} 的切片（${r.copyHow}）；${soundNote}；${timeNote}`,
      ...formatDiffFrameLines(evaluation.withinThresholdFrames, evaluation.worstFrame),
    ];
    return { status: 'accepted', evaluation, master: r.master, sound: r.sound, copyHow: r.copyHow, message: lines.join('\n    ') };
  }

  const message = `✓ ${segKey}：${frames.length} 帧和旧代码出的逐像素一样${evaluation.pixelSameCount ? `（${evaluation.pixelSameCount} 帧 PNG 字节不同、像素一样）` : '（PNG 逐字节一样）'}，${newShort} 沿用 ${oldShort} 的切片（${r.copyHow}）；${soundNote}；${timeNote}`;
  return { status: 'accepted', evaluation, master: r.master, sound: r.sound, copyHow: r.copyHow, message };
};

/** anim reuse：见 认指纹.ts 文件头。返回退出码：选中的过期段有没认下来的（超阈值不同、阈值内待确认、没有旧切片、找不到旧提交、旧代码出不了帧、静帧证明不了）是 1 */
export const runFingerprintAccept = async (segments: readonly SegInfo[], o: { reason: string; sampleCount: number; viewOnly: boolean; freshSource?: boolean; acceptWithinThreshold?: boolean; runRecord: RunRecord; backend?: RenderBackend }): Promise<number> => withShortGate(async (waitGate) => {
  const backend = o.backend ?? realBackend;
  const acceptWithinThreshold = Boolean(o.acceptWithinThreshold);
  const { runRecord } = o;
  const work = workName();
  let notAcceptedCount = 0;
  const reject = (messageText: string) => {
    notAcceptedCount++;
    runRecord.log('错误', messageText);
  };
  const allSegments = await loadAllSegments();
  const outputs = await segmentProducts(allSegments, segments, level);
  const plans: SegPlan[] = [];
  let alreadyFreshCount = 0;
  let acceptedCount = 0;
  let microAcceptedCount = 0;
  let withinAcceptedCount = 0;
  const withinThresholdPendingSegs: string[] = [];
  // 补段签、独立批量解码占短活位，少量差图有现成旧图时在本段渲染闸里处理。去排渲染闸前先把短活位还了。
  for (const [i, s] of segments.entries()) {
    const artifact = outputs[i]!;
    const newFingerprint = artifact.pictureFingerprint;
    const fingerprintExists = hasNewFingerprint(s.key, artifact);
    if (fingerprintExists) {
      alreadyFreshCount++;
      console.log(`· ${s.key}：不过期（${fingerprintExists}），不用认`);
      continue;
    }
    const pack = missingLocalTerrain(s);
    if (pack) {
      reject(`${s.key}：本机没有区段包 ${pack}，出不了静帧（anim world bake 烘出来才能认）`);
      continue;
    }
    // 最近一份能用的旧切片：静帧证明不了的、查不到是哪个提交渲的，往前找下一份
    const sources = new Map<string, RenderSource>();
    const { oldVersion, unused } = await findOldVersion(s.key, newFingerprint, {
      frameCount: artifact.outputFrames,
      waitGate,
      check: (ov) => {
        const remixable = canRemix(s);
        const blockers = stillCannotProve(ov.items, newFingerprint.items, remixable);
        if (!remixable && soundInputsChanged(ov.segFingerprintRecord, newFingerprint)) blockers.push('声音的输入变了，画面自己挂音轨、没法单独重混');
        if (blockers.length) return blockers.join('；');
        const { source, why } = findRenderSource(s.key, ov, work);
        if (!source) return why!;
        if (!commitExists(source.commit)) return `是 ${source.commit.slice(0, 12)} 渲的（${source.via}），这个提交不在仓库里了`;
        sources.set(ov.fingerprint, source);
        return null;
      },
    });
    if (!oldVersion) {
      reject(`${s.key}：没有能比的旧切片（同一档渲过、切片和配的 wav 还在、静帧证明得了、查得到是哪个提交渲的），不认，照常过期${unused.length ? `\n    ${unused.slice(0, 5).join('\n    ')}` : ''}`);
      continue;
    }
    const source = sources.get(oldVersion.fingerprint)!;
    for (const u of unused) console.log(`    跳过更新的旧切片 ${u}`);
    const frames = pickFrames(artifact.outputFrames, o.sampleCount);
    console.log(`== ${s.key}：${newFingerprint.fingerprint.slice(0, 16)} 和 ${oldVersion.fingerprint.slice(0, 16)}（${oldVersion.master.split(/[\\/]/).pop()}）比 ${frames.length} 帧：${frameNumText(frames)}`);
    console.log(`    旧帧来源 ${source.commit.slice(0, 12)}（${source.via}${source.fingerprint === oldVersion.fingerprint ? '' : `；切片沿用自 ${source.fingerprint.slice(0, 16)}，旧代码要算出这个指纹`}）`);
    for (const d of fingerprintDiff(oldVersion.segFingerprintRecord, newFingerprint).slice(0, 12)) console.log(`    ${d}`);
    plans.push({ segment: s, artifacts: artifact, 新: newFingerprint, oldVersion, source, frame: frames });
  }
  await waitGate.done();
  if (plans.length && !o.viewOnly) {
    const estimateTiming = timingEstimator();
    const estimates = plans.map((x) => {
      const wholeSegSec = estimateTiming(renderLabel(x.segment.key, level));
      return wholeSegSec === null ? null : (wholeSegSec * x.frame.length) / x.artifacts.outputFrames + FIRST_FRAME_SEC;
    });
    const knownEstimates = estimates.filter((x): x is number => x !== null);
    console.log(`== 认指纹 ${plans.length} 段、${plans.reduce((a, x) => a + x.frame.length, 0)} 帧，按新旧两侧都实渲估算${knownEstimates.length ? `；按耗时表预计出帧约 ${Math.round(2 * knownEstimates.reduce((a, b) => a + b, 0))} 秒，另加开旧检出` : ''}${knownEstimates.length && knownEstimates.length < plans.length ? `（另 ${plans.length - knownEstimates.length} 段没有记录）` : ''}`);
    const threshold = readThresholds();
    const commit = (() => {
      const x = commitStatus();
      return x ? `${x.commit}${x.dirty ? '+未提交改动' : ''}` : '不在 git 里';
    })();
    const imageRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'anim-认指纹-旧帧-'));
    const audioCache = new AudioDecodeCache();
    const undoImageRoot = registerCleanup(() => fs.rmSync(imageRoot, { recursive: true, force: true }));
    try {
      // 旧那边同提交共用检出。支持按段抽样的版本一次准备清单和声音，同材质包共用浏览器，逐段回读核帧序。
      const oldSides = new Map<string, OldSide>();
      const [width, height] = masterSize(level);
      let keptBytes = 0;
      let batchIndex = 0;
      for (const [sourceCommit, group] of groupBy(plans, (x) => x.source.commit)) {
        const t0 = Date.now();
        let checkout: Awaited<ReturnType<typeof openTempCheckout>>;
        try {
          checkout = await openTempCheckout(sourceCommit);
        } catch (e) {
          for (const x of group) reject(`${x.segment.key}：在 ${sourceCommit.slice(0, 12)} 上开不了临时检出（${(e as Error).message.split('\n')[0]}）；不认，照常过期`);
          continue;
        }
        const checkoutSec = (Date.now() - t0) / 1000;
        console.log(`== 旧检出 ${sourceCommit.slice(0, 12)}：${checkout.dir}（${checkoutSec.toFixed(1)} 秒）`);
        try {
          const candidates = new Map<string, SourceProof>();
          if (!o.freshSource) for (const x of group) {
            if (expectDifferentBytes(x)) continue;
            const proof = matchingProof(x.oldVersion.segStamp.reuse?.sourceProof, work, x.segment.key, x.source, x.frame);
            if (proof) candidates.set(x.segment.key, proof);
          }
          const current = candidates.size ? readSourceFingerprints(checkout.dir, work, [...candidates.keys()]) : null;
          const misses = group.filter((x) => {
            const proof = candidates.get(x.segment.key);
            if (!proof || current?.get(x.segment.key) !== x.source.fingerprint) return true;
            oldSides.set(x.segment.key, { png: new Map(), hashes: proof.hashes, reused: true, sec: (Date.now() - t0) / 1000 / group.length });
            return false;
          });
          if (misses.length < group.length) console.log(`== 旧检出完整指纹已核对，${group.length - misses.length} 段先比旧源帧摘要`);
          const canSample = misses.length > 1 && supportsSegmentSampling(checkout.dir);
          for (const [, batch] of groupBy(misses, (x) => canSample ? '按段抽样' : x.frame.join(','))) {
            const t1 = Date.now();
            const imageDir = path.join(imageRoot, String(batchIndex++));
            let result: Awaited<ReturnType<typeof renderOldFrames>>;
            try {
              const estimateBytes = batch.reduce((sum, x) => sum + x.frame.length, 0) * width * height;
              const hashesOnly = keptBytes + estimateBytes > oldPngBudget && !o.freshSource && !batch.some(expectDifferentBytes);
              const plan = canSample
                ? { sampleCount: o.sampleCount, expected: new Map(batch.map((x) => [x.segment.key, x.frame])) }
                : batch[0]!.frame;
              result = await renderOldFrames(checkout.dir, work, batch.map((x) => x.segment.key), plan, imageDir, hashesOnly);
            } catch (e) {
              for (const x of batch) reject(`${x.segment.key}：旧代码（${sourceCommit.slice(0, 12)}）出帧失败：${(e as Error).message.split('\n')[0]}；不认，照常过期`);
              continue;
            }
            const sec = (Date.now() - t1) / 1000 / batch.length + checkoutSec / group.length;
            for (const x of batch) {
              const r = result.get(x.segment.key)!;
              for (const file of r.png.values()) keptBytes += fs.statSync(file).size;
              if (r.fingerprint !== x.source.fingerprint) {
                reject(`${x.segment.key}：${sourceCommit.slice(0, 12)} 今天算出的指纹是 ${r.fingerprint.slice(0, 16)}，不是旧切片那份 ${x.source.fingerprint.slice(0, 16)}（数据、资产或环境变过），旧代码重出的不是切片的画面；不认，照常过期`);
                continue;
              }
              oldSides.set(x.segment.key, { png: r.png, hashes: r.hashes, sec });
            }
          }
        } finally {
          checkout.close();
        }
      }
      // 新那边：新代码打一次包，每段过一次渲染闸（静帧档），帧号、走法和旧那边一样（同页按帧号升序连出，切片参数、带字幕、声音开着）
      const ready = plans.filter((x) => oldSides.has(x.segment.key));
      if (ready.length) await backend.perResourcePackGroup(workRoot(), ready, (x) => x.segment.key, (group) =>
        backend.openSession(level, async (h) => {
          for (const x of group) {
            const segKey = x.segment.key;
            const oldSide = oldSides.get(segKey)!;
            const composition = findComposition(h, x.segment, allSegments);
            await waitSolveCacheWrites();
            const label = `认指纹:${work}/${segKey}:${level}`;
            const env = await withPagePlan(x.segment, { ...(h.meshCacheEnv ?? {}), ...segRenderEnv(segKey, x.新.items.terrain) }, x.artifacts.params, x.frame);
            const queueStartMs = Date.now();
            const frameCompares: FrameCompare[] = [];
            const expected = new Map(x.frame.map((f, i) => [f, oldSide.hashes[i]!]));
            // 只暂存摘要不同的新帧。最多保留两张压缩图，其余落盘，解码时始终一次只读一对。
            const toDecode: { frame: number; image: Buffer | string }[] = [];
            const comparePending = () => {
              const start = Date.now();
              for (const { frame, image } of toDecode) {
                const png = typeof image === 'string' ? fs.readFileSync(image) : image;
                frameCompares.push(comparePng(frame, png, fs.readFileSync(oldSide.png.get(frame)!), threshold));
                if (typeof image === 'string') fs.unlinkSync(image);
              }
              recordPhase(runRecord.stage, label, '比图', start, (Date.now() - start) / 1000);
            };
            let newSec = 0;
            await backend.passRenderGate(
              async () => {
                const t0 = Date.now();
                recordPhase(runRecord.stage, label, '等闸', queueStartMs, (t0 - queueStartMs) / 1000);
                const detail = new DetailCollector(label);
                await detail.pack(() =>
                  renderFramesSamePage({ ...h, params: x.artifacts.params }, composition, x.frame, {
                    withAudio: true,
                    env,
                    onFrame: (png, f) => {
                      if (f !== x.frame[frameCompares.length + toDecode.length]) throw new Error(`${segKey} 认指纹出帧顺序与计划不同`);
                      if (sha(png) === expected.get(f)) frameCompares.push({ frame: f, verdict: '一样' });
                      else if (oldSide.png.has(f) && toDecode.length < inlineDiffLimit) toDecode.push({ frame: f, image: png });
                      else {
                        const file = path.join(imageRoot, `新-${segKey}-${f}.png`);
                        fs.writeFileSync(file, png);
                        toDecode.push({ frame: f, image: file });
                      }
                      detail.frameDone(frameCompares.length + toDecode.length, Date.now(), f);
                    },
                  }, backend),
                );
                await recordMeasuredFrames(segKey, x.frame);
                newSec = (Date.now() - t0) / 1000;
                recordPhase(runRecord.stage, label, '出帧', t0, newSec);
                await detail.writeOut(runRecord.stage, { fingerprint: x.新.fingerprint.slice(0, 16) });
                // 只拿到摘要的批次必须等退出渲染闸后重开旧检出补图，不能持锁再领渲染票。
                if (toDecode.length && toDecode.every((d) => Buffer.isBuffer(d.image))) {
                  comparePending();
                  toDecode.length = 0;
                }
              },
              undefined,
              {},
              { kind: 'still', work, segment: segKey, level, frameCount: x.frame.length, frame: x.frame.join(',').slice(0, 60), purpose: '认指纹' },
            );
            if (expected.size !== x.frame.length || frameCompares.length + toDecode.length !== x.frame.length) {
              reject(`${segKey}：未按计划出齐 ${x.frame.length} 帧，不认`);
              continue;
            }
            if (toDecode.length && !oldSide.png.size) {
              // 不能以摘要不等来判像素有差。重新出同一串帧，连前面通过的源帧也核一遍，防旧环境漂移。
              const retryStart = Date.now();
              try {
                const checkout = await openTempCheckout(x.source.commit);
                try {
                  const originals = await renderOldFrames(checkout.dir, work, [segKey], x.frame, path.join(imageRoot, '补图-' + segKey));
                  const old = originals.get(segKey)!;
                  if (old.fingerprint !== x.source.fingerprint || x.frame.some((f, i) => old.hashes[i] !== expected.get(f)))
                    throw new Error('旧代码的指纹或源帧已变，请用 --fresh-source 重新实渲比较');
                  oldSide.png = old.png;
                  oldSide.sec += (Date.now() - retryStart) / 1000;
                } finally {
                  checkout.close();
                }
              } catch (e) {
                reject(`${segKey}：旧源帧复核失败：${(e as Error).message}，不认`);
                continue;
              }
            }
            if (toDecode.length) {
              await waitGate();
              comparePending();
              await waitGate.done();
            }
            for (const file of oldSide.png.values()) fs.rmSync(file, { force: true });
            const method = oldSide.reused && !toDecode.length ? '旧源帧摘要命中' : '旧代码出帧';
            const timeNote = `${method}约 ${oldSide.sec.toFixed(0)} 秒（含开检出摊到这段的），新代码 ${newSec.toFixed(0)} 秒`;
            const accepted = evaluateReuseFrames(frameCompares, { acceptWithinThreshold }).accepted;
            const sound = accepted ? ((await remixSound(x.artifacts, imageRoot, audioCache)) ?? undefined) : undefined;
            const outcome = applyReuseVerdict({
              segKey,
              frames: x.frame,
              frameCompares,
              oldVersion: x.oldVersion,
              artifacts: x.artifacts,
              sourceCommit: x.source.commit,
              sourceProofHit: !!oldSide.reused && !toDecode.length,
              sourceProof: sourceProof(work, segKey, x.source, x.frame, oldSide.hashes),
              commit,
              reason: o.reason,
              level,
              acceptWithinThreshold,
              timeNote,
              sound,
              work,
            });
            if (outcome.status !== 'accepted') {
              if (outcome.status === 'pending_confirm') withinThresholdPendingSegs.push(segKey);
              reject(outcome.message);
              continue;
            }
            acceptedCount++;
            if (outcome.evaluation.tier === '微差') microAcceptedCount++;
            else if (outcome.evaluation.tier === '阈值内') withinAcceptedCount++;
            runRecord.artifacts.push(segStampDir(segKey, x.新.fingerprint), outcome.master, outcome.sound);
            console.log(outcome.message);
          }
        }, runRecord, { preload: group.map((x) => x.segment.key) }),
      );
    } finally {
      audioCache.clear();
      fs.rmSync(imageRoot, { recursive: true, force: true });
      undoImageRoot();
    }
  }
  const acceptedDetail = [microAcceptedCount ? `微差自动放行 ${microAcceptedCount} 段` : '', withinAcceptedCount ? `阈值内确认放行 ${withinAcceptedCount} 段` : ''].filter(Boolean).join('、');
  if (o.viewOnly) console.log(`\n--dry-run：${plans.length} 段能比，没出帧、没登记${notAcceptedCount ? `；${notAcceptedCount} 段认不了` : ''}`);
  else console.log(`\n${segments.length} 段：认了 ${acceptedCount} 段${acceptedDetail ? `（含 ${acceptedDetail}）` : ''}${notAcceptedCount ? `，${notAcceptedCount} 段没认（照常过期）` : ''}${alreadyFreshCount ? `，${alreadyFreshCount} 段本来不过期` : ''}`);
  if (!o.viewOnly && withinThresholdPendingSegs.length) {
    console.log(`其中 ${withinThresholdPendingSegs.length} 段在块差阈值内待确认（${withinThresholdPendingSegs.join('、')}）：复查静帧无误后加 --accept-within-threshold 可批量认下`);
  }
  if (!o.viewOnly && acceptedCount) console.log('认了的段没真渲过：没抽到的帧没比。要补整段比对：anim --low-priority film <段> --rerender（同指纹重渲，段签自查会比签名和声音）');
  return notAcceptedCount ? 1 : 0;
}, { kind: 'reuse' }, (o.backend ?? realBackend).passShortGate);

/** 按键分组，组和组内保持原顺序 */
const groupBy = <T>(xs: readonly T[], key: (x: T) => string) => {
  const m = new Map<string, T[]>();
  for (const x of xs) m.set(key(x), [...(m.get(key(x)) ?? []), x]);
  return m;
};

export const fingerprintCommands: Record<string, Command> = {
  reuse: {
    usage: 'reuse <选择器…> --reason <…> [--sample <n>] [--fresh-source] [--accept-within-threshold] [--dry-run]',
    note: `过期的段抽 n 帧（默认 ${DEFAULT_SAMPLE_COUNT}，含首尾；按输出帧），新代码实渲。旧代码在临时检出里重出同批无损 PNG。上次有旧源帧摘要、环境和帧序相同且旧检出复算完整指纹一致时先比摘要，任一不同就重出整批旧帧。--fresh-source 对本次要比的过期段强制重出旧帧。按四档判定：档 1（一样/像素同）和档 2（微差：逐像素最大差 ≤${MICRO_DIFF_MAX} 级且块平均差在 verify/阈值.toml「容差内」）自动放行并把差值记进段签；档 3（块差阈值内：超 ${MICRO_DIFF_MAX} 级但块平均差未判「变了」）默认不登记并给出最差帧差值与 anim still --vs 复查命令，确认后加 --accept-within-threshold 批量放行；档 4（块平均差判「变了」或解码出错）任何参数下一律拒认。找不到旧提交、提交不在仓库、旧代码出帧失败或算出的指纹不是旧切片那份，都不认、照常过期。认下的段声音照现在的代码重混，不沿用旧声音；画面自己挂音轨、混不了的，声音的输入变了就不认。只改了声音的段不用走这里，anim film 自己会沿用画面。只认视频档。--dry-run 只列要比什么、旧帧用哪个提交出`,
    跑: async (args, runRecord) => {
      const p = parseArgs(args, { value: ['--reason', '--sample'], toggles: ['--dry-run', '--fresh-source', '--accept-within-threshold'] });
      if (!p.位置.length) throw new UsageError('要给选择器（段键、段名、编号、场键、章）');
      const reason = p.value['--reason']?.trim();
      if (!reason) throw new UsageError('要写 --reason（为什么认为画面没变，比如「three 0.186.1 → 0.186.2」「搬函数」），记进段签');
      const sampleCount = p.value['--sample'] === undefined ? DEFAULT_SAMPLE_COUNT : Number(p.value['--sample']);
      if (!Number.isInteger(sampleCount) || sampleCount < 2) throw new UsageError('--sample 要是不小于 2 的整数（含首、尾帧）');
      const cues = await runCuesBeforeRender();
      const segments = await selectSegs(p.位置);
      checkSelectedSegCues(cues, segments);
      return runFingerprintAccept(segments, {
        reason,
        sampleCount,
        viewOnly: p.toggles.has('--dry-run'),
        freshSource: p.toggles.has('--fresh-source'),
        acceptWithinThreshold: p.toggles.has('--accept-within-threshold'),
        runRecord,
      });
    },
  },
  stale: {
    usage: 'stale [<选择器…>] [--level 视频|预览] [--verbose] [--strict]',
    note: '列出各段指纹和切片是否最新（和 anim film 同一套指纹），过期的说明哪项输入变了、预计重渲多久；没给选择器、也没用 --work 或在作品目录里跑时列全部作品（anim.local.toml 的 work 不算指定）；--strict 有过期段时退出码 1',
    跑: async (args) => {
      const p = parseArgs(args, { value: ['--level'], toggles: ['--verbose', '--strict'] });
      const level = parseLevel(p.value['--level']);
      const verbose = p.toggles.has('--verbose');
      // 没给选择器也没指定作品：各部作品挨个列（0004）
      const works = p.位置.length ? null : allWorksIfUnspecified();
      const estimateTiming = timingEstimator();
      const totals = works
        ? await runEachWork(works, async (w) => {
            console.log(`\n=== 作品 ${w}`);
            return listStale(await loadAllSegments(), level, verbose, estimateTiming);
          })
        : [await listStale(p.位置.length ? await selectSegs(p.位置) : await loadAllSegments(), level, verbose, estimateTiming)];
      if (works) console.log(`\n${works.length} 部作品共 ${totals.reduce((a, t) => a + t.segCount, 0)} 段，过期 ${totals.reduce((a, t) => a + t.staleCount, 0)} 段（${works.map((w, i) => `${w} ${totals[i]!.staleCount}`).join('、')}）`);
      return p.toggles.has('--strict') && totals.some((t) => t.staleCount) ? 1 : 0;
    },
  },
};

/** anim stale 列一部作品的这些段，返回段数和过期（✗）段数 */
const listStale = async (segments: SegInfo[], level: RenderLevel, verbose: boolean, estimateTiming: ReturnType<typeof timingEstimator>) => {
  let staleCount = 0;
  let masterMissingCount = 0;
  let soundOnlyCount = 0;
  let estimatedSec = 0;
  let noRecordCount = 0;
  const addEstimate = (segKey: string) => {
    const rawEstimate = estimateTiming(renderLabel(segKey, level));
    if (rawEstimate === null) noRecordCount++;
    else estimatedSec += rawEstimate;
    return rawEstimate;
  };
  const outputs = await segmentProducts(await loadAllSegments(), segments, level);
  for (const r of outputs) {
    const s = r.segment;
    const fp = r.pictureFingerprint;
    const hasOutput = fs.existsSync(r.画面) && fs.existsSync(r.sound);
    const segStamp = readSegStamp(s.key, fp.fingerprint);
    const wasRendered = hasOutput || !!segStamp || fs.existsSync(fingerprintFile(s.key, fp.fingerprint));
    const rowLabel = `${(s.serial ?? '').padEnd(5)} ${s.key}  ${fp.fingerprint.slice(0, 16)}`;
    const reuseTierTag = segStamp?.reuse?.tier === '微差' || segStamp?.reuse?.tier === '阈值内' ? `·${segStamp.reuse.tier}` : '';
    const reuseHow = segStamp?.reuse && !segStamp.reuse.frame.length ? '只改了声音，画面没重渲' : `认指纹${reuseTierTag}，没真渲过`;
    if (hasOutput) rememberPictureKey(fp);
    if (hasOutput) console.log(`✓ ${rowLabel}${segStamp?.reuse ? `  沿用 ${segStamp.reuse.reusedFrom.slice(0, 16)}（${reuseHow}）` : ''}${segStampComplete(segStamp) ? '' : '  缺段签（verify、认指纹 用到时自动补）'}`);
    else if (wasRendered) {
      masterMissingCount++;
      const estimatedSec = addEstimate(s.key);
      console.log(`◐ ${rowLabel}  渲过，切片不在${estimatedSec === null ? '' : `（要用时重渲约 ${Math.round(estimatedSec)} 秒）`}`);
    } else console.log(`✗ ${rowLabel}  过期`);
    if (verbose) console.log(JSON.stringify(fp.items, null, 2).replace(/^/gm, '    '));
    if (wasRendered) continue;
    staleCount++;
    if (soundOnlyChange(r)) {
      soundOnlyCount++;
      console.log(`    只改了声音：anim film 会沿用 ${samePictureRecords(s.key, fp)[0]!.fingerprint.slice(0, 16)} 的画面、重混声音，不重渲`);
    } else addEstimate(s.key);
    // 和同一档最近渲过的那份比；没有同档的（CRF1 时代的、别的输出帧率的）退到同一级别最近的画面记录
    const history = fingerprintHistory(s.key);
    const sameTierEntry = history.find((h) => sameTier(h, fp));
    const prevRecord = sameTierEntry ?? history.find((h) => isPictureRecord(h) && stableJson((h.items?.renderSettings?.inputProps as { level?: unknown } | undefined)?.level) === stableJson(level));
    if (!prevRecord) console.log('    没渲过');
    else {
      if (!sameTierEntry) console.log(`    同一档没渲过，和别的档的 ${prevRecord.fingerprint.slice(0, 16)} 比`);
      for (const d of fingerprintDiff(prevRecord, fp).slice(0, 20)) console.log(`    ${d}`);
    }
  }
  const toRender = staleCount - soundOnlyCount + masterMissingCount;
  console.log(
    `\n${segments.length} 段，过期 ${staleCount} 段${soundOnlyCount ? `（${soundOnlyCount} 段只改了声音，不用重渲）` : ''}${masterMissingCount ? `，渲过但切片不在 ${masterMissingCount} 段` : ''}` +
      `${toRender > noRecordCount ? `；按耗时表预计重渲约 ${Math.round(estimatedSec)} 秒` : ''}${noRecordCount ? `；${noRecordCount} 段耗时表里没有记录` : ''}`,
  );
  return { segCount: segments.length, staleCount };
};
