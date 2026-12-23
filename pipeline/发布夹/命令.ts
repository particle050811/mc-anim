// anim release new|upload：开发布夹（开夹.ts）、把发布夹挂 GitHub Release 留存（上传.ts）。步骤的细节只写在下面的帮助里（anim help release），技能 film-release 只讲顺序和本版范围。
import fs from 'node:fs';
import path from 'node:path';
import type { Command } from '../cli/命令.ts';
import { UsageError, parseArgs } from '../cli/参数.ts';
import { readReleaseManifest, releaseTableName } from '../分发/发布.ts';
import { getSpecifiedWork, listWorks, runEachWork, workName, workRoot } from '../环境/作品.ts';
import { deliveryRoot } from '../环境/作品数据.ts';
import { dataPath, dataRoot } from '../环境/配置.ts';
import { codeRoot, commitStatus, inMainCheckout } from '../环境/路径.ts';
import { runCmd, tryRun } from '../环境/子进程.ts';
import { runChecks } from '../检查/检查.ts';
import { probeImage, probeVideo } from '../渲/探测.ts';
import { utcTime } from '../运行记录/记录.ts';
import { readManifest } from '../取材/清单.ts';
import { jarPath } from '../取材/提取.ts';
import { readAssetRegistryBoth } from '../资产/资产表.ts';
import { fileSha } from '../验收/段签.ts';
import { cloneFile } from '../环境/去重.ts';
import { checkDeliveryAgainstCode, readDeliveryManifest } from './交付核对.ts';
import { blurbFileName, coverSize, createReleaseFolder, submitReminders, type CodeState } from './开夹.ts';
import { applyUpload, formatPlan, planUpload } from './上传.ts';
import { materialLines, materialSources, modAuthors } from './素材来源.ts';
import { releaseLogName } from './说明.ts';

const usage = 'release new <交付夹> --name <一句话> --cover <封面图> [--blurb <标题和简介.md>] [--dry-run] | release upload <发布夹> [--notes <文件>] [--commit <提交>] [--apply]';

const help = () =>
  [
    `用法：anim ${usage}`,
    '',
    '「发布」= 在数据根 发布/<作品>/ 开一个新夹放成片、封面、标题和简介，记一条发布记录；传 B 站、抖音是用户自己做。本机发布到此完成。完整发布的范围见 AGENTS.md「发布授权」，顺序见技能 film-release。',
    '',
    'new <交付夹>：开 发布/<作品>/<UTC 月日-时分>-<一句话>/（一次一夹、不编 V1 V2、旧的不删；同一分钟撞名就报错）。交付夹给路径或 交付/<作品>/ 下的夹名，作品从交付认。',
    '  先全部查完，有一样不过就报错、什么都不建：',
    '  - 交付要和这份代码对得上：交付 manifest 里每段的画面指纹和现在按同一档算的一样（同 anim stale、anim film），或是 anim reuse 从它认下来的；剪辑表出的再比表的原文。对不上的列出来，不放。',
    `  - 封面（--cover，png 或 jpg）只收 B 站 16:9 一张 ${coverSize.width}×${coverSize.height}，尺寸不对报错、不缩放不裁。没变就把上一版那张的路径传进来。`,
    `  - ${blurbFileName}：默认照搬上一版（按夹名时间最新的那个夹），一字不动；第一次发布或要换，用 --blurb <文件>。`,
    '  放进去的：成片从交付 cp -c 克隆成 成片-<帧率>帧-<宽>x<高>.mp4（宽高帧率照 ffprobe 实测，帧数要和 manifest 一致）；封面 封面-1920x1080.png；标题和简介。',
    `  ${releaseLogName}：最前插一条「## <夹名>（最新）」，上一条去掉「最新」；写出自哪个交付、代码提交（本检出 HEAD，和交付 manifest 记的不同就两个都写）、剪辑表、几段指纹对上；内容、用户原话、封面画面和做法、比上一版改了什么留「（待填）」给人填。`,
    '  开夹前后（--dry-run 也列）打印这一版用了谁的东西：各段用到的资产按模组、出处合并，带许可和要留心的（要署名、不能商用、没授权、没核清），文案里没写到的模组标出来。',
    '  开完再列 交付/<作品>/ 里没发布过的旧成片有几份、多大，清不清问用户；并打印投稿前提醒：',
    ...submitReminders.map((r) => `    - ${r}`),
    '  --dry-run 只打计划。',
    '',
    'upload <发布夹>：把整个夹打成一个 tar 挂 mc-anim 的 Release 留存。发布夹给路径、<作品>/<夹名> 或当前作品下的夹名。默认只预演，打印：',
    `  - tag <filmTag>-<夹名的月日-时分>（filmTag 写在 作品/<名>/${releaseTableName}），标题「<作品> · <夹名>」，--latest=false（Latest 留给 assets-v1）；`,
    `  - --target：这一版的提交（${releaseLogName} 这一条「代码」那行的提交号，或 --commit）在 GitHub 上就写完整 sha（短 sha 会报 422），不在（没推送、推送前改写过历史）就挂 main、说明里写实际的提交；`,
    `  - 打包：COPYFILE_DISABLE=1 tar --no-mac-metadata --exclude .DS_Store，附件名 <tag>.tar 只用 ASCII，打在 <数据根>/run/暂存/成片发布/；`,
    '  - Release 说明：--notes 给的内容摘要（不放用户原话，仓库是公开的）、成片规格、提交、每个文件的 sha256；',
    '  - 检查：夹里有成片、封面、标题和简介，00-说明 有这一条且还没写 Release 地址，「（待填）」填完没有，Release 撞没撞名，提交在不在 GitHub，',
    '    这部作品的 check assets --release（发布锁和代码对得上、assets-v1 上附件齐，.agents/memory/决策/0006「只在发布时卡」），在不在主检出。有 ✗ 的 --apply 会拒绝。',
    '  --apply：打 tar → gh release create（带附件）→ gh release view 核附件 digest 和本地 tar 一致 → Release 地址写进 00-说明 这一条 → 删本地 tar。',
    '  先核对预演与本版授权。已授权的动作不重复询问，范围不明时一次确认缺项。upload 不推送或上传素材包。推送前跑 anim check --all-works --release。',
    '',
    '例：',
    "  anim release new 1206-0654-古城发布版 --name 古城激战 --cover ~/Downloads/封面.png",
    '  anim release upload 应力转动/1206-0702-古城激战 --notes /tmp/说明.md           核对预演与本版授权后加 --apply',
  ].join('\n');

