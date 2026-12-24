import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import type { Command } from '../cli/命令.ts';
import { missingRegistryDirs, missingDirHint } from '../段框架/注册目录.ts';
import { UsageError, parseArgs } from '../cli/参数.ts';
import { codeRoot, relativeToCodeRoot } from '../环境/路径.ts';
import { workName, workRoot } from '../环境/作品.ts';
import { runForeground } from '../环境/子进程.ts';
import { isDraft, newPreviewDir } from './预览.ts';
import { decodedFrames, extractFrames, gateAboveFrames, parseFrameSpec, probeVideo } from './抽帧.ts';
import { reviewClips } from './看片.ts';
import { reviewShots } from './逐镜.ts';
import { cleanupSummary, planDefaultCleanup, planPreviewOnlyCleanup, executeCleanup, previewKeepDays } from './清理.ts';
import { referencedDraftHint, sweepDraftsOnce } from '../环境/草稿.ts';
import { casualReclaim } from '../缓存/顺手.ts';
import { dataRoot } from '../环境/配置.ts';
import { loadAllSegments } from '../清单/清单.ts';
import { readWorkAssetLock } from '../资产/资产锁.ts';
import { fillBytesAndReport } from '../分发/随仓库.ts';
import { preparePrivateMusic, missingMusicHint } from '../资产/私有配乐.ts';
import { runCuesBeforeRender } from '../段框架/自动.ts';
import { fullTableEnv } from '../渲/地形注入.ts';
import { studioPlanEnv } from '../渲/加载计划.ts';
import { gridTilesFromPairs, readGridManifest, writeContactSheets, writeGrid, type GridSpec } from '../渲/拼图.ts';
import { passShortGate } from '../闸/闸.ts';
import { filmFrameLabel, readFilmManifest, segFrameFromManifest } from '../验收/对比配对.ts';

/** Remotion CLI 的 js 入口：用 node 直接跑，不经 npx（Windows 上 npx 是 .cmd） */
const remotionEntry = () => {
  const pkgJsonPath = createRequire(path.join(codeRoot(), 'package.json')).resolve('@remotion/cli/package.json');
  return path.join(path.dirname(pkgJsonPath), 'remotion-cli.js');
};

const gridUsage = 'preview grid --out <png|jpg> [--title <标题>] [--cols <每行几张>] [--width <每格宽>] <图> <标签> [<图> <标签>…] | preview grid --from <清单.toml> [--out <png>] [--title …] [--cols …] [--width …]';

const framesUsage = 'preview frames <视频> <帧号|起-止[:步长]…> --to-preview <主题> [--full] [--contact [--cols <每行几张>] [--width <每格宽>]]';
const clipUsage = 'preview clip <视频> <起帧-止帧… | --split> [--h264] --to-preview 工作-<主题>';
const shotsUsage = 'preview shots <成片> [--events] --to-preview <主题>';
const framesHelp = () =>
  [
    `用法：anim ${framesUsage}`,
    '',
    '从成片（或任何 ffmpeg 读得了的视频）按帧号抽图，代替自己写 ffmpeg。帧号是视频里的第几帧（从 0 数），空格或逗号隔开，起-止是闭区间，:步长 隔几帧取一张（300-600:30）。',
    '主题以「工作-」开头（出到 run/草稿/，Agent 自己看）默认长边缩到 1920（4K 成片出 1920×1080）、JPEG；--full 出原样 PNG（原分辨率、无损），要当证据时用；给用户看的主题（预览/）一律出原样。',
    '文件名 <视频名>-第NNNN帧.jpg（或 .png）。视频旁边有 anim film 的 manifest.json 就另写 00-帧表.tsv：成片帧、段、段内帧，接着用 anim still <段> <段内帧> --tele … 看细节。',
    '--contact 另拼接触表 00-接触表.jpg，每格标成片时刻、第几帧、段和段内帧，不用再自己写标签跑 grid。张数少排得大，多了每行 4 格、一页 20 格分几页；--cols、--width 自己定。',
    '恒定帧率的视频按帧号算时刻跳着解（和从头解逐字节一样，隔得远的几帧各跳一次），帧率不恒定的从头解。一次要解的超过 600 帧才占短活位（没有别的短活就立刻开始）。',
    '',
    '  anim preview frames ~/mc-anim-data/交付/应力转动/1205-1035-古城发布版/古城发布版.mp4 120 300-900:60 --to-preview 工作-看片-古城',
  ].join('\n');

