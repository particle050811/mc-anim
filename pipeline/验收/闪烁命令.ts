// anim verify flicker <成片|段…> [--frames a-b] [--out <目录>] [--crops <n>] [--list <n>] [--no-cache]：闪烁检测（py/anim_py/闪烁.py，算法和阈值照搬古城三版复看用的 flicker.py）。
// 输入是成片、试看片（任何 ffmpeg 读得了的视频），或段（这段现在指纹的切片，不渲）。视频旁边有 anim film 的 manifest.json 就把成片帧换成段、段内帧：
// 拼接表、剪辑表的逐截表都记在 manifest 的 segment 里，换法同 anim preview frames 的 00-帧表.tsv（对比配对.ts 的 segFrameFromManifest）。
// 报告默认出到 <数据根>/run/草稿/<UTC>-工作-闪烁/：闪烁.md（各段汇总、整帧、分最高的几串，每串带 anim still --tele 复查命令）、闪烁.json（全部串和事件）、局部图。
// 报的全是线索：粒子、箭、碎块这种比光流跟得上还快的东西照样报；局部图只用来定位，证据用复查命令原生渲（用户 11-15 定）。查到东西不算失败，退出码 0。
// 解 4K、算光流吃 CPU，过放行闸；Python 依赖不在项目锁里，由 uv run --with 钉版本临时装（同 取材/材质包.ts 调 材质包覆盖.py）。
import spawn from 'cross-spawn';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseArgs, UsageError } from '../cli/参数.ts';
import { commandLineText, quoteArg } from '../环境/命令文本.ts';
import { config, draftRoot, isMac } from '../环境/配置.ts';
import { sweepDraftsOnce } from '../环境/草稿.ts';
import { codeRoot, commitStatus } from '../环境/路径.ts';
import { lowPriority } from '../环境/子进程.ts';
import { registerCleanup } from '../环境/收尾.ts';
import { loadAllSegments, selectSegs } from '../清单/清单.ts';
import { passGate } from '../闸/闸.ts';
import { segmentProducts } from '../渲/段产物.ts';
import { masterSize } from '../渲/设置.ts';
import { videoInfo } from '../渲/探测.ts';
import { utcMonthDayTime } from '../运行记录/记录.ts';
import { probeFps, readFilmManifest, segFrameFromManifest, type SegFrame } from './对比配对.ts';
import { workOfSeg } from './对比报告.ts';
import { teleRect } from './对比.ts';

export const flickerUsage = 'verify flicker <成片|段…> [--frames a-b] [--out <目录>] [--crops <n>] [--list <n>] [--no-cache]';

/** 闪烁.py 的依赖，版本照 flicker.py 一到五轮跑的那套（uv 缓存里解析到的）：换版本光流结果可能变 */
export const flickerPyDeps = ['numpy==2.4.6', 'scipy==1.17.1', 'opencv-python-headless==5.1.0.95'];
/** 估时用：960 宽分析，四界篇重见天日 270 帧冷算 17.2 秒，不把缓存命中计入保守估计 */
const analysedFps = 15;
const videoExts = new Set(['.mp4', '.mov', '.mkv', '.webm']);

export type FlickerEvent = { frame: number; pulse: number; bbox: number[]; area: number; mean: number; max: number; polarity: string };
export type FlickerRun = { first: number; last: number; bbox: number[]; bbox_src: number[]; frames: number; area: number; peak: FlickerEvent; mean: number; weight: number; events: FlickerEvent[]; crop?: string };
export type FlickerGlobal = { frame: number; pulse: number; frac: number; mean: number; polarity: string };
export type FlickerResult = { meta: { src_w: number; src_h: number; w: number; h: number }; params: Record<string, number>; frames: number; elapsedSec: number; runs: FlickerRun[]; globals: FlickerGlobal[]; events: number; total: number };

/** 一路输入：一条视频的一截，帧号是这条视频里的第几帧 */
export type FlickerInput = {
  label: string;
  video: string;
  start: number;
  end: number;
  fps: number;
  /** 帧 → 段、段内帧；黑场、定不出的给 null */
  locate: (frame: number) => SegFrame | null;
  /** 试看片的试看参数：复查时要照设 */
  trial?: Record<string, string>;
  /** 局部图文件名前缀（几段一起查时分得开） */
  cropPrefix: string;
};