const codeState = (): CodeState | null => {
  const s = commitStatus();
  if (!s) return null;
  const branch = tryRun(['git', '-C', codeRoot(), 'rev-parse', '--abbrev-ref', 'HEAD']).stdout.trim() || null;
  const subject = tryRun(['git', '-C', codeRoot(), 'log', '-1', '--format=%s']).stdout.trim();
  return { ...s, branch, subject };
};

const usedMaterials = (assetIds: readonly string[], blurb: string) => {
  const sourcing = readManifest();
  return materialLines(materialSources(assetIds, readAssetRegistryBoth(workRoot()).entryMap, sourcing.jars.values(), blurb, (id) => modAuthors(jarPath(sourcing, id))));
};

const isInside = (child: string, parent: string) => {
  const r = path.relative(parent, child);
  return r !== '' && !r.startsWith('..') && !path.isAbsolute(r);
};

/** 交付夹：路径（夹或夹里的 mp4）或当前作品 交付/ 下的夹名；作品从 交付/<作品>/ 认，认不出读 manifest */
const resolveDelivery = (arg: string): { dir: string; work: string } => {
  const abs = path.resolve(arg);
  const dir = fs.existsSync(abs) ? (fs.statSync(abs).isDirectory() ? abs : path.dirname(abs)) : path.join(deliveryRoot(), arg);
  if (!fs.existsSync(dir)) throw new UsageError(`找不到交付夹 ${arg}（给路径，或 ${deliveryRoot()} 下的夹名）`);
  const root = dataPath('交付');
  const work = isInside(dir, root) ? path.relative(root, dir).split(path.sep)[0]! : readDeliveryManifest(dir).work;
  const specified = getSpecifiedWork();
  if (specified && specified !== work) throw new UsageError(`交付 ${dir} 是作品「${work}」的，--work 给的是「${specified}」`);
  return { dir, work };
};

/** 发布夹：路径、<作品>/<夹名>（相对 发布/），或当前作品下的夹名 */
const resolveReleaseFolder = (arg: string): string => {
  for (const c of [path.resolve(arg), dataPath('发布', arg), dataPath('发布', workName(), arg)]) if (fs.existsSync(c) && fs.statSync(c).isDirectory()) return c;
  throw new UsageError(`找不到发布夹 ${arg}（给路径、<作品>/<夹名>，或 ${dataPath('发布', workName())} 下的夹名）`);
};