/** anim preview frames：看片抽帧（预览/抽帧.ts） */
const runFrames = async (args: string[], runRecord: { artifacts: string[] }) => {
  const p = parseArgs(args, { value: ['--to-preview', '--cols', '--width'], toggles: ['--full', '--contact'] });
  const contact = p.toggles.has('--contact'), cols = positiveInt(p.value['--cols'], '--cols'), tileWidth = positiveInt(p.value['--width'], '--width');
  if (!contact && (cols || tileWidth)) throw new UsageError('--cols、--width 要和 --contact 一起给');
  const [, videoArg, ...frameArgs] = p.位置;
  const topic = p.value['--to-preview'];
  if (!videoArg || !frameArgs.length || !topic) throw new UsageError(`要 anim ${framesUsage}`);
  const video = path.resolve(videoArg);
  if (!fs.existsSync(video) || !fs.statSync(video).isFile()) throw new UsageError(`没有 ${video} 这个视频文件`);
  const probe = probeVideo(video);
  let frames: number[];
  try {
    frames = parseFrameSpec(frameArgs, probe.frameCount);
  } catch (e) {
    throw new UsageError((e as Error).message);
  }
  const manifest = readFilmManifest(video, probe);
  // 分享版整片压过，能沿用段内帧号，但段首不一定是关键帧。
  const starts = manifest?.file?.film === path.basename(video) ? manifest.segment?.map((s) => s.filmStartFrame) ?? [] : [];
  const full = p.toggles.has('--full') || !isDraft(topic);
  const dir = newPreviewDir(topic);
  // 跳着抽几帧一两秒就完，不占短活位；从头解或一次要解一大段（同 anim verify motion 解整片）才占
  const run = () => extractFrames(video, frames, dir, { full, probe, starts });
  const files = await (decodedFrames(frames, probe.fps, starts) > gateAboveFrames ? passShortGate(run, undefined, {}, { kind: 'preview frames' }) : run());
  runRecord.artifacts.push(...files);
  const segFrame = (f: number) => manifest && segFrameFromManifest(manifest, f);
  const sheets = contact
    ? await writeContactSheets(frames.map((f, i) => ({ file: files[i]!, name: filmFrameLabel(f, probe.fps, segFrame(f)) })), { dir, ext: full ? 'png' : 'jpg', title: path.parse(video).name, cols, tileWidth, aspect: probe.height / probe.width })
    : [];
  runRecord.artifacts.push(...sheets);
  if (manifest) {
    const rows = frames.map((f, i) => {
      const s = segFrame(f);
      return `${f}\t${s?.segKey ?? ''}\t${s?.frame ?? ''}\t${path.basename(files[i]!)}`;
    });
    const table = path.join(dir, '00-帧表.tsv');
    fs.writeFileSync(table, `成片帧\t段\t段内帧\t文件\n${rows.join('\n')}\n`);
    runRecord.artifacts.push(table);
  }
  console.log(`抽帧在 ${dir}（${files.length} 张，${full ? `原样 PNG ${probe.width}×${probe.height}` : `长边缩到 1920 的 JPEG；要原样加 --full`}${probe.fps === null ? '；帧率不恒定，从头解的' : ''}${manifest ? '；成片帧对段内帧见 00-帧表.tsv' : ''}）${sheets.length ? `，接触表 ${sheets.map((s) => path.basename(s)).join('、')}` : ''}`);
};

const positiveInt = (v: string | undefined, flag: string) => {
  if (v === undefined) return undefined;
  const n = Number(v);
  if (!Number.isInteger(n) || n < 1) throw new UsageError(`${flag} 要是正整数：${v}`);
  return n;
};