/** 帧范围 a-b（含） */
const parseRange = (v: string | undefined): [number, number] | null => {
  if (v === undefined) return null;
  const m = /^(\d+)-(\d+)$/.exec(v);
  if (!m || Number(m[1]) > Number(m[2])) throw new UsageError(`--frames 要写成 起-止（含）：${v}`);
  return [Number(m[1]), Number(m[2])];
};

const intOption = (v: string | undefined, flag: string, fallback: number) => {
  if (v === undefined) return fallback;
  const n = Number(v);
  if (!Number.isInteger(n) || n < 0) throw new UsageError(`${flag} 要是非负整数：${v}`);
  return n;
};

/** 位置参数是成片还是段选择器：是存在的视频文件就当成片，只许一条 */
const resolveInputs = async (positional: string[], range: [number, number] | null): Promise<FlickerInput[]> => {
  if (!positional.length) throw new UsageError(`要 anim ${flickerUsage}`);
  const asVideo = positional.length === 1 && videoExts.has(path.extname(positional[0]!).toLowerCase()) ? path.resolve(positional[0]!) : null;
  if (asVideo) {
    if (!fs.existsSync(asVideo)) throw new UsageError(`没有 ${asVideo} 这个视频文件`);
    const probe = videoInfo(asVideo);
    const manifest = readFilmManifest(asVideo);
    const [start, end] = range ?? [0, probe.frameCount - 1];
    if (end >= probe.frameCount) throw new UsageError(`${path.basename(asVideo)} 只有 ${probe.frameCount} 帧（0～${probe.frameCount - 1}）`);
    return [{ label: path.basename(asVideo), video: asVideo, start, end, fps: probeFps(asVideo), locate: (f) => (manifest ? segFrameFromManifest(manifest, f) : null), trial: manifest?.trial, cropPrefix: '' }];
  }
  if (positional.some((p) => videoExts.has(path.extname(p).toLowerCase()))) throw new UsageError('成片一次只查一条，不和段混着给');
  const segments = await selectSegs(positional);
  if (range && segments.length > 1) throw new UsageError('--frames 只在查一条视频或一段时给');
  const products = await segmentProducts(await loadAllSegments(), segments, '视频');
  const missing = products.filter((r) => !fs.existsSync(r.画面));
  if (missing.length) throw new UsageError(`这些段没有现在指纹的切片（不渲，先 anim film 出切片，或给成片）：${missing.map((r) => r.segment.key).join('、')}`);
  return products.map((r) => {
    const probe = videoInfo(r.画面);
    const [start, end] = range ?? [0, probe.frameCount - 1];
    if (end >= probe.frameCount) throw new UsageError(`${r.segment.key} 的切片只有 ${probe.frameCount} 帧`);
    return { label: `${r.segment.key}（切片 ${path.basename(r.画面)}）`, video: r.画面, start, end, fps: probeFps(r.画面), locate: (f) => ({ segKey: r.segment.key, frame: f }), cropPrefix: segments.length > 1 ? `${r.segment.key}-` : '' };
  });
};

/** 跑 闪烁.py 一路：请求写临时文件，结果 JSON 写到临时文件再读回来；进度（stderr）直接给人看 */
const runFlickerPy = (input: FlickerInput, cropDir: string | null, cropTop: number, useCache: boolean): Promise<FlickerResult> =>
  new Promise((resolve, reject) => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'anim-闪烁-'));
    const requestFile = path.join(tmp, '请求.json'), out = path.join(tmp, '结果.json');
    const cache = useCache ? path.join(draftRoot(), '闪烁窗口', '事件.json.gz') : null;
    const request = { cache, video: input.video, start: input.start, end: input.end, fps: input.fps, ffmpeg: config('ffmpeg'), ffprobe: config('ffprobe'), hwaccel: isMac, out, crops: cropDir && cropTop ? { dir: cropDir, top: cropTop, prefix: input.cropPrefix } : null };
    fs.writeFileSync(requestFile, JSON.stringify(request));
    const script = path.join(codeRoot(), 'py', 'anim_py', '闪烁.py');
    const env: NodeJS.ProcessEnv = { ...process.env, PYTHONIOENCODING: 'utf-8' };
    delete env.VIRTUAL_ENV; // 外面激活的别的 venv 不管（uv 会对着它打警告）
    const cmd = lowPriority(['uv', 'run', '-q', '--no-project', ...flickerPyDeps.flatMap((d) => ['--with', d]), 'python', '-I', script, requestFile]);
    const child = spawn(cmd[0]!, cmd.slice(1), { env, stdio: ['ignore', 'pipe', 'inherit'] });
    // 调度取消、Ctrl-C 直接退出不等 close：一并停掉 Python（同 子进程.ts 的 runCmd）
    const undo = registerCleanup(() => {
      child.kill('SIGTERM');
    });
    let stdout = '';
    child.stdout!.setEncoding('utf8');
    child.stdout!.on('data', (d: string) => (stdout += d));
    child.on('error', reject);
    child.on('close', (code) => {
      undo();
      try {
        if (code !== 0) return reject(new Error(`闪烁.py 失败（退出码 ${code}）${stdout.trim() ? '：' + stdout.trim().slice(-500) : ''}`));
        resolve(JSON.parse(fs.readFileSync(out, 'utf8')) as FlickerResult);
      } catch (e) {
        reject(e);
      } finally {
        fs.rmSync(tmp, { recursive: true, force: true });
      }
    });
  });

