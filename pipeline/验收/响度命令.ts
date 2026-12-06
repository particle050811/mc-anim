// anim verify loudness <成片|段…> [--out <目录>]：逐段量响度，替代古城三版复看的 量.py（agent-context references/stress-rotation-comic/古城三版-1204交接/工具/）。
// 成片旁边有 anim film 的 manifest.json 就按里面的段（拼接表、剪辑表的逐截表都记在 segment 里；中间空着的是黑场）一截一行，没有就整片一行；给段就量这段现在指纹的切片声音。
// 每截：积分响度、真峰值（各截单独量，atrim 按样本截，同 量.py）；最响、最静处和真峰在哪（整片一遍 ebur128 的逐 100 毫秒块，窗整个落在这一截里的才算）；
// 长静（瞬时响度 < −50 LUFS 连着 0.3 秒以上，门槛照 量.py）。量法只用 资产/音频量.ts 的 measureEbur128 一份。量 5 kHz 以上的高频比（量.py 也有）没搬。
// 报告默认出到 <数据根>/run/草稿/<UTC>-工作-响度/：响度.md、响度.json。只量不判，退出码 0。
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs, UsageError } from '../cli/参数.ts';
import { draftRoot } from '../环境/配置.ts';
import { sweepDraftsOnce } from '../环境/草稿.ts';
import { commitStatus } from '../环境/路径.ts';
import { loadAllSegments, selectSegs } from '../清单/清单.ts';
import { measureEbur128, type Ebur128Block } from '../资产/音频量.ts';
import { segmentProducts } from '../渲/段产物.ts';
import { hasAudioTrack, probeDurationSec, videoInfo } from '../渲/探测.ts';
import { utcMonthDayTime } from '../运行记录/记录.ts';
import { probeFps, readFilmManifest, segFrameFromManifest } from './对比配对.ts';

export const loudnessUsage = 'verify loudness <成片|段…> [--out <目录>]';

/** 长静：瞬时响度低于它（LUFS）、连着这么多个 100 毫秒块（0.3 秒）以上，照 量.py */
export const silenceLufs = -50;
const silenceBlocks = 3;
/** ebur128 的瞬时窗 0.4 秒、块 0.1 秒：开头 0.3 秒窗没满，M 是 -120.7，不算（量.py 把它报成了片头 0.00–0.30 的长静） */
const momentaryWindowSec = 0.4;
const blockSec = 0.1;
const eps = 1e-3;
const audioOrVideo = new Set(['.mp4', '.mov', '.mkv', '.webm', '.wav', '.flac', '.m4a', '.aac', '.ogg', '.mp3']);

/** 量的一截：文件里 [startSec, endSec)；segKey、段内帧定得出的给，segStartSec 是这一截开头在段内第几秒 */
export type LoudnessPiece = { label: string; kind: '段' | '黑场' | '整条'; segKey: string | null; segFrames: [number, number] | null; segStartSec: number | null; startSec: number; endSec: number };
export type PieceLoudness = LoudnessPiece & {
  lufs: number | null;
  truePeak: number | null;
  truePeakAt: number | null;
  loudest: { lufs: number; at: number } | null;
  quietest: { lufs: number; at: number } | null;
};
export type Silence = { startSec: number; endSec: number; minLufs: number };

/** 成片按 manifest 切成截：段一截一行，段之间、片尾空着的帧是黑场 */
export const piecesFromManifest = (m: NonNullable<ReturnType<typeof readFilmManifest>> & { fps?: number; totalFrameCount?: number }, frameCount: number, fps: number): LoudnessPiece[] => {
  const segs = [...(m.segment ?? [])].sort((a, b) => a.filmStartFrame - b.filmStartFrame);
  const pieces: LoudnessPiece[] = [];
  const gap = (from: number, to: number) => to > from && pieces.push({ label: '黑场', kind: '黑场', segKey: null, segFrames: null, segStartSec: null, startSec: from / fps, endSec: to / fps });
  let at = 0;
  for (const s of segs) {
    gap(at, s.filmStartFrame);
    const a = segFrameFromManifest(m, s.filmStartFrame), b = segFrameFromManifest(m, s.filmStartFrame + s.frameCount - 1);
    pieces.push({ label: s.key + (s.freeze ? '（定格）' : ''), kind: '段', segKey: s.key, segFrames: a && b ? [a.frame, b.frame] : null, segStartSec: a ? a.frame / fps : null, startSec: s.filmStartFrame / fps, endSec: (s.filmStartFrame + s.frameCount) / fps });
    at = s.filmStartFrame + s.frameCount;
  }
  gap(at, m.totalFrameCount ?? frameCount);
  return pieces;
};