/** anim preview grid：拼图和渲染分开（用户 11-24 定），图从哪来都行（still、diff、别处的截图） */
const runGrid = async (args: string[], runRecord: { artifacts: string[] }) => {
  const p = parseArgs(args, { value: ['--out', '--from', '--title', '--cols', '--width'] });
  const pairs = p.位置.slice(1);
  let spec: GridSpec;
  let out = p.value['--out'];
  if (p.value['--from']) {
    if (pairs.length) throw new UsageError('--from 给了清单就不再成对给图和标签');
    let m;
    try {
      m = readGridManifest(p.value['--from']);
    } catch (e) {
      throw new UsageError((e as Error).message);
    }
    spec = m;
    out ??= m.out;
  } else {
    if (!out) throw new UsageError('成对给图和标签时要 --out <png|jpg>');
    try {
      spec = { tiles: gridTilesFromPairs(pairs) };
    } catch (e) {
      throw new UsageError((e as Error).message);
    }
  }
  if (!/\.(png|jpe?g)$/i.test(out)) throw new UsageError(`--out 要是 .png（给人看）或 .jpg（Agent 自己看，有损、小）：${out}`);
  const cols = positiveInt(p.value['--cols'], '--cols'), width = positiveInt(p.value['--width'], '--width');
  spec = { ...spec, ...(p.value['--title'] !== undefined ? { title: p.value['--title'].replaceAll('\\n', '\n') } : {}), ...(cols ? { cols } : {}), ...(width ? { tileWidth: width } : {}) };
  const resolved = path.resolve(out);
  const [w, h] = await writeGrid(spec, resolved);
  runRecord.artifacts.push(resolved);
  console.log(`${resolved}（${spec.tiles.length} 张，${w}×${h}）`);
};

const gridHelp = () =>
  [
    `用法：anim ${gridUsage}`,
    '',
    '把几张图按行列拼成一张 PNG（--out 写 .jpg 出 JPEG，Agent 自己看用）：每格上方写标签（第一行名字，第二行起是说明），整张可加标题。拿渲染用的浏览器排字截图，Mac、Windows 都一样跑，不过资源闸。',
    '每行几张不给就排成近似方阵（2 张并排、4 张 2×2、5～9 张每行 3 格）；每格宽不给取第一张图的宽、最多 1920。图认 PNG、JPEG、WebP，大小不一样也行（一行里图顶对齐）。',
    '',
    '命令行成对给：标签里写 \\n 分两行（单引号里照写），图按当前目录解析：',
    "  anim preview grid --out 预览/1124-0300-海面/05-对比.png --title '海面：第 200 帧' --cols 2 \\",
    "    a.png '旧浪（main 现在）\\n谱=旧' b.png '新浪\\n风速 8 m/s'",
    '',
    '清单文件（toml，图相对清单所在目录；out 不给就是清单旁边同名 .png；命令行的 --out、--title、--cols、--width 盖过清单）：',
    '  title = "海面：第 200 帧"',
    '  cols = 2',
    '  width = 1600',
    '  [[tile]]',
    '  image = "6-进入森林-第0200帧-试看0-旧浪.png"',
    '  name = "旧浪（main 现在）"',
    '  note = "谱=旧"',
    '',
    '标时刻和帧号的接触表不用手拼：preview frames、still 加 --contact 直接出，still 的 --trial … --contact 是同一帧的几组参数并排。这个命令用来自定标签、跨检出拼。',
  ].join('\n');