/** 望远块（原帧像素 x,y,宽）：以报的团为中心、宽取团的两倍（至少 minWidth），框照 anim diff 的 teleRect 夹在画面里；团占了大半个画面就不用望远（null） */
export const teleBlock = (bbox: readonly number[], frameW: number, frameH: number, minWidth = 320): [number, number, number] | null => {
  const [x0, y0, x1, y1] = bbox as [number, number, number, number];
  const w = Math.max(minWidth, 2 * Math.max(x1 - x0, ((y1 - y0) * frameW) / frameH));
  if (w >= frameW * 0.75) return null;
  const r = teleRect((x0 + x1) / 2, (y0 + y1) / 2, frameW, frameH, frameW / w);
  return [r.x, r.y, r.width];
};

/** 复查一串的 anim still 命令：峰值那一下的前一帧、脉冲几帧、后一帧（同一段里的），框够小就带 --tele；定不出段的、原帧不是视频级尺寸的给 null 和原因 */
export const recheckCommand = (run: Pick<FlickerRun, 'peak'>, input: Pick<FlickerInput, 'locate' | 'trial'>, meta: FlickerResult['meta'], topic: string): { command: string | null; note?: string } => {
  const t = run.peak.frame, L = run.peak.pulse;
  const at = input.locate(t);
  if (!at) return { command: null, note: '这一帧不在哪段里（黑场，或视频旁边没有 anim film 的 manifest.json）' };
  const frames = [t - 1, ...Array.from({ length: L }, (_, i) => t + i), t + L].map((f) => input.locate(f)).filter((s): s is SegFrame => s?.segKey === at.segKey).map((s) => s.frame);
  const [videoW] = masterSize('视频');
  const scale = meta.src_w / meta.w;
  const block = meta.src_w === videoW ? teleBlock(run.peak.bbox.map((v) => Math.round(v * scale)), meta.src_w, meta.src_h) : null;
  const work = workOfSeg(at.segKey);
  const argv = ['anim', ...(work ? ['--work', work] : []), 'still', at.segKey, ...[...new Set(frames)].map(String), '--to-preview', topic, ...(block ? ['--tele', block.join(',')] : [])];
  const env = Object.entries(input.trial ?? {}).map(([k, v]) => `${k}=${quoteArg(v)} `).join('');
  return { command: env + commandLineText(argv), note: meta.src_w !== videoW ? `原帧宽 ${meta.src_w} 不是视频级（${videoW}），--tele 的坐标对不上，只给了整帧` : undefined };
};

const fmtLoc = (input: FlickerInput, first: number, last: number) => {
  const a = input.locate(first), b = input.locate(last);
  if (!a && !b) return '';
  if (a && b && a.segKey === b.segKey) return `${a.segKey} ${a.frame}${b.frame !== a.frame ? `–${b.frame}` : ''}`;
  return `${a ? `${a.segKey} ${a.frame}` : '（黑场）'} → ${b ? `${b.segKey} ${b.frame}` : '（黑场）'}`;
};

