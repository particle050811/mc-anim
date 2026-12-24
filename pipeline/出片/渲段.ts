// 渲段：唯一的出片路（用户 11-06「要改 改成直接出带字幕的成片」「那个 render 不用了 可以直接删了吧」，决策/0014）。
// 每段渲出来就是成片的一截（段产物.ts）：画面按成片参数直接压成 <指纹>.mp4；声音 <指纹>.wav 和画面同一遍出（separateAudioTo，决策/0015）；成片只接不重压（拼成片.ts）。
// 指纹对得上就不渲（✓ 已是最新）；只改了声音的沿用旧画面、重混声音（♪，验收/沿用画面.ts，2026-12-23）。要渲的每段排队过一次渲染闸（任务种 render，耗时表标签 render:<作品>/<段>:<级别>），闸里依次：
//   画面、声音同一遍出（Remotion 直出，同段开几页按空闲内存定，渲/页数.ts；核帧数 = 输出窗帧数）→ 从这两份派生段签（验收/段签.ts，verify 的签名、首尾小图、声音.flac）→ 删同段同级别的旧产物（缓存/钉.ts）。
// 删旧只在主检出做（worktree 渲的是没合并的改动，「旧」很可能还是 main 的当前指纹）；命中「已是最新」的也清一遍（worktree 里渲的合进来后第一次出片走这里）。
// 段目录下 本机地形.txt 写的区段包本机没有就跳过这段（用户 10-31 定，不让一条批量渲染死在核对段上）。
// 打包、浏览器、Remotion、闸、材质包分组都经 opts.backend（渲/后端.ts，默认真的；渲段.test.ts 换假的）。
import fs from 'node:fs';
import path from 'node:path';
import type { RenderLevel } from '../../engine/段/设置值.ts';
import { masterDir } from '../环境/作品数据.ts';
import { commitStatus } from '../环境/路径.ts';
import { dataRoot } from '../环境/配置.ts';
import { workName, workRoot } from '../环境/作品.ts';
import type { SegInfo } from '../清单/清单.ts';
import { fillBytesAndReport } from '../分发/随仓库.ts';
import { registerTempFile, withShortGate } from '../闸/闸.ts';
import { recordTiming, timingEstimator, type RunRecord } from '../运行记录/记录.ts';
import { recordPhase, measureStage } from '../运行记录/阶段.ts';
import type { DetailCollector } from '../运行记录/渲染明细.ts';
import { deleteOld, hasOldToDelete } from '../缓存/钉.ts';
import { deriveSegStamp } from '../验收/段签.ts';
import { driftHint } from '../验收/取段签.ts';
import { adoptSamePicture, soundOnlyChange } from '../验收/沿用画面.ts';
import { segRenderEnv } from '../渲/地形注入.ts';
import { withPagePlan, wholeSegFrames } from '../渲/加载计划.ts';
import { startWholeMeasure, recordMeasuredFrames } from '../渲/地形用量.ts';
import { waitSolveCacheWrites } from '../渲/求解缓存收集.ts';
import { writeFingerprint, markUsed, rememberPictureKey } from '../渲/母版.ts';
import { realBackend, type RenderBackend } from '../渲/后端.ts';
import { findComposition, renderLabel, missingLocalTerrain, measureRender } from '../渲/渲.ts';
import { segmentProducts, type SegArtifact } from '../渲/段产物.ts';
import { AudioDecodeCache } from '../渲/离线混音.ts';
import { PagePlanner } from '../渲/页数.ts';
import { renderSegmentMedia } from '../渲/出媒体.ts';
import { videoInfo } from '../渲/探测.ts';

export { segmentProducts, type SegArtifact } from '../渲/段产物.ts';

/** 这段的当前画面、声音指纹（删旧时都不算旧） */
const currentFingerprints = (r: SegArtifact) => [r.pictureFingerprint.fingerprint, r.soundFingerprint.fingerprint];

/** 先写临时名、成了再改名；先记「刚用过」再改名：别的进程的删旧在闸外，只靠它挡着 */
const writeTo = async (file: string, segKey: string, fingerprint: string, renderFn: (tmp: string) => Promise<unknown>) => {
  const tmp = file.replace(/(\.\w+)$/, `.渲染中-${process.pid}$1`);
  const undo = registerTempFile(tmp);
  fs.mkdirSync(path.dirname(tmp), { recursive: true });
  try {
    await renderFn(tmp);
    markUsed(masterDir(segKey), fingerprint);
    fs.renameSync(tmp, file);
  } finally {
    fs.rmSync(tmp, { force: true });
    undo();
  }
};