export const previewCommands: Record<string, Command> = {
  preview: {
    usage: `preview new <主题> | preview clean [--apply] [--days ${previewKeepDays}] | ${clipUsage} | ${shotsUsage} | ${framesUsage} | ${gridUsage}`,
    note:
      'new：在主检出的 预览/ 下建 <UTC 月日-时分>-<主题>/，打印路径；主题以「工作-」开头的是中间稿，建在数据根 run/草稿/ 下（只给 Agent 自己看，只留 5 小时：最新改动超过 5 小时的草稿夹建草稿夹时顺手删；给人看的片子出到交付，预览 .md 引交付的路径）。每次 new 先顺手清理一遍。' +
      'clean：预览里超过天数的夹只留文字（说明、表格）挪进数据根 archive/预览/，图、视频、声音删掉，Git 管的文件按路径引用的照留；archive/预览/ 里的只留文字；草稿删按日期起名、5 小时没动、预览 .md 没引用的。默认只打印。' +
      'clip：从成片切带原声的轻量看片草稿，打印片源帧号，不上传。' +
      'shots：逐镜连拍（一镜一条八格）和每个切口前后，拼成几页图，给看不了视频的 Agent 审节奏和转场。' +
      'frames：从成片按帧号抽图，Agent 自己看的默认长边 1920 的 JPEG，--full 出原样 PNG，--contact 另拼带时刻和段内帧的接触表，详见 anim help preview。' +
      'grid：把几张图拼成一张，每格写自定标签（名字 + 说明两行）、可加标题；成对给「图 标签」或 --from 清单 toml，详见 anim help preview',
    help: () =>
      [
        `用法：anim preview new <主题> | preview clean [--apply] [--days ${previewKeepDays}]`,
        '',
        'new：在主检出的 预览/ 下建 <UTC 月日-时分>-<主题>/，打印路径；主题以「工作-」开头的是中间稿，建在数据根 run/草稿/ 下。每次 new 先顺手清理一遍。',
        '草稿只留 5 小时（用户 12-06 定）：按日期起名、夹里最新改动超过 5 小时的草稿夹，每次建草稿夹（new、still、film --draft、verify、diff、frames……）时顺手删；草稿只给 Agent 自己看：给人看的片子出到交付（anim film 不加 --draft），预览 .md 按绝对路径引交付的（用户 12-06 定）。主检出 预览/ 里的 .md 万一引用了草稿，兜底不删，跟着预览夹留到它归档。',
        'clean：预览里超过天数的夹只留文字（说明、表格）挪进数据根 archive/预览/，图、视频、声音删掉，Git 管的文件按路径引用的照留；archive/预览/ 里的只留文字；草稿照上面的规矩删。默认只打印',
        '',
        `用法：anim ${clipUsage}`,
        '例：anim preview clip 成片.mp4 0-209 190-420 --to-preview 工作-看片。成片从第 0 帧数，闭区间，可重叠。要切整片，用 --split 代替帧号，每段约 12 秒，切点前后各多留半秒。1080p60 AV1 MP4 默认直接截取，解码失败时加 --h264。其他片源和 --h264 输出长边至多 960 的 H.264 MP4。保留帧率、原声轨直拷，帧号对照见 00-帧表.tsv。只供审片，原声按音频包边界收尾，查细节和精确采样回原片。',
        '',
        `用法：anim ${shotsUsage}`,
        '一镜一条、从头到尾等距八格，另把每个切口前后各四格排在一起，拼成几页 JPEG（一页 8 条、宽 1920），附 00-镜头表.tsv（起止帧、秒长、段内帧、切口依据、切前切后亮度），末尾报一句整屏闪光（同 verify flash）。切口取成片清单的段首、时间轴里的镜头、自动认的硬切；叠化、甩镜这类软转场自动认不出，--events 把成片旁边时间轴文件里的场时间线事件也当切口。67 秒的 4K 约 15 秒，占短活位。',
        '',
        framesHelp(),
        '',
        gridHelp(),
      ].join('\n'),
    跑: async (args, runRecord) => {
      if (args[0] === 'grid') return runGrid(args, runRecord);
      if (args[0] === 'frames') return runFrames(args, runRecord);
      if (args[0] === 'shots') {
        const p = parseArgs(args, { toggles: ['--events'], value: ['--to-preview'] });
        const [, video, ...rest] = p.位置;
        const topic = p.value['--to-preview'];
        if (!video || rest.length || !topic) throw new UsageError(`要 anim ${shotsUsage}`);
        runRecord.artifacts.push(...(await reviewShots(path.resolve(video), topic, { events: p.toggles.has('--events') })));
        return;
      }
      if (args[0] === 'clip') {
        const p = parseArgs(args, { toggles: ['--split', '--h264'], value: ['--to-preview'] });
        const [, video, ...ranges] = p.位置;
        const topic = p.value['--to-preview'];
        const split = p.toggles.has('--split');
        if (!video || !topic || (!split && !ranges.length)) throw new UsageError(`要 anim ${clipUsage}`);
        if (split && ranges.length) throw new UsageError('--split 会切整片，和指定起止帧只能选一种');
        runRecord.artifacts.push(...await reviewClips(path.resolve(video), split ? 'split' : ranges, topic, p.toggles.has('--h264')));
        return;
      }
      const p = parseArgs(args, { toggles: ['--apply'], value: ['--days'] });
      if (p.位置[0] === 'clean' && p.位置.length === 1) {
        const days = p.value['--days'] === undefined ? previewKeepDays : Number(p.value['--days']);
        if (!Number.isFinite(days) || days < 0) throw new UsageError('--days 要非负的数');
        const { plan, drafts } = planDefaultCleanup(Date.now(), days);
        for (const x of plan) console.log(`${x.archiveTo ? '归档' : '瘦身'}  ${x.name}：留 ${x.留.length} 个文字，删 ${x.removed.length} 个（${(x.removed.reduce((n, f) => n + f.size, 0) / 1024 / 1024).toFixed(0)} MB）`);
        for (const d of drafts.plan.remove) console.log(`删草稿  ${d.name}（${(d.size / 1024 / 1024).toFixed(0)} MB）`);
        for (const x of drafts.plan.referenced) console.log(`留草稿  ${referencedDraftHint(x)}`);
        if (!plan.length && !drafts.plan.remove.length) return console.log('没有要清理的');
        if (!p.toggles.has('--apply')) return console.log('只打印了；加 --apply 才动手');
        console.log(cleanupSummary(executeCleanup(plan, drafts)));
        return;
      }
      if (p.位置[0] !== 'new' || p.位置.length !== 2 || p.toggles.size || Object.keys(p.value).length) throw new UsageError('要 anim preview new <主题>、anim preview clean [--apply] [--days N]、anim preview shots …、anim preview frames … 或 anim preview grid …');
      // 清理出错不挡建预览；草稿每次建夹前清（环境/草稿.ts），这里只清预览，再顺手清一遍草稿
      try {
        const summary = cleanupSummary(executeCleanup(planPreviewOnlyCleanup()));
        if (summary) console.error(`预览清理：${summary}`);
      } catch (e) {
        console.error(`!! 预览清理没做成（预览照建）：${(e as Error).message}`);
      }
      sweepDraftsOnce();
      await casualReclaim();
      const dir = newPreviewDir(p.位置[1]!);
      runRecord.artifacts.push(dir);
      console.log(dir);
    },
  },
  studio: {
    usage: 'studio [<remotion studio 的参数…>]',
    note: '开 Remotion Studio 在浏览器里预览所选作品（入口 <作品根>/index.ts，打包规则读 remotion.config.ts），参数原样转给 remotion studio',
    noRecord: true,
    passThrough: true,
    // remotion.config.ts 在 Remotion CLI 进程里求值，靠 ANIM_WORK 知道是哪部作品（资产锁、求解入口按它取）。
    // 随仓库的字节、私有配乐（缺了换静音）先在这边备好，和 anim film 打包前一样（渲/渲.ts 的 打包）；段框架的段先对齐生成的声音文件（段框架/自动.ts）。
    // 开着 Studio 时改了 段.ts 的声音不会自动重生成，要手跑 anim cues。一个页面看全部段，地形版本传全表（渲/地形注入.ts），登记了新版本要重开；
    // 加载计划也是开之前备的（渲/加载计划.ts 的 studioPlanEnv），开着时改了段的镜头、挑区段的代码，那一段报「计划旧了」，要重开
    跑: async (args) => {
      const workDir = workRoot();
      const missingDirs = missingRegistryDirs(workDir);
      if (missingDirs.length) throw new Error(missingDirs.map((d) => missingDirHint(relativeToCodeRoot(workDir), d)).join('\n'));
      for (const [k, x] of (await runCuesBeforeRender()).failed) console.error(`!! ${k} 的 anim cues 没跑通，Studio 里这段会报错：${x}`);
      fillBytesAndReport(workDir, dataRoot());
      const allSegments = await loadAllSegments();
      for (const x of preparePrivateMusic(allSegments, readWorkAssetLock(workDir), dataRoot())) console.error(`!! ${missingMusicHint(x)}`);
      // 体素世界一律照加载计划（用户 11-22 定），Studio 也一样：开之前把各段的备好
      const planEnv = await studioPlanEnv(allSegments);
      return runForeground([process.execPath, remotionEntry(), 'studio', relativeToCodeRoot(path.join(workDir, 'index.ts')), ...args], { cwd: codeRoot(), env: { ...process.env, ...fullTableEnv(), ...planEnv, ANIM_WORK: workName() } });
    },
  },
};