/** 瞬时窗（结束在 t、向前 0.4 秒）整个落在 [a, b) 里的块 */
const windowInside = (blk: Ebur128Block, a: number, b: number) => blk.t - momentaryWindowSec >= a - eps && blk.t <= b + eps && blk.t >= momentaryWindowSec - eps;
const blockInside = (blk: Ebur128Block, a: number, b: number) => blk.t - blockSec >= a - eps && blk.t <= b + eps;

/** 一截的最响、最静（瞬时 M，时刻取窗的中点）和真峰在哪一块（块的中点） */
export const pieceExtremes = (blocks: readonly Ebur128Block[], a: number, b: number) => {
  const inWin = blocks.filter((x) => windowInside(x, a, b));
  const pick = (better: (x: Ebur128Block, y: Ebur128Block) => boolean) => (inWin.length ? inWin.reduce((p, x) => (better(x, p) ? x : p)) : null);
  const hi = pick((x, y) => x.momentary > y.momentary), lo = pick((x, y) => x.momentary < y.momentary);
  const peaks = blocks.filter((x) => x.framePeak !== undefined && blockInside(x, a, b));
  const pk = peaks.length ? peaks.reduce((p, x) => (x.framePeak! > p.framePeak! ? x : p)) : null;
  return {
    loudest: hi && { lufs: hi.momentary, at: hi.t - momentaryWindowSec / 2 },
    quietest: lo && { lufs: lo.momentary, at: lo.t - momentaryWindowSec / 2 },
    truePeakAt: pk ? pk.t - blockSec / 2 : null,
  };
};

/** 长静：瞬时 M 连着 silenceBlocks 块以上低于 silenceLufs；起止是真静的那段音频（第一块的窗起点到最后一块的末尾） */
export const findSilences = (blocks: readonly Ebur128Block[]): Silence[] => {
  const out: Silence[] = [];
  let run: Ebur128Block[] = [];
  const flush = () => {
    if (run.length >= silenceBlocks) out.push({ startSec: Math.max(0, run[0]!.t - momentaryWindowSec), endSec: run.at(-1)!.t, minLufs: Math.min(...run.map((x) => x.momentary)) });
    run = [];
  };
  for (const x of blocks) {
    if (x.t < momentaryWindowSec - eps) continue;
    if (x.momentary < silenceLufs) run.push(x);
    else flush();
  }
  flush();
  return out;
};

const finite = (v: number | undefined) => (v === undefined || !Number.isFinite(v) ? null : v);

/** 量一条文件的这些截：整条一遍出逐块，每截再单独量积分响度和真峰 */
const measureFile = (file: string, pieces: LoudnessPiece[]) => {
  const whole = measureEbur128(file, { peak: 'true', blocks: true, lowPriority: true });
  const blocks = whole.blocks ?? [];
  const rows: PieceLoudness[] = pieces.map((p) => {
    const one = p.kind === '整条' ? whole : measureEbur128(file, { peak: 'true', range: { startSec: p.startSec, endSec: p.endSec }, lowPriority: true });
    // 不到一个门限块（0.4 秒）或太轻，ebur128 的积分响度报 -70（绝对门限）：不算数
    const lufs = finite(one.lufs);
    return { ...p, lufs: lufs === null || lufs <= -70 ? null : lufs, truePeak: finite(one.peak), ...pieceExtremes(blocks, p.startSec, p.endSec) };
  });
  return { lufs: finite(whole.lufs), truePeak: finite(whole.peak), rows, silences: findSilences(blocks) };
};

