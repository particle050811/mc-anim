// anim preview shots <成片> [--events] --to-preview <主题>：一镜一条、每条八格的逐镜连拍，加每个切口前后各四格，拼成几页 JPEG，附 00-镜头表.tsv。
// 看不了视频的 Agent 拿它审节奏、转场、前后镜接不接得上；看得了的照 review-round 看视频。动作细节回 anim still，声音另看 verify loudness。
// 切口取几样的并集：成片清单里每段的头一帧、时间轴里的镜头、自动认的硬切；--events 再加场时间线的事件，叠化、甩镜、雪块扫过这类软转场自动认不出，靠它补。
// 整片只解一遍：扫亮度时顺手存一份 240 宽的小片，连拍从小片取。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { UsageError } from '../cli/参数.ts';
import { config } from '../环境/配置.ts';
import { registerCleanup } from '../环境/收尾.ts';
import { lowPriority, runCmd } from '../环境/子进程.ts';
import { passShortGate } from '../闸/闸.ts';
import { timelineFileName, type FilmTimeline } from '../出片/时间轴.ts';
import { probeVideo } from '../渲/探测.ts';
import { writeGrids, type GridTile } from '../渲/拼图.ts';
import { frameSelectExpr } from '../验收/帧流.ts';
import { flashSummary } from '../验收/闪光命令.ts';
import { findCuts, scanFilm, type LumaScan } from '../验收/整屏亮度.ts';
import { readFilmManifest, segFrameFromManifest, type SegFrame } from '../验收/对比配对.ts';
import { newPreviewDir } from './预览.ts';

const thumbWidth = 240;
const thumbsPerShot = 8;
/** 一页 8 条、宽 1920：Claude 看图长边超过约 1568 会先缩小，再高小图就看不清了 */
const rowsPerPage = 8;
const cutBefore = [-12, -6, -3, -1];
const cutAfter = [0, 3, 6, 12];

const bases = ['硬切', '段', '镜头', '事件'] as const;
type Basis = (typeof bases)[number];
export type BoundaryMark = { frame: number; basis: Basis; name?: string };
export type Boundary = { frame: number; from: string };
/** 几样依据差这么几帧以内算同一处：事件记的是拍点，画面切在它前后一两帧 */
const sameBoundaryFrames = 5;

/** 并成切口，按时间排；同一处取最实的那个依据的帧（硬切 > 段 > 镜头 > 事件） */
export const mergeBoundaries = (marks: readonly BoundaryMark[], frameCount: number): Boundary[] => {
  const groups: BoundaryMark[][] = [];
  for (const m of [...marks].sort((a, b) => a.frame - b.frame)) {
    if (m.frame <= 0 || m.frame >= frameCount) continue;
    const last = groups.at(-1);
    if (last && m.frame - last[0]!.frame <= sameBoundaryFrames) last.push(m);
    else groups.push([m]);
  }
  return groups.map((g) => {
    const best = g.reduce((a, b) => (bases.indexOf(b.basis) < bases.indexOf(a.basis) ? b : a));
    return { frame: best.frame, from: [...new Set(g.map((m) => (m.name ? `${m.basis} ${m.name}` : m.basis)))].join('、') };
  });
};

export type Shot = { start: number; end: number; from: string };
/** 切口之间的镜头，两头都含 */
export const shotsBetween = (boundaries: readonly Boundary[], frameCount: number): Shot[] =>
  [{ frame: 0, from: '片头' }, ...boundaries].map((b, i) => ({ start: b.frame, end: (boundaries[i]?.frame ?? frameCount) - 1, from: b.from }));

const evenly = ({ start, end }: Shot) => [...new Set(Array.from({ length: thumbsPerShot }, (_, k) => start + Math.round(((end - start) * k) / (thumbsPerShot - 1))))];
const around = (frame: number, offsets: readonly number[], frameCount: number) => [...new Set(offsets.map((o) => Math.min(frameCount - 1, Math.max(0, frame + o))))];

const pages = <T>(rows: readonly T[], perPage: number): T[][] => Array.from({ length: Math.ceil(rows.length / perPage) }, (_, i) => rows.slice(i * perPage, (i + 1) * perPage));

/** 从小片取这些帧，交回 帧号 → 图 */
const extractThumbs = async (proxy: string, frames: readonly number[], dir: string) => {
  const sorted = [...new Set(frames)].sort((a, b) => a - b);
  await runCmd(lowPriority([config('ffmpeg'), '-v', 'error', '-nostdin', '-i', proxy, '-vf', `select='${frameSelectExpr(sorted).replaceAll(',', '\\,')}'`, '-fps_mode', 'passthrough', '-q:v', '3', path.join(dir, '%06d.jpg')]));
  return new Map(sorted.map((f, i) => [f, path.join(dir, `${String(i + 1).padStart(6, '0')}.jpg`)]));
};

const readTimeline = (video: string): Pick<FilmTimeline, 'shots' | 'markers'> | null => {
  const file = path.join(path.dirname(video), timelineFileName(path.basename(video)));
  return fs.existsSync(file) ? (JSON.parse(fs.readFileSync(file, 'utf8')) as FilmTimeline) : null;
};

