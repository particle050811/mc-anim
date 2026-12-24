// anim verify flash <成片|段…>：整屏白闪、黑闪一处一行，再报一秒里整屏最密闪几次。量法和起因见 整屏亮度.ts；一两帧的局部跳变用 verify flicker。
// 转场自己带的一亮一暗（雪块扫过、穿过黑处）也会列出来，是不是要的看片的人定；只有一秒超过 3 次才算过线、退出 1。
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs, UsageError } from '../cli/参数.ts';
import { loadAllSegments, selectSegs } from '../清单/清单.ts';
import { passShortGate } from '../闸/闸.ts';
import { probeVideo } from '../渲/探测.ts';
import { segmentProducts } from '../渲/段产物.ts';
import { readFilmManifest, segFrameFromManifest, type SegFrame } from './对比配对.ts';
import { findFlashes, scanFilm, type Flash, type LumaScan } from './整屏亮度.ts';

export const flashUsage = 'verify flash <成片|段…>';
/** WCAG 2.3.1：四分之一画面一秒里不超过 3 次 */
const flashLimitPerSec = 3;
const videoExts = new Set(['.mp4', '.mov', '.mkv', '.webm']);

export const overFlashLimit = (scan: Pick<LumaScan, 'flashRate'>) => scan.flashRate.perSec > flashLimitPerSec;

/** 一句话：几处白闪、黑闪，一秒里最密几次 */
export const flashSummary = (scan: LumaScan, flashes = findFlashes(scan)) => {
  const count = (kind: Flash['kind']) => flashes.filter((f) => f.kind === kind).length;
  const { perSec, frame } = scan.flashRate;
  return `整屏白闪 ${count('白')} 处、黑闪 ${count('黑')} 处，一秒里最密 ${perSec} 次${perSec ? `（到第 ${(frame / scan.fps).toFixed(2)} 秒）` : ''}${overFlashLimit(scan) ? `，超过 WCAG 2.3.1 的 ${flashLimitPerSec} 次，容易让人不适` : ''}`;
};

export const flashLines = (scan: LumaScan, segFrame: (frame: number) => SegFrame | null, flashes = findFlashes(scan)) =>
  flashes.map((f) => {
    const s = segFrame(f.frame);
    return `  ${f.kind}闪 ${(f.frame / scan.fps).toFixed(2).padStart(7)} 秒  第 ${String(f.frame).padStart(5)} 帧  亮度 ${f.before.toFixed(2)} → ${f.level.toFixed(2)} → ${f.after.toFixed(2)}，${f.frames} 帧${s ? `  ${s.segKey}:${s.frame}` : ''}`;
  });

export const runFlashAudit = async (args: string[]): Promise<number> => {
  const p = parseArgs(args, {});
  if (!p.位置.length) throw new UsageError(`要 anim ${flashUsage}`);
  const isVideo = (x: string) => videoExts.has(path.extname(x).toLowerCase());
  const targets: { title: string; file: string; segFrame: (frame: number) => SegFrame | null }[] = [];
  if (p.位置.some(isVideo)) {
    if (p.位置.length > 1) throw new UsageError('成片一次只量一条，不和段混着给');
    const file = path.resolve(p.位置[0]!);
    if (!fs.existsSync(file)) throw new UsageError(`没有 ${file} 这个文件`);
    const manifest = readFilmManifest(file, probeVideo(file));
    targets.push({ title: path.basename(file), file, segFrame: (frame) => manifest && segFrameFromManifest(manifest, frame) });
  } else {
    const products = await segmentProducts(await loadAllSegments(), await selectSegs(p.位置), '视频');
    const missing = products.filter((r) => !fs.existsSync(r.画面));
    if (missing.length) throw new UsageError(`这些段没有现在指纹的切片（不渲，先 anim film 出切片，或给成片）：${missing.map((r) => r.segment.key).join('、')}`);
    for (const r of products) targets.push({ title: r.segment.key, file: r.画面, segFrame: (frame) => ({ segKey: r.segment.key, frame }) });
  }
  let over = false;
  for (const t of targets) {
    const { fps } = probeVideo(t.file);
    if (!fps) throw new UsageError(`${path.basename(t.file)} 帧率不恒定，按帧号算不出时刻`);
    const scan = await passShortGate(() => scanFilm(t.file, fps), undefined, {}, { kind: 'verify flash' });
    over ||= overFlashLimit(scan);
    console.log(`${t.title}：${flashSummary(scan)}`);
    for (const line of flashLines(scan, t.segFrame)) console.log(line);
  }
  return over ? 1 : 0;
};