/** 只改了声音的段：沿用画面一样的旧切片、重混声音，一两秒一段。返回做成的，没做成的留给后面照常渲 */
const adoptSoundOnly = (segments: readonly SegArtifact[], runRecord: RunRecord, backend: RenderBackend): Promise<Set<SegArtifact>> => withShortGate(async (waitGate) => {
  const done = new Set<SegArtifact>();
  await backend.perResourcePackGroup(workRoot(), segments, (r) => r.segment.key, async (group) => {
    const cache = new AudioDecodeCache();
    try {
      for (const r of group) {
        try {
          const adopted = await adoptSamePicture(r, { waitGate, cache });
          if (!adopted) continue;
          console.log(`♪ ${r.segment.key}：画面和 ${adopted.from.slice(0, 16)} 一样，沿用它的切片，${adopted.soundChanged ? '只重混了声音' : '声音重混出来也一样'}（${adopted.sec.toFixed(1)} 秒，没重渲）`);
          runRecord.artifacts.push(r.画面, r.sound);
          done.add(r);
        } catch (e) {
          runRecord.log('警告', `${r.segment.key} 只改了声音，但沿用旧画面没做成（${(e as Error).message.split('\n')[0]}），照常重渲`);
        }
      }
    } finally {
      cache.clear();
    }
  });
  return done;
}, { kind: 'film' }, backend.passShortGate);

/** 低优先批量渲染默认按 2×核数（与 告警.ts 整机过载线一致）守段间准入；显式传 --load-limit 0 可关、>0 可覆盖 */
const resolveFilmLoadLimit = (explicit?: number) => explicit ?? (process.env.ANIM_PRIORITY === 'low' ? 2 : 0);

/**
 * 缺的（或 重渲）就渲；返回各段产物（本机没有区段包、跳过的段不在里面）。全部 = 整部作品的段（排字幕、算全片位置）；pages 写死同段页数，null 是明写 auto，不给照配置
 */