const fmt = (v: number | null | undefined, digits = 1) => (v === null || v === undefined ? '—' : v <= -120 ? '静音' : v.toFixed(digits));
const fmtAt = (at: number | null | undefined, p: LoudnessPiece) => (at === null || at === undefined ? '' : `${at.toFixed(2)}${p.kind === '段' && p.segStartSec !== null ? `（段内 ${(at - p.startSec + p.segStartSec).toFixed(2)}）` : ''}`);

/** 一条文件的报告段落 */
export const loudnessSection = (title: string, r: ReturnType<typeof measureFile>, note: string | null): string[] => {
  const lines = [`## ${title}`, '', `- 整条：积分 ${fmt(r.lufs)} LUFS，真峰 ${fmt(r.truePeak)} dBTP${note ? `（${note}）` : ''}。`, ''];
  lines.push('| # | 截 | 段内帧 | 秒 | 积分 LUFS | 真峰 dBTP | 真峰在（秒） | 最响 LUFS | 在（秒） | 最静 LUFS | 在（秒） |', '|---|---|---|---|---|---|---|---|---|---|---|');
  r.rows.forEach((p, i) => {
    lines.push(`| ${i + 1} | ${p.label} | ${p.segFrames ? `${p.segFrames[0]}–${p.segFrames[1]}` : ''} | ${p.startSec.toFixed(2)}–${p.endSec.toFixed(2)} | ${fmt(p.lufs)} | ${fmt(p.truePeak)} | ${fmtAt(p.truePeakAt, p)} | ${fmt(p.loudest?.lufs)} | ${fmtAt(p.loudest?.at, p)} | ${fmt(p.quietest?.lufs)} | ${fmtAt(p.quietest?.at, p)} |`);
  });
  lines.push('');
  if (r.silences.length) {
    lines.push(`长静（瞬时响度 < ${silenceLufs} LUFS 连着 0.3 秒以上；起止是静下来的那段音频）：`, '');
    for (const s of r.silences) {
      const hit = r.rows.filter((p) => p.startSec < s.endSec && s.startSec < p.endSec).map((p) => p.label);
      lines.push(`- ${s.startSec.toFixed(2)}–${s.endSec.toFixed(2)} 秒（${(s.endSec - s.startSec).toFixed(2)} 秒，最低 ${fmt(s.minLufs)}）${hit.length ? `：${[...new Set(hit)].join('、')}` : ''}`);
    }
  } else lines.push('没有长静。');
  lines.push('');
  return lines;
};