const fmtSec = (frame: number, fps: number) => (frame / fps).toFixed(2);
const fmtScore = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(2)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(1)}k` : String(n));

/** 各段：串数、分（面积 × 强度之和，比两轮片子用）、整帧数；按串的第一帧归段，按片里先后排。剪辑表的片里同一段隔开又出现（开头钩子、收尾）的另起一行 */
export const segmentTotals = (runs: readonly Pick<FlickerRun, 'first' | 'weight'>[], globals: readonly Pick<FlickerGlobal, 'frame'>[], locate: FlickerInput['locate']) => {
  const items = [...runs.map((r) => ({ frame: r.first, weight: r.weight, isGlobal: false })), ...globals.map((g) => ({ frame: g.frame, weight: 0, isGlobal: true }))].sort((a, b) => a.frame - b.frame);
  const rows: { seg: string; firstFrame: number; lastFrame: number; runs: number; weight: number; globals: number }[] = [];
  for (const x of items) {
    const seg = locate(x.frame)?.segKey ?? '（不在段里）';
    let r = rows.at(-1);
    if (r?.seg !== seg) rows.push((r = { seg, firstFrame: x.frame, lastFrame: x.frame, runs: 0, weight: 0, globals: 0 }));
    r.lastFrame = x.frame;
    if (x.isGlobal) r.globals++;
    else {
      r.runs++;
      r.weight += x.weight;
    }
  }
  return rows;
};

/** 各段独立挑出分最高的 perSeg 串（按片里首次出现顺序排段），防止某一段高分粒子（如暴雪/火星）把其它段的真实背景闪烁挤出全局榜单 */
export const perSegmentTopRuns = <T extends Pick<FlickerRun, 'first' | 'weight'>>(
  runs: readonly T[],
  locate: FlickerInput['locate'],
  perSeg = 5,
): { seg: string; totalRuns: number; totalWeight: number; top: T[] }[] => {
  const order: string[] = [];
  const buckets = new Map<string, T[]>();
  const sortedByTime = [...runs].sort((a, b) => a.first - b.first);
  for (const r of sortedByTime) {
    const seg = locate(r.first)?.segKey ?? '（不在段里）';
    let list = buckets.get(seg);
    if (!list) {
      order.push(seg);
      buckets.set(seg, (list = []));
    }
    list.push(r);
  }
  return order.map((seg) => {
    const list = buckets.get(seg)!;
    const totalWeight = list.reduce((s, x) => s + x.weight, 0);
    const top = [...list].sort((a, b) => b.weight - a.weight).slice(0, perSeg);
    return { seg, totalRuns: list.length, totalWeight, top };
  });
};

/** 一路输入的报告段落 */
export const flickerSection = (input: FlickerInput, r: FlickerResult, o: { list: number; topic: string; multi: boolean; perSeg?: number }): string[] => {
  const fps = input.fps;
  const top = [...r.runs].sort((a, b) => b.weight - a.weight).slice(0, o.list);
  const totals = segmentTotals(r.runs, r.globals, input.locate);
  const perSeg = perSegmentTopRuns(r.runs, input.locate, o.perSeg ?? 5);
  const lines = [
    `${o.multi ? '## ' : '## 概况：'}${input.label}`,
    '',
    `- 视频 \`${input.video}\`，帧 ${input.start}–${input.end}（${r.frames} 帧，${fps} 帧/秒），分析 ${r.meta.w}×${r.meta.h}（原 ${r.meta.src_w}×${r.meta.src_h}），用了 ${(r.elapsedSec / 60).toFixed(1)} 分钟。`,
    `- 参数：门槛 ${r.params.thr}、邻域 ${r.params.radius}、脉冲 ≤${r.params.maxPulse} 帧、最小团 ${r.params.minArea} 个分析像素、整帧 > ${r.params.globalFrac}。`,
    `- 事件 ${r.events} 个，并成 ${r.runs.length} 串；整帧 ${r.globals.length} 帧；总分 ${fmtScore(r.total)}（${r.total}）。`,
    '',
  ];
  if (totals.length > 1 || totals[0]?.seg !== '（不在段里）') {
    lines.push('各段（串按第一帧归段；分 = 面积 × 强度之和，同一段两轮比着看；剪辑表的片里同一段出现两次的分两行）：', '', '| 段 | 片里帧（报的） | 串 | 分 | 整帧 |', '|---|---|---|---|---|', ...totals.map((t) => `| ${t.seg} | ${t.firstFrame}–${t.lastFrame} | ${t.runs} | ${fmtScore(t.weight)} | ${t.globals || ''} |`), '');
  }
  if (r.globals.length) {
    lines.push('整帧（报的像素超过画面的一成半：闪白、反色、一两帧的短镜、震屏，多半是设计的，复看时确认）：', '', '| 帧 | 秒 | 段 段内帧 | 宽 | 占 | 强度 | 亮暗 |', '|---|---|---|---|---|---|---|');
    for (const g of r.globals) lines.push(`| ${g.frame} | ${fmtSec(g.frame, fps)} | ${fmtLoc(input, g.frame, g.frame)} | ${g.pulse} | ${g.frac} | ${g.mean} | ${g.polarity} |`);
    lines.push('');
  }
  if (perSeg.length > 1) {
    lines.push(`各段独立 Top ${o.perSeg ?? 5}（防止高分粒子段掩盖其它段的真实背景闪烁）：`, '');
    for (const g of perSeg) {
      lines.push(`### ${g.seg}（${g.totalRuns} 串，总分 ${fmtScore(g.totalWeight)}）`, '');
      lines.push('| # | 帧 | 秒 | 段内帧 | 有几帧 | 框 | 面积 | 强度 | 分 | 峰值帧 宽 亮暗 | 复查命令 |', '|---|---|---|---|---|---|---|---|---|---|---|');
      g.top.forEach((x, idx) => {
        const c = recheckCommand(x, input, r.meta, o.topic);
        lines.push(`| ${idx + 1} | ${x.first}–${x.last} | ${fmtSec(x.first, fps)} | ${fmtLoc(input, x.first, x.last)} | ${x.frames} | ${x.bbox_src.join(',')} | ${x.area} | ${x.mean} | ${fmtScore(x.weight)} | ${x.peak.frame} 宽${x.peak.pulse} ${x.peak.polarity} | ${c.command ? `\`${c.command}\`` : '—'} |`);
      });
      lines.push('');
    }
  }
  lines.push(`全局分最高的 ${top.length} 串（框是原图像素 x0,y0,x1,y1；宽 = 脉冲几帧；局部图是峰值那一下前后几帧按原像素裁的，只用来定位）：`, '');
  lines.push('| # | 帧 | 秒 | 段 段内帧 | 有几帧 | 框 | 面积 | 强度 | 分 | 峰值帧 宽 亮暗 | 局部图 |', '|---|---|---|---|---|---|---|---|---|---|---|');
  top.forEach((x, i) => {
    lines.push(`| ${i + 1} | ${x.first}–${x.last} | ${fmtSec(x.first, fps)} | ${fmtLoc(input, x.first, x.last)} | ${x.frames} | ${x.bbox_src.join(',')} | ${x.area} | ${x.mean} | ${fmtScore(x.weight)} | ${x.peak.frame} 宽${x.peak.pulse} ${x.peak.polarity} | ${x.crop ?? ''} |`);
  });
  lines.push('', '复查命令（照这一下前后几帧原生渲，框够小的带 --tele；渲出来看得出才算问题）：', '');
  top.forEach((x, i) => {
    const c = recheckCommand(x, input, r.meta, o.topic);
    lines.push(`${i + 1}. ${c.command ? `\`${c.command}\`` : '—'}${c.note ? `（${c.note}）` : ''}`);
  });
  lines.push('');
  return lines;
};

export const runFlickerAudit = async (args: string[]) => {
  const p = parseArgs(args, { value: ['--frames', '--out', '--crops', '--list'], toggles: ['--no-cache'] });
  const inputs = await resolveInputs(p.位置, parseRange(p.value['--frames']));
  const cropTop = intOption(p.value['--crops'], '--crops', 20), list = intOption(p.value['--list'], '--list', 40);
  if (!p.value['--out']) sweepDraftsOnce();
  const outDir = p.value['--out'] ? path.resolve(p.value['--out']) : path.join(draftRoot(), `${utcMonthDayTime()}-工作-闪烁`);
  fs.mkdirSync(outDir, { recursive: true });
  const frameTotal = inputs.reduce((n, x) => n + x.end - x.start + 1, 0);
  const estimatedSec = Math.round(frameTotal / analysedFps);
  console.log(`闪烁检测：${inputs.length} 路共 ${frameTotal} 帧，预计约 ${Math.max(1, Math.round(estimatedSec / 60))} 分钟（按 ${analysedFps} 帧/秒估）；报告出到 ${outDir}`);
  const results = await passGate(
    async () => {
      const done: FlickerResult[] = [];
      for (const input of inputs) {
        console.log(`· ${input.label}：帧 ${input.start}–${input.end}`);
        done.push(await runFlickerPy(input, outDir, cropTop, !p.toggles.has('--no-cache')));
      }
      return done;
    },
    undefined,
    {},
    { kind: '闪烁检测', frameCount: frameTotal, estimatedSec, purpose: 'anim verify flicker' },
  );

  const commit = commitStatus();
  const topic = '工作-闪烁复查';
  const md = [
    `# 闪烁检测：${inputs.map((x) => x.label).join('、')}`,
    '',
    `${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC，代码 ${commit ? `${commit.commit.slice(0, 8)}${commit.dirty ? '（工作区有没提交的改动）' : ''}` : '（不在 git 里）'}，\`anim ${flickerUsage}\`。`,
    '',
    '- 找的是「前后两帧接近、中间一帧（或连着两帧）明显不同」的像素团：前后帧先用光流拉到中间帧上再比，镜头平移、人在跑不报；比光流跟得上还快的细东西（粒子、箭、碎块、火星）照样报，逐条看了才算数。做法、阈值见 `py/anim_py/闪烁.py` 文件头。',
    '- 一串 = 前后 3 帧以内、位置重叠的团并在一起（z-fighting 镜头一动会一连几十帧都有）。「段 段内帧」是 `anim still <段> <帧>` 的帧号。',
    '- 局部图只用来定位，不当证据：要看细处跑下面的复查命令（望远原生渲，用户 11-15 定），看连续几帧比着找。',
    '',
    ...results.flatMap((r, i) => flickerSection(inputs[i]!, r, { list, topic, multi: inputs.length > 1 })),
  ];
  const mdFile = path.join(outDir, '闪烁.md'), jsonFile = path.join(outDir, '闪烁.json');
  fs.writeFileSync(mdFile, md.join('\n'), 'utf8');
  const json = {
    version: 1,
    generatedAt: new Date().toISOString(),
    commit: commit?.commit ?? null,
    dirty: commit?.dirty ?? null,
    inputs: results.map((r, i) => {
      const input = inputs[i]!;
      return {
        label: input.label,
        video: input.video,
        start: input.start,
        end: input.end,
        fps: input.fps,
        ...r,
        runs: r.runs.map((x) => ({ ...x, at: input.locate(x.first), lastAt: input.locate(x.last), peakAt: input.locate(x.peak.frame) })),
        globals: r.globals.map((g) => ({ ...g, at: input.locate(g.frame) })),
      };
    }),
  };
  fs.writeFileSync(jsonFile, JSON.stringify(json) + '\n', 'utf8');
  for (const [i, r] of results.entries()) {
    const input = inputs[i]!;
    const perSeg = perSegmentTopRuns(r.runs, input.locate, 2);
    console.log(`\n${input.label}：${r.runs.length} 串，整帧 ${r.globals.length} 帧，总分 ${fmtScore(r.total)}`);
    if (perSeg.length > 1) {
      for (const g of perSeg) {
        console.log(`  [${g.seg}] ${g.totalRuns} 串，总分 ${fmtScore(g.totalWeight)}`);
        for (const x of g.top) console.log(`    帧 ${x.first}–${x.last}（${fmtSec(x.first, input.fps)} 秒，${x.frames} 帧有）${fmtLoc(input, x.first, x.last)}  框 ${x.bbox_src.join(',')}  分 ${fmtScore(x.weight)}`);
      }
    } else {
      const top = [...r.runs].sort((a, b) => b.weight - a.weight).slice(0, 10);
      for (const x of top) console.log(`  帧 ${x.first}–${x.last}（${fmtSec(x.first, input.fps)} 秒，${x.frames} 帧有）${fmtLoc(input, x.first, x.last)}  框 ${x.bbox_src.join(',')}  分 ${fmtScore(x.weight)}`);
    }
    for (const g of r.globals) console.log(`  整帧 ${g.frame} ${fmtLoc(input, g.frame, g.frame)} 占 ${g.frac} ${g.polarity}`);
  }
  console.log(`\n报告：${mdFile}\nJSON：${jsonFile}`);
  return 0;
};