const absOrUndefined = (p: string | undefined) => (p === undefined ? undefined : path.resolve(p));

export const releaseCommands: Record<string, Command> = {
  release: {
    usage,
    note: 'new：照交付开发布夹（交付和当前代码对不上、封面不是 1920×1080 就不开），成片克隆、标题和简介照搬上一版，00-说明 最前插一条留空位，打印投稿前提醒。upload：把发布夹打成 tar 挂 GitHub Release 留存，默认只预演（tag、target、sha256、check assets --release），--apply 才建、传完核 digest 写回 00-说明。详见 anim help release',
    help,
    跑: async (args, runRecord) => {
      const sub = args[0];
      if (sub === 'new') {
        const p = parseArgs(args.slice(1), { value: ['--name', '--cover', '--blurb'], toggles: ['--dry-run'] });
        if (p.位置.length !== 1 || !p.value['--name'] || !p.value['--cover']) throw new UsageError('用法：anim release new <交付夹> --name <一句话> --cover <封面图> [--blurb <标题和简介.md>] [--dry-run]');
        const { dir, work } = resolveDelivery(p.位置[0]!);
        const [r] = await runEachWork([work], () =>
          createReleaseFolder(
            { work, dataRoot: dataRoot(), deliveryDir: dir, name: p.value['--name']!, cover: path.resolve(p.value['--cover']!), blurb: absOrUndefined(p.value['--blurb']), now: Date.now(), dryRun: p.toggles.has('--dry-run') },
            { readManifest: readDeliveryManifest, checkDelivery: (m) => checkDeliveryAgainstCode(m, codeRoot()), probeVideo, probeImage, codeState, clone: cloneFile, log: (l) => console.log(l), materials: usedMaterials },
          ),
        );
        if (r!.created) runRecord.artifacts.push(r!.dir);
        return;
      }
      if (sub === 'upload') {
        const p = parseArgs(args.slice(1), { value: ['--notes', '--commit'], toggles: ['--apply'] });
        if (p.位置.length !== 1) throw new UsageError('用法：anim release upload <发布夹> [--notes <文件>] [--commit <提交>] [--apply]');
        const folder = resolveReleaseFolder(p.位置[0]!);
        const work = path.basename(path.dirname(folder));
        const workDir = listWorks().get(work);
        if (!workDir) throw new UsageError(`${folder} 在 发布/${work}/ 下，可没有「${work}」这部作品`);
        const manifestPath = path.join(workDir, releaseTableName);
        if (!fs.existsSync(manifestPath)) throw new Error(`作品「${work}」没有 ${releaseTableName}（仓库名、filmTag 从它取）`);
        const notesFile = absOrUndefined(p.value['--notes']);
        if (notesFile && !fs.existsSync(notesFile)) throw new UsageError(`--notes ${notesFile} 不存在`);
        const apply = p.toggles.has('--apply');
        const root = codeRoot();
        const deps = {
          capture: (cmd: readonly string[]) => tryRun(cmd, { cwd: root }),
          run: (cmd: readonly string[], env: Record<string, string> = {}) => runCmd(cmd, { cwd: root, env: { ...process.env, ...env } }),
          sha256: fileSha,
          assetCheck: async (w: string) => {
            console.error(`check assets --release（${w}）…`);
            const externalWorkRoot = path.relative(path.join(root, '作品', w), workDir) === '' ? undefined : workDir;
            const report = (await runChecks(root, { 只: ['assets'], release: true, work: w, externalWorkRoot })).get('assets')!;
            return { violations: report.violations.map((v) => v.text), infos: report.infoLines };
          },
          probeVideo,
          log: (l: string) => console.log(l),
        };
        const plan = await planUpload({ folder, work, dataRoot: dataRoot(), releaseManifest: readReleaseManifest(fs.readFileSync(manifestPath, 'utf8')), notesFile, commit: p.value['--commit'], head: commitStatus()?.commit ?? null, inMainCheckout: inMainCheckout() }, deps);
        for (const l of formatPlan(plan, apply)) console.log(l);
        if (!apply) return plan.blockers.length ? 1 : 0;
        const r = await applyUpload(plan, deps);
        console.log(`\n挂好了：${r.url}`);
        runRecord.events.push({ time: utcTime(), level: '信息', text: `挂 Release ${plan.tag}：${r.url}（tar sha256 ${r.tarSha256}）` });
        return;
      }
      throw new UsageError('要 anim release new <交付夹> … 或 anim release upload <发布夹> …（anim help release）');
    },
  },
};
