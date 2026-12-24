// anim still <段> <帧…> --to-preview <主题> [--level …] [--per-frame] [--full]；anim bench（测速.ts）；anim timing [<段>] [--last <n>] [--verbose]（运行记录/渲染明细.ts）。
// still 出给谁看（stillOutputFor）：主题以「工作-」开头、视频级、不比像素的是 Agent 自己看的，出 1080P JPEG（用户 12-06，设置.ts 的 agentStillScale）；别的出原样。
// 出片（渲段、接成片）只有 anim film（合成/命令.ts）：anim render 用户 11-06 定删掉（「那个 render 不用了 可以直接删了吧」，决策/0014）。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Command } from '../cli/命令.ts';
import { UsageError, parseArgs } from '../cli/参数.ts';
import { withStillSnapshot } from '../清单/段快照.ts';
import { loadAllSegments, matchAcceptSelector, type SegInfo } from '../清单/清单.ts';
import { isDraft, newPreviewDir } from '../预览/预览.ts';
import { casualReclaim } from '../缓存/顺手.ts';
import { renderLevels, type RenderLevel } from '../../engine/段/设置值.ts';
import { renderStillBatch, type StillRequest, type StillOutput } from './渲.ts';
import { renderStillViaDaemon, stopStillDaemons } from './静帧守护.ts';
import { bench } from './测速.ts';
import { parseShading } from './光影试看.ts';
import { parseTelescope } from './望远.ts';
import { finishTrialStills, stillContactSheets, trialStillFlags, trialStillNote, trialStillPlan, trialStillUsage } from './试看静帧.ts';
import { detailOverview, detailReport, readDetailList } from '../运行记录/渲染明细.ts';
import { checkSelectedSegCues, runCuesBeforeRender } from '../段框架/自动.ts';
import { measureStage, stageSummary } from '../运行记录/阶段.ts';
import { segFrameCount } from '../../engine/段/段定义.ts';
import { agentJpegQuality, agentStillScale, filmProfile, fullStillEnv } from './设置.ts';
import { getSpecifiedWork, workName } from '../环境/作品.ts';
import { utcTime, type RunRecord } from '../运行记录/记录.ts';
import { readThresholds } from '../验收/比较.ts';
import { planDiff, planStillBatch } from '../验收/对比配对.ts';
import { runDiff, type PairResult } from '../验收/对比报告.ts';
import { compareStillSource, selfLabel } from '../验收/对方检出.ts';

/** anim still --vs 对比未通过（返回非 0）时，往运行记录补记错误事件，避免 exitCode: 1 却查不到原因 */
export const recordVsDiffFailure = (
  runRecord: RunRecord,
  info: { vs: string; outDir: string; code: number; results: readonly Pick<PairResult, 'pair' | 'verdict' | 'error'>[] },
) => {
  if (info.code === 0) return;
  const changed = info.results.filter((r) => r.verdict === '变了');
  const errored = info.results.filter((r) => r.error);
  const parts = [
    changed.length ? `${changed.length} 对变了（${changed.slice(0, 5).map((r) => r.pair.label).join('、')}${changed.length > 5 ? '…' : ''}）` : '',
    errored.length ? `${errored.length} 对出错（${errored.slice(0, 3).map((r) => `${r.pair.label}：${r.error}`).join('；')}${errored.length > 3 ? '…' : ''}）` : '',
  ].filter(Boolean);
  // 屏幕上 runDiff 已经打过对比汇总，这里直接进运行记录，不再重复刷屏
  runRecord.events.push({
    time: utcTime(),
    level: '错误',
    text: `--vs ${info.vs} 对比未通过（${parts.join('；') || `退出码 ${info.code}`}），报告在 ${info.outDir}`,
  });
};

export const stillFrameList = (params: string[], segKey: string, totalFrames: number) => {
  const frames = new Set<number>();
  for (const argItem of params) {
    for (const item of argItem.trim().split(/\s*,\s*|\s+/)) {
      const frameMatch = /^(\d+)(?:-(\d+)(?::(\d+))?)?$/.exec(item);
      if (!frameMatch) throw new UsageError(`帧号要是非负整数或闭区间：${item}`);
      const startFrame = Number(frameMatch[1]), endFrame = Number(frameMatch[2] ?? frameMatch[1]);
      const step = Number(frameMatch[3] ?? 1);
      if (!Number.isSafeInteger(step) || step < 1) throw new UsageError(`帧步长要是正整数：${item}`);
      if (startFrame > endFrame) throw new UsageError(`帧范围起点比终点大：${item}`);
      const lastFrame = startFrame + Math.floor((endFrame - startFrame) / step) * step;
      if (!Number.isSafeInteger(lastFrame) || lastFrame >= totalFrames) throw new UsageError(`${segKey} 只有 ${totalFrames} 帧，没有第 ${lastFrame} 帧`);
      for (let frame = startFrame; frame <= endFrame; frame += step) frames.add(frame);
    }
  }
  return [...frames];
};