export const renderSegments = async (allSegments: readonly SegInfo[], selected: readonly SegInfo[], level: RenderLevel, opts: { rerender?: boolean; loadLimit?: number; pages?: number | null; runRecord: RunRecord; backend?: RenderBackend }): Promise<SegArtifact[]> => {
  const backend = opts.backend ?? realBackend;
  const segments = selected.filter((s) => {
    const pack = missingLocalTerrain(s);
    if (pack) console.log(`跳过 ${s.key}：本机没有区段包 ${pack}（anim world bake 烘出来才能渲）`);
    return !pack;
  });
  const totalLabel = `批:${workName()}:${level}`;
  // 先补字节再算指纹：空数据根时指纹的「缺字节」项要按补完的算，不然产物落在错的指纹下、下次认不出
  await measureStage(opts.runRecord.stage, totalLabel, '准备', async () => fillBytesAndReport(workRoot(), dataRoot()));
  const outputs = await measureStage(opts.runRecord.stage, totalLabel, '算指纹', () => segmentProducts(allSegments, segments, level));
  const missing = (r: SegArtifact) => !fs.existsSync(r.画面) || !fs.existsSync(r.sound);
  const soundOnly = opts.rerender ? [] : outputs.filter((r) => missing(r) && soundOnlyChange(r));
  const adopted = soundOnly.length ? await measureStage(opts.runRecord.stage, totalLabel, '重混声音', () => adoptSoundOnly(soundOnly, opts.runRecord, backend)) : null;
  const toRender = outputs.filter((r) => opts.rerender || missing(r));
  const cachedOutputs = outputs.filter((r) => !toRender.includes(r));
  for (const r of cachedOutputs) {
    if (!adopted?.has(r)) console.log(`✓ ${r.segment.key}：已是最新（画面 ${r.pictureFingerprint.fingerprint.slice(0, 16)}、声音 ${r.soundFingerprint.fingerprint.slice(0, 16)}）`);
    for (const fp of new Set(currentFingerprints(r))) markUsed(masterDir(r.segment.key), fp);
    rememberPictureKey(r.pictureFingerprint);
  }
  // 命中的也清旧；有要删的才过闸
  const toClean = cachedOutputs.filter((r) => hasOldToDelete('母版', r.segment.key, level, currentFingerprints(r)));
  if (toClean.length) await measureStage(opts.runRecord.stage, totalLabel, '清旧', () => backend.passRenderGate(async () => {
    for (const r of toClean) deleteOld('母版', r.segment.key, level, currentFingerprints(r), { runRecord: opts.runRecord });
  }, undefined, {}, { kind: '清命中的旧', noRender: true }));
  if (!toRender.length) return outputs;

  const estimateTiming = timingEstimator();
  const estimates = toRender.map((r) => estimateTiming(renderLabel(r.segment.key, level)));
  const knownEstimates = estimates.filter((x): x is number => x !== null);
  console.log(
    `== 要渲 ${toRender.length} 段：${toRender.map((r) => r.segment.key).join('、')}` +
      (knownEstimates.length ? `；按耗时表预计约 ${Math.round(knownEstimates.reduce((a, b) => a + b, 0))} 秒${knownEstimates.length < toRender.length ? `（另 ${toRender.length - knownEstimates.length} 段没有记录）` : ''}` : '；耗时表里还没有这些段的记录'),
  );
  const planner = new PagePlanner({ pages: opts.pages, say: (text) => opts.runRecord.log('警告', text) });
  // 材质包按段选的一组一个打包（资产锁.ts）；不按段选的只有一组
  await backend.perResourcePackGroup(workRoot(), toRender, (r) => r.segment.key, (group) => backend.openSession(level, async (h) => {
    const audioCache = new AudioDecodeCache();
    try {
    for (const r of group) {
      const segKey = r.segment.key;
      const composition = findComposition(h, r.segment, allSegments);
      const label = renderLabel(segKey, level);
      await measureStage(opts.runRecord.stage, label, '等求解缓存', waitSolveCacheWrites);
      const env = await withPagePlan(r.segment, { ...(h.meshCacheEnv ?? {}), ...segRenderEnv(segKey, r.pictureFingerprint.items.terrain) }, r.params, wholeSegFrames(composition.durationInFrames));
      const queueStartMs = Date.now();
      const loadLimit = resolveFilmLoadLimit(opts.loadLimit);
      const detail = await backend.passRenderGate(async () => {
        const t0 = Date.now();
        recordPhase(opts.runRecord.stage, label, '等闸', queueStartMs, (t0 - queueStartMs) / 1000);
        let code = 1;
        const holder: { detail?: DetailCollector } = {};
        try {
          // 声音和画面同一遍出：缺哪样都整遍重渲，wav 先写临时名，画面成了再改名
          if (opts.rerender || !fs.existsSync(r.画面) || !fs.existsSync(r.sound)) {
            const pages = await planner.start(label, level);
            console.log(`== 渲 ${segKey} 画面、声音，${pages.note}`);
            const p = r.params;
            startWholeMeasure(segKey, r.pictureFingerprint.fingerprint);
            const soundTempFile = r.sound.replace(/(\.\w+)$/, `.渲染中-${process.pid}$1`);
            const cleanupSound = registerTempFile(soundTempFile);
            try {
              await writeTo(r.画面, segKey, r.pictureFingerprint.fingerprint, async (tmp) => {
                const { result: detailResult } = await renderSegmentMedia({
                  segment: r.segment,
                  workDir: workRoot(),
                  serveUrl: h.serveUrl,
                  composition,
                  browser: h.browser,
                  params: p,
                  pages: pages.allowance,
                  envVariables: env,
                  outputLocation: tmp,
                  audioLocation: soundTempFile,
                  audioFrameRange: [0, r.outputFrames - 1],
                  separateAudioFallback: true,
                  audioCache,
                  runRender: (options) => measureRender(label, opts.runRecord.stage, t0, (hooks) => backend.renderMedia({ ...options, ...hooks })),
                });
                detailResult.pages = { opened: pages.opened, left: pages.allowance.limit };
                holder.detail = detailResult;
                const frameCountStartMs = Date.now();
                const frameCount = videoInfo(tmp).frameCount;
                recordPhase(opts.runRecord.stage, label, '查帧数', frameCountStartMs, (Date.now() - frameCountStartMs) / 1000);
                if (frameCount !== r.outputFrames) throw new Error(`${segKey} 渲出来 ${frameCount} 帧，按全片位置应该是 ${r.outputFrames} 帧`);
                fs.renameSync(soundTempFile, r.sound);
              });
            } finally {
              pages.stop();
              fs.rmSync(soundTempFile, { force: true });
              cleanupSound();
            }
            writeFingerprint(r.pictureFingerprint, undefined, commitStatus());
            await recordMeasuredFrames(segKey, Array.from({ length: r.outputFrames }, (_, i) => i));
          }
          code = 0;
          holder.detail?.stopTimer();
        } finally {
          const elapsedSec = (Date.now() - t0) / 1000;
          recordTiming(label, t0, elapsedSec, code, `anim film ${segKey}`);
          if (code === 0) console.log(`   ${segKey}：${elapsedSec.toFixed(0)} 秒 → ${r.画面}、${path.basename(r.sound)}`);
        }
        deleteOld('母版', segKey, level, currentFingerprints(r), { runRecord: opts.runRecord });
        return holder.detail;
      }, undefined, {}, { kind: 'render', work: workName(), segment: segKey, level: level, frameCount: r.outputFrames, itemCount: toRender.length, canYield: toRender.length > 1, ...(loadLimit > 0 ? { needsLoad: true, loadLimit } : {}), purpose: process.env.ANIM_PURPOSE ?? '产出' });
      // 段签派生（只读已落盘切片与 wav、只写段签目录）放在渲染闸外跑，尽早释放渲染闸给同机等待的任务
      const segStampStartMs = Date.now();
      const segStamp = await deriveSegStamp(r, { derive: '渲染', 计时: { 收: opts.runRecord.stage, label: label } });
      if (segStamp.自查?.verdict === '漂移') opts.runRecord.log('警告', driftHint(segKey, segStamp.自查));
      recordPhase(opts.runRecord.stage, label, '段签', segStampStartMs, (Date.now() - segStampStartMs) / 1000);
      await detail?.writeOut(opts.runRecord.stage, { fingerprint: r.pictureFingerprint.fingerprint.slice(0, 16) });
      opts.runRecord.artifacts.push(r.画面, r.sound);
    }
    } finally {
      audioCache.clear();
    }
  }, opts.runRecord, { preload: group.map((r) => r.segment.key) }));
  return outputs;
};