export const runLoudnessAudit = async (args: string[]) => {
  const p = parseArgs(args, { value: ['--out'] });
  if (!p.位置.length) throw new UsageError(`要 anim ${loudnessUsage}`);
  const targets: { title: string; file: string; pieces: LoudnessPiece[]; note: string | null }[] = [];
  const first = p.位置[0]!;
  if (p.位置.length === 1 && audioOrVideo.has(path.extname(first).toLowerCase())) {
    const file = path.resolve(first);
    if (!fs.existsSync(file)) throw new UsageError(`没有 ${file} 这个文件`);
    if (!hasAudioTrack(file)) throw new UsageError(`${path.basename(file)} 没有音轨（切片的声音在旁边同名 .wav，或者给段键）`);
    const manifest = readFilmManifest(file) as (ReturnType<typeof readFilmManifest> & { fps?: number; totalFrameCount?: number; loudness?: { filmLufs?: number; truePeakDbtp?: number } }) | null;
    const isVideo = ['.mp4', '.mov', '.mkv', '.webm'].includes(path.extname(file).toLowerCase());
    const probe = isVideo ? videoInfo(file) : null;
    const fps = manifest?.fps ?? (isVideo ? probeFps(file) : 60);
    const duration = probeDurationSec(file);
    const pieces = manifest && probe ? piecesFromManifest(manifest, probe.frameCount, fps) : [{ label: path.basename(file), kind: '整条' as const, segKey: null, segFrames: null, segStartSec: null, startSec: 0, endSec: duration }];
    const note = manifest?.loudness ? `manifest 记的 ${manifest.loudness.filmLufs ?? '?'} LUFS、${manifest.loudness.truePeakDbtp ?? '?'} dBTP` : manifest ? null : '旁边没有 anim film 的 manifest.json，不分段';
    targets.push({ title: path.basename(file), file, pieces, note });
  } else {
    if (p.位置.some((x) => audioOrVideo.has(path.extname(x).toLowerCase()))) throw new UsageError('成片一次只量一条，不和段混着给');
    const segments = await selectSegs(p.位置);
    const products = await segmentProducts(await loadAllSegments(), segments, '视频');
    const missing = products.filter((r) => !fs.existsSync(r.sound));
    if (missing.length) throw new UsageError(`这些段没有现在指纹的切片声音（不渲，先 anim film 出切片，或给成片）：${missing.map((r) => r.segment.key).join('、')}`);
    for (const r of products) {
      const duration = probeDurationSec(r.sound);
      targets.push({ title: `${r.segment.key}（切片 ${path.basename(r.sound)}）`, file: r.sound, pieces: [{ label: r.segment.key, kind: '整条', segKey: r.segment.key, segFrames: [0, r.outputFrames - 1], segStartSec: 0, startSec: 0, endSec: duration }], note: null });
    }
  }
  if (!p.value['--out']) sweepDraftsOnce();
  const outDir = p.value['--out'] ? path.resolve(p.value['--out']) : path.join(draftRoot(), `${utcMonthDayTime()}-工作-响度`);
  fs.mkdirSync(outDir, { recursive: true });
  const results = targets.map((t) => ({ ...t, ...measureFile(t.file, t.pieces) }));
  const commit = commitStatus();
  const md = [
    `# 逐段响度：${targets.map((t) => t.title).join('、')}`,
    '',
    `${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC，代码 ${commit ? `${commit.commit.slice(0, 8)}${commit.dirty ? '（工作区有没提交的改动）' : ''}` : '（不在 git 里）'}，\`anim ${loudnessUsage}\`。`,
    '',
    '- 量的是文件里的第一条音轨（成片就是观众听到的、拉过响度的那条）。积分响度、真峰值每截单独量（ffmpeg ebur128，atrim 按样本截）；不到 0.4 秒的截积分响度量不出，记「—」。',
    `- 最响、最静是瞬时响度（向前 0.4 秒的窗），只算窗整个落在这一截里的；时刻是窗的中点，段内秒换算到 \`anim still\` 的段内帧要乘 60。真峰在哪按 100 毫秒块找。「静音」是数字静音。`,
    '- 只量不判：哪截偏响、偏轻，和规矩、上一轮比着看。',
    '',
    ...results.flatMap((r) => loudnessSection(r.title, r, r.note)),
  ];
  const mdFile = path.join(outDir, '响度.md'), jsonFile = path.join(outDir, '响度.json');
  fs.writeFileSync(mdFile, md.join('\n'), 'utf8');
  fs.writeFileSync(jsonFile, JSON.stringify({ version: 1, generatedAt: new Date().toISOString(), commit: commit?.commit ?? null, dirty: commit?.dirty ?? null, files: results.map(({ title, file, lufs, truePeak, rows, silences }) => ({ title, file, lufs, truePeak, pieces: rows, silences })) }, null, 1) + '\n', 'utf8');
  for (const r of results) {
    console.log(`${r.title}：积分 ${fmt(r.lufs)} LUFS，真峰 ${fmt(r.truePeak)} dBTP`);
    for (const x of r.rows) console.log(`  ${x.label.padEnd(10)} ${x.startSec.toFixed(2).padStart(7)}–${x.endSec.toFixed(2).padEnd(7)} ${fmt(x.lufs).padStart(6)} LUFS  真峰 ${fmt(x.truePeak).padStart(5)}  最响 ${fmt(x.loudest?.lufs)}  最静 ${fmt(x.quietest?.lufs)}`);
    for (const s of r.silences) console.log(`  长静 ${s.startSec.toFixed(2)}–${s.endSec.toFixed(2)}`);
  }
  console.log(`\n报告：${mdFile}\nJSON：${jsonFile}`);
  return 0;
};