/** 同段的不同写法合并去重。全部帧先验完，末段写错也不会白渲前面的段。 */
export const stillRequests = (segments: readonly SegInfo[], selector: string, frames: string[], also: readonly string[], fps: number): StillRequest[] => {
  const requests = new Map<string, StillRequest>();
  const add = (name: string, items: string[]) => {
    const matched = matchAcceptSelector(segments, name);
    if (matched.length !== 1) throw new UsageError(`请给出单个段键，「${name}」对上了 ${matched.length} 段`);
    const segment = matched[0]!;
    const parsed = stillFrameList(items, segment.key, segFrameCount(segment.segment, fps));
    const previous = requests.get(segment.key);
    requests.set(segment.key, { segment, frames: previous ? [...new Set([...previous.frames, ...parsed])] : parsed });
  };
  add(selector, frames);
  for (const value of also) {
    const colon = value.indexOf(':');
    if (colon < 1 || !value.slice(colon + 1).trim()) throw new UsageError('--also 要给 段:帧号，例如 --also 1-星之魔女:0,15-60:5');
    add(value.slice(0, colon).trim(), [value.slice(colon + 1)]);
  }
  return [...requests.values()];
};

/**
 * 出原样（成片档倍数的 PNG）：给用户看的（主题不以「工作-」开头）、要逐像素比的（--per-frame、--vs、--baseline、--baseline-name）、
 * 预览级（本来就 720p、不放大）、点名 --full 或 ANIM_STILL_FULL=1 的。
 * 别的是 Agent 自己看的：JPEG；--tele 照 4K 原帧渲（望远照原帧的分级、坐标也按 4K，1080P 的原帧粗一级就看不到成片的细节了），只换 JPEG
 */
export const stillOutputFor = (o: { topic: string; level: RenderLevel; full: boolean; comparing: boolean; telescope: boolean }): StillOutput => {
  if (!isDraft(o.topic) || o.level !== '视频' || o.full || o.comparing) return { image: { format: 'png' } };
  const image = { format: 'jpeg' as const, quality: agentJpegQuality };
  return o.telescope ? { image } : { image, scale: agentStillScale() };
};

const outputNote = (o: StillOutput, size: { width: number; height: number }) =>
  o.image.format === 'png'
    ? null
    : `给 Agent 自己看：${o.scale === undefined ? '望远照 4K 原帧渲' : `出 ${size.width * o.scale}×${size.height * o.scale}`}、JPEG 质量 ${o.image.quality}；要原样（PNG、逐像素比、当证据）加 --full`;

const parseLevel = (v: string | undefined): RenderLevel => {
  const level = (v ?? '视频') as RenderLevel;
  if (!renderLevels.includes(level)) throw new UsageError(`--level 只能是 ${renderLevels.join('、')}`);
  return level;
};

