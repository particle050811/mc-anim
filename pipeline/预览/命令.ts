import { createRequire } from 'node:module';
import path from 'node:path';
import type { Command } from '../cli/命令.ts';
import { missingRegistryDirs, missingDirHint } from '../段框架/注册目录.ts';
import { UsageError, parseArgs } from '../cli/参数.ts';
import { codeRoot, relativeToCodeRoot } from '../环境/路径.ts';
import { workName, workRoot } from '../环境/作品.ts';
import { runForeground } from '../环境/子进程.ts';
import { newPreviewDir } from './预览.ts';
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
import { gridTilesFromPairs, readGridManifest, writeGrid, type GridSpec } from '../渲/拼图.ts';

/** Remotion CLI 的 js 入口：用 node 直接跑，不经 npx（Windows 上 npx 是 .cmd） */
const remotionEntry = () => {
  const pkgJsonPath = createRequire(path.join(codeRoot(), 'package.json')).resolve('@remotion/cli/package.json');
  return path.join(path.dirname(pkgJsonPath), 'remotion-cli.js');
};

const gridUsage = 'preview grid --out <png|jpg> [--title <标题>] [--cols <每行几张>] [--width <每格宽>] <图> <标签> [<图> <标签>…] | preview grid --from <清单.toml> [--out <png>] [--title …] [--cols …] [--width …]';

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
    '同一帧的几组试看参数直接用 anim still … --trial … --contact（同一套拼法），这个命令用来自定标签、跨帧、跨段、跨检出拼。',
  ].join('\n');

export const previewCommands: Record<string, Command> = {
  preview: {
    usage: `preview new <主题> | preview clean [--apply] [--days ${previewKeepDays}] | ${gridUsage}`,
    note:
      'new：在主检出的 预览/ 下建 <UTC 月日-时分>-<主题>/，打印路径；主题以「工作-」开头的是中间稿，建在数据根 run/草稿/ 下（只留 5 小时：最新改动超过 5 小时的草稿夹建草稿夹时顺手删，给人看的挪进预览夹）。每次 new 先顺手清理一遍。' +
      'clean：预览里超过天数的夹只留文字（说明、表格）挪进数据根 archive/预览/，图、视频、声音删掉，Git 管的文件按路径引用的照留；archive/预览/ 里的只留文字；草稿删按日期起名、5 小时没动、预览 .md 没引用的。默认只打印。' +
      'grid：把几张图拼成一张，每格写自定标签（名字 + 说明两行）、可加标题；成对给「图 标签」或 --from 清单 toml，详见 anim help preview',
    help: () =>
      [
        `用法：anim preview new <主题> | preview clean [--apply] [--days ${previewKeepDays}]`,
        '',
        'new：在主检出的 预览/ 下建 <UTC 月日-时分>-<主题>/，打印路径；主题以「工作-」开头的是中间稿，建在数据根 run/草稿/ 下。每次 new 先顺手清理一遍。',
        '草稿只留 5 小时（用户 12-06 定）：按日期起名、夹里最新改动超过 5 小时的草稿夹，每次建草稿夹（new、still、film --draft、verify、diff……）时顺手删；主检出 预览/ 里的 .md 按路径引用的不删，提示挪进预览夹。给人看的从草稿挪进预览夹（同盘 mv 不占空间）。',
        'clean：预览里超过天数的夹只留文字（说明、表格）挪进数据根 archive/预览/，图、视频、声音删掉，Git 管的文件按路径引用的照留；archive/预览/ 里的只留文字；草稿照上面的规矩删。默认只打印',
        '',
        gridHelp(),
      ].join('\n'),
    跑: async (args, runRecord) => {
      if (args[0] === 'grid') return runGrid(args, runRecord);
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
      if (p.位置[0] !== 'new' || p.位置.length !== 2 || p.toggles.size || Object.keys(p.value).length) throw new UsageError('要 anim preview new <主题>、anim preview clean [--apply] [--days N] 或 anim preview grid …');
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