const shotTable = (shots: readonly Shot[], scan: LumaScan, segFrame: (f: number) => SegFrame | null) =>
  ['镜\t起帧\t止帧\t起秒\t秒长\t段\t段内起帧\t切口依据\t切前亮度\t切后亮度', ...shots.map((s, i) => {
    const seg = segFrame(s.start);
    return [i + 1, s.start, s.end, (s.start / scan.fps).toFixed(2), ((s.end - s.start + 1) / scan.fps).toFixed(2), seg?.segKey ?? '', seg?.frame ?? '', s.from, s.start ? scan.mean[s.start - 1]!.toFixed(2) : '', scan.mean[s.start]!.toFixed(2)].join('\t');
  })].join('\n') + '\n';

export const reviewShots = async (video: string, topic: string, o: { events: boolean }): Promise<string[]> => {
  if (!fs.statSync(video, { throwIfNoEntry: false })?.isFile()) throw new UsageError(`没有 ${video} 这个视频文件`);
  const { frameCount, fps } = probeVideo(video);
  if (!fps) throw new UsageError('逐镜连拍按帧号定位，要恒定帧率的视频');
  const manifest = readFilmManifest(video, { frameCount, fps });
  const timeline = readTimeline(video);
  if (o.events && !timeline?.markers.length) throw new UsageError(`${path.basename(video)} 旁边没有带场时间线事件的时间轴文件，加不了 --events（anim film timeline <成片> 可以补）`);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'anim-逐镜-'));
  const undo = registerCleanup(() => fs.rmSync(tmp, { recursive: true, force: true }));
  try {
    const proxy = path.join(tmp, '小片.mp4');
    const scan = await passShortGate(() => scanFilm(video, fps, { file: proxy, width: thumbWidth }), undefined, {}, { kind: 'preview shots' });
    const total = scan.mean.length;
    const marks: BoundaryMark[] = [
      ...findCuts(scan).map((frame) => ({ frame, basis: '硬切' as const })),
      ...(manifest?.segment ?? []).map((s) => ({ frame: s.filmStartFrame, basis: '段' as const, name: s.key })),
      ...(timeline?.shots ?? []).map((s) => ({ frame: s.startFrame, basis: '镜头' as const, name: s.name })),
      ...(o.events ? timeline!.markers.map((m) => ({ frame: Math.round(m.sec * fps), basis: '事件' as const, name: m.name })) : []),
    ];
    const boundaries = mergeBoundaries(marks, total);
    const shots = shotsBetween(boundaries, total);
    const segFrame = (f: number) => manifest && segFrameFromManifest(manifest, f);
    const at = (f: number) => {
      const seg = segFrame(f);
      return `${(f / fps).toFixed(2)} 秒，第 ${f} 帧${seg ? `（${seg.segKey}:${seg.frame}）` : ''}`;
    };
    const cuts = boundaries.map((b) => ({ ...b, before: around(b.frame, cutBefore, total), after: around(b.frame, cutAfter, total) }));
    const thumbs = await extractThumbs(proxy, [...shots.flatMap(evenly), ...cuts.flatMap((c) => [...c.before, ...c.after])], tmp);
    const strip = (frames: readonly number[]) => frames.map((f) => thumbs.get(f)!);
    const shotTiles = shots.map((s, i): GridTile => ({ strip: strip(evenly(s)), name: `${i + 1}　${at(s.start)}　长 ${((s.end - s.start + 1) / fps).toFixed(2)} 秒　${s.from}` }));
    const cutTiles = cuts.map((c, i): GridTile[] => [
      { strip: strip(c.before), name: `切口 ${i + 1}　${at(c.frame)}　${c.from}` },
      { strip: strip(c.after), name: `平均亮度 ${scan.mean[c.frame - 1]!.toFixed(2)} → ${scan.mean[c.frame]!.toFixed(2)}` },
    ]);
    const dir = newPreviewDir(topic);
    const table = path.join(dir, '00-镜头表.tsv');
    fs.writeFileSync(table, shotTable(shots, scan, segFrame));
    const sheets = [
      ...pages(shotTiles, rowsPerPage).map((tiles, i, all) => ({ file: `01-逐镜-${i + 1}.jpg`, spec: { tiles, cols: 1, tileWidth: thumbWidth * thumbsPerShot, title: `逐镜连拍 ${i + 1}/${all.length}：每条从镜头第一帧到最后一帧等距 ${thumbsPerShot} 格` } })),
      ...pages(cutTiles, rowsPerPage).map((rows, i, all) => ({ file: `02-切口-${i + 1}.jpg`, spec: { tiles: rows.flat(), cols: 2, tileWidth: thumbWidth * cutBefore.length, title: `切口 ${i + 1}/${all.length}：左边是切前 ${cutBefore.map((x) => -x).join('、')} 帧，右边是切后 ${cutAfter.join('、')} 帧` } })),
    ];
    await writeGrids(sheets.map((s) => ({ spec: { ...s.spec, smallLabels: true }, out: path.join(dir, s.file) })));
    const lengths = shots.map((s) => (s.end - s.start + 1) / fps);
    console.log(`逐镜连拍在 ${dir}：${shots.length} 镜（最短 ${Math.min(...lengths).toFixed(2)} 秒、最长 ${Math.max(...lengths).toFixed(2)} 秒），${sheets.length} 页，镜头表 00-镜头表.tsv`);
    console.log(flashSummary(scan));
    if (!o.events && timeline?.markers.length) console.log(`时间轴里还有 ${timeline.markers.length} 个场时间线事件；镜头比实际少（软转场自动认不出）就加 --events`);
    return [table, ...sheets.map((s) => path.join(dir, s.file))];
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
    undo();
  }
};