export const renderCommands: Record<string, Command> = {
  still: {
    usage: `still <段> <帧…（空格、逗号或起-止[:步长]）> [--also 段:帧号]… --to-preview <主题> [--level 视频|预览 或 --props='{"level":"预览"}'] [--per-frame] [--full] [--no-daemon | --stop-daemon] [--shading <配置>[;<配置>…]] [--tele <x,y,宽 | 心x,心y,倍x>[;…] [--finer] [--truth]] [--vs <检出|分支|main|提交哈希>] ${trialStillUsage}`,
    note: '渲几帧静帧进预览。常规单段静帧复用打包和浏览器，闲置五分钟退出。--no-daemon 禁用，--stop-daemon 停止本检出的守护。跨段如 still 1-无尽锻造 20 --also 1-星之魔女:0,15-60:5 --to-preview 工作-接弓。--also 可重复，同材质包只打包一次，每段单独过闸。跨段可加 --vs，旧检出不认 --also 时按段出图，按完整文件名核对。--trial 只对单段使用，望远要求画布同尺寸。主题以「工作-」开头（出到 run/草稿/，Agent 自己看）的视频级静帧默认出 1080P JPEG（质量 85，文件名 .jpg）：和成片同一级别、同一套渲染参数，只是像素少；细分门槛按输出像素算，远处地形比 4K 成片粗一级，看远处细节用 --tele（照 4K 原帧渲、出 JPEG；坐标照旧按 3840×2160，在 1080P 图上量的乘 2）。--full 出原样（成片档倍数的 PNG，视频级 3840×2160），要当证据、逐像素比时用；环境变量 ANIM_STILL_FULL=1 等于每条都加 --full。给用户看的（主题不以「工作-」开头）、--per-frame、--vs、--baseline、--baseline-name、预览级照旧出原样。多帧默认在同一页面连出，快；--per-frame 每帧开新页面，慢但每帧都和单独出一帧相同，逐像素比或连出崩页时用它。--shading 把三渲二画布换成带光影层的试看画布，每份配置（预设名或 JSON）各出一遍，文件名带 -光影-<名>（pipeline/渲/光影试看.ts）。--tele 照原镜头只把原帧里的一块矩形用整张图原生渲出来（看远处细节，不是渲完再放大）：x,y,宽 是矩形左上角和宽（原帧像素，视频级 3840×2160），或 心x,心y,8x 给中心和倍数；2D 叠层和字幕不画，文件名带 -望远-x…-y…-宽…；默认出来的是原帧那块的放大（分级、阴影、台阶并色、贴图级别都照原帧算）；加 --finer 远处强制用更细的一级，加 --truth 着色器里按像素大小做的远处简化（台阶并色、贴图取粗一级）照望远后的像素算、等于看原帧每个像素里本来有什么（文件名再带 -细一级、-真值，都不再是原帧那块的放大）。做法和偏差见 .agents/memory/代码/望远.md。--vs <检出|分支|main|提交哈希>：同一批帧（连同上面这些参数）先在对方检出用它自己的 anim 出一遍、再在这边出一遍（各过各的资源闸，原图进 run/草稿/工作-<主题>-<分支>/），然后 anim diff 两边，旧｜新｜差 并排图、块差汇总和 --tele 复查命令出到 --to-preview 的主题；对方 = git worktree list 里的分支名、目录名或检出路径；指定提交哈希或 main 不在任何检出时，按该提交临时开检出，出完关闭。比同一份代码走不同路径用 anim verify frames，不用这个。' + trialStillNote,
    跑: async (args, runRecord) => {
      const p = parseArgs(args, { value: ['--level', '--props', '--to-preview', '--shading', '--tele', '--vs', ...trialStillFlags.value], toggles: ['--per-frame', '--full', '--no-daemon', '--stop-daemon', '--finer', '--truth', ...trialStillFlags.toggles], multiValue: [...trialStillFlags.multiValue, '--also'] });
      if (p.toggles.has('--stop-daemon')) {
        console.log('关闭静帧守护', await stopStillDaemons());
        return;
      }
      // 只接收静帧已有的级别设置，不能把未登记的任意 inputProps 偷渡进对照页。
      if (p.value['--props'] !== undefined) {
        let props;
        try { props = JSON.parse(p.value['--props']); } catch { throw new UsageError('--props 要给 JSON 对象'); }
        if (!props || typeof props.level !== 'string' || Object.keys(props).length !== 1) throw new UsageError('--props 只支持 level；其他试看用 --trial');
        if (p.value['--level'] && p.value['--level'] !== props.level) throw new UsageError('--props 的 level 和 --level 不一致');
        p.value['--level'] = props.level;
      }
      const [selector, ...frameArgs] = p.位置;
      if (!selector || !frameArgs.length || !p.value['--to-preview']) throw new UsageError('要 anim still <段> <帧…> --to-preview <主题>');
      await casualReclaim();
      const prep = `命令:still:${workName()}`, start = runRecord.stage.length;
      const cues = await measureStage(runRecord.stage, prep, '声音表', () => runCuesBeforeRender({ still: true }));
      return withStillSnapshot(cues.snapshot, async () => {
        const requests = await measureStage(runRecord.stage, prep, '选段', async () =>
          stillRequests(await loadAllSegments(), selector, frameArgs, p.multiValue['--also'] ?? [], filmProfile().fps));
        console.log(`命令准备 ${stageSummary(runRecord.stage.slice(start))}`);
        checkSelectedSegCues(cues, requests.map((r) => r.segment));
        const { segment: seg, frames } = requests[0]!;
        const trial = trialStillPlan(p);
        if (p.multiValue['--also'] && trial) throw new UsageError('--also 不和 --trial 一起用，参数对照请单段出图');
        if (p.value['--tele'] && requests.some(({ segment }) => segment.segment.width !== seg.segment.width || segment.segment.height !== seg.segment.height))
          throw new UsageError('各段画布大小不同，请分开指定 --tele');
        const level = parseLevel(p.value['--level']);
        for (const flag of ['--finer', '--truth']) if (p.toggles.has(flag) && !p.value['--tele']) throw new UsageError(`${flag} 要和 --tele 一起给（整帧看就写 --tele 0,0,<全宽>）`);
        if (p.value['--shading'] && p.value['--tele']) throw new UsageError('--shading 和 --tele 不能同时给');
        const outputScale = level === '预览' ? 1 : filmProfile().renderMultiplier;
        let telescope;
        try {
          telescope = p.value['--tele'] ? parseTelescope(p.value['--tele'], [seg.segment.width * outputScale, seg.segment.height * outputScale], { fineLevel: p.toggles.has('--finer'), 真值: p.toggles.has('--truth') }) : undefined;
        } catch (e) {
          throw new UsageError((e as Error).message);
        }
        const vs = p.value['--vs'];
        const full = p.toggles.has('--full') || process.env[fullStillEnv] === '1';
        const comparing = p.toggles.has('--per-frame') || !!vs || p.toggles.has('--baseline') || p.value['--baseline-name'] !== undefined;
        const output = stillOutputFor({ topic: p.value['--to-preview'], level, full, comparing, telescope: !!telescope });
        const note = outputNote(output, seg.segment);
        if (note) console.error(note);
        const options = {
          silent: true,
          frameByFrame: p.toggles.has('--per-frame'),
          shading: p.value['--shading'] ? parseShading(p.value['--shading']) : undefined,
          telescope,
          output,
        };
        if (vs) {
          if (p.toggles.has('--contact')) throw new UsageError('--vs 自己出并排图，不和 --contact 一起给');
          // --trial 多组和 --vs 两边各出一遍没接到一起：要比试看参数用 --trial … --baseline
          if (trial) throw new UsageError('--vs 和 --trial 不能一起用：比试看参数用 --trial … --baseline，比两份代码用 --vs');
          // 对方先出：它用自己的代码查参数、过闸；按段键传，避免两版编号错位。旧检出不认步长写法，先展开帧号。
          const self = selfLabel();
          const topic = p.value['--to-preview'];
          const base = topic.replace(/^工作-/, '');
          // 对方出原样靠 ANIM_STILL_FULL（对方检出.ts），不转 --full：旧代码的检出不认
          const flags = [...(['--level', '--shading', '--tele'] as const).flatMap((k) => (p.value[k] ? [k, p.value[k]!] : [])), ...(['--per-frame', '--finer', '--truth'] as const).filter((k) => p.toggles.has(k))];
          const queries = requests.map((r) => ({ key: r.segment.key, frames: r.frames }));
          const other = await compareStillSource(vs, workName(), queries, flags, base);
          const selfDir = newPreviewDir(`工作-${base}-${other.label === self ? `${self}-这边` : self}`);
          console.log(`== --vs：再在这边出（${self} 的代码）`);
          const files = await renderStillBatch(requests, level, selfDir, runRecord, options);
          runRecord.artifacts.push(...files);
          const plan = requests.length > 1 ? planStillBatch(other.dirs, files) : planDiff(other.dirs[0]!, selfDir);
          const outDir = newPreviewDir(topic);
          const { code, results } = await runDiff(plan, { outDir, threshold: readThresholds(), aName: other.label, bName: self, work: workName(), vsTarget: vs, recheckTopic: `工作-${base}-复查` });
          runRecord.artifacts.push(outDir);
          console.log(`原图：${other.label} 的在 ${other.dirs.join('、')}，${self} 的在 ${selfDir}`);
          recordVsDiffFailure(runRecord, { vs, outDir, code, results });
          return code;
        }
        const dir = newPreviewDir(p.value['--to-preview']);
        const useDaemon = requests.length === 1 && !options.shading && !telescope && !p.toggles.has('--no-daemon') && process.env.ANIM_STILL_DAEMON !== '0';
        const renderOptions = { ...options, trial: trial?.groups, onVariantDone: trial && ((v: import('./渲.ts').StillVariantDone) => trial.done.push(v)) };
        const hot = useDaemon ? await renderStillViaDaemon(seg, frames, level, dir, renderOptions, runRecord.stage) : null;
        const products = hot ?? await renderStillBatch(requests, level, dir, runRecord, renderOptions);
        runRecord.artifacts.push(...products);
        if (trial) runRecord.artifacts.push(...(await finishTrialStills(trial, { dir, segKey: seg.key, frames, image: output.image })));
        const sheets = !trial && p.toggles.has('--contact') ? await stillContactSheets(products, { dir, fps: filmProfile().fps, aspect: seg.segment.height / seg.segment.width, image: output.image }) : [];
        runRecord.artifacts.push(...sheets);
        console.log(`静帧在 ${dir}${sheets.length ? `，接触表 ${sheets.map((s) => path.basename(s)).join('、')}` : ''}`);
      });
    },
  },
  bench: {
    usage: 'bench <段> [--frames <起>-<止>] [--level 视频|预览] [--runs <n>] [--verbose] [--out <json>] [--no-shm] [--browser <chrome-headless-shell>] [--no-logs] [--keep-out <目录>] [--shading <配置>]',
    note: '测速：照切片参数（带字幕、输出帧）渲一段帧（默认前 100 帧），按打包、开浏览器、首帧、出帧、收尾计时，不写母版缓存，缺求解缓存时先补齐（.agents/memory/优化/渲染性能.md）',
    跑: async (args) => {
      const p = parseArgs(args, { value: ['--frames', '--level', '--runs', '--out', '--browser', '--keep-out', '--shading'], toggles: ['--verbose', '--no-shm', '--no-logs'] });
      const shading = p.value['--shading'] ? parseShading(p.value['--shading']) : undefined;
      if (shading && shading.length !== 1) throw new UsageError('bench 的 --shading 只给一份配置');
      if (p.位置.length !== 1) throw new UsageError('要给一段（段键、段名或编号）');
      const frameRange = p.value['--frames'];
      const m = frameRange ? /^(\d+)-(\d+)$/.exec(frameRange) : null;
      if (frameRange && (!m || Number(m[1]) > Number(m[2]))) throw new UsageError(`--frames 写成 <起>-<止>：${frameRange}`);
      const repeats = Number(p.value['--runs'] ?? 1);
      if (!Number.isInteger(repeats) || repeats < 1) throw new UsageError(`--runs 要是正整数：${p.value['--runs']}`);
      const outPath = p.value['--out'];
      const verbose = p.toggles.has('--verbose');
      const r = await bench({
        segment: p.位置[0]!, frame: m ? [Number(m[1]), Number(m[2])] : undefined, level: p.value['--level'] ? parseLevel(p.value['--level']) : undefined, count: repeats, verbose,
        disableSharedMemory: p.toggles.has('--no-shm'), browser: p.value['--browser'], noLogCollect: p.toggles.has('--no-logs'), keepOutput: p.value['--keep-out'], shading: shading?.[0],
        logPath: verbose ? (outPath ? outPath.replace(/\.json$/, '') : path.join(os.tmpdir(), `mc-anim-测速-${process.pid}`)) + '.log' : undefined,
      });
      const text = JSON.stringify(r, null, 2);
      console.log(text);
      if (outPath) fs.writeFileSync(outPath, text + '\n', 'utf8');
    },
  },
  timing: {
    usage: 'timing [<段>] [--last <n>] [--verbose]',
    note: '看渲染耗时。默认跨作品查，给 --work 只看指定作品。不给段列最近几次，给段（标签里含这几个字）报最近一次的阶段、每帧、等得最多的、最慢的帧和机器负载（.agents/memory/优化/渲染性能.md）',
    跑: async (args) => {
      const p = parseArgs(args, { value: ['--last'], toggles: ['--verbose'] });
      if (p.位置.length > 1) throw new UsageError('最多给一段');
      const recentCount = Number(p.value['--last'] ?? (p.位置.length ? 1 : 20));
      if (!Number.isInteger(recentCount) || recentCount < 1) throw new UsageError(`--last 要是正整数：${p.value['--last']}`);
      const details = readDetailList({ work: getSpecifiedWork(), contains: p.位置[0], 最多: recentCount });
      if (!details.length) {
        console.log(p.位置[0] ? `还没有含「${p.位置[0]}」的渲染明细` : '还没有渲染明细（渲过一次才有）');
        return;
      }
      if (p.位置.length || p.toggles.has('--verbose')) console.log(details.map((x) => detailReport(x.detail, x.file)).join('\n\n'));
      else console.log(detailOverview(details));
    },
  },
};
