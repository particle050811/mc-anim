// anim cache gc 的整份计划（扫数据根、各检出的 webpack 缓存，算保留集）和执行。规则见 回收.ts 文件头。
import fs from 'node:fs';
import path from 'node:path';
import { codeRoot, mainCheckout } from '../环境/路径.ts';
import { listWorks } from '../环境/作品.ts';
import { masterDir } from '../环境/作品数据.ts';
import { config, dataRoot, dataPath, draftRoot, runDir, runLogDir, terrainRoot } from '../环境/配置.ts';
import { draftKeepHours, previewDraftRefs } from '../环境/草稿.ts';
import { runCapture } from '../环境/子进程.ts';
import { scanBundles, bundleKeepReasons } from './打包.ts';
import { 读进程 } from '../闸/孤儿.ts';
import { removeBundles } from '../渲/打包残留.ts';
import { addCurrentFingerprints } from './当前指纹.ts';
import { referenceFileLookup } from './钉.ts';
import { findDuplicates, executeDedup, readLedger, writeLedger, canClone, type DedupGroup, type DedupLedger } from '../环境/去重.ts';
import { ShaCache } from './sha缓存.ts';
import { collectReleaseRefs, scanReleaseDir, planReleaseFiles } from './发布附件.ts';
import { collectTerrainRefs, scanTerrainDir, planTerrainVersions, type TerrainCheckoutSource, type TerrainVersionEntry } from './旧地形.ts';
import { defaultDeliveryKeep, scanDeliveriesDir, planDeliveries, type DeliveryEntry } from './旧交付.ts';
import { releaseDir } from '../分发/发布.ts';
import { cutPieceSliceGone, planCutPieces, scanCutPieces, type CutPieceEntry } from './剪辑截.ts';
import {
  KeepSet, addDelivery, addApprovals, unrecognizedEntries, listDir, scanMedia, scanWebpack, latestModifiedAt, dirSize, isLockHeld, planMedia, planLegacyMedia, planTemp, planDrafts, planDraftDir, planRunRecords, planWebpack, planStaging, scanStaging,
  defaultWebpackMaxBytes, webpackActiveGuardMs,
  type WithReasons, type MediaFile, type LegacyMediaFile, type PlainFile, type DirEntry, type DraftDirEntry, type PlannedWebpackEntry,
} from './回收.ts';

export { defaultDeliveryKeep, defaultWebpackMaxBytes };
export const reclaimKinds = ['母版', '旧母版', '残留', '草稿', '运行记录', '列段', '区段网格', '逐帧校验', '剪辑截', 'webpack', '发布', '旧地形', '旧交付', '去重'] as const;
export type ReclaimClass = (typeof reclaimKinds)[number];

export type ReclaimOptions = {
  /** 母版、旧母版、旧交付、逐帧校验、剪辑截、去重只看这几部作品；空是全部（cache/、交付/ 下有、代码里没有的作品整个留着；剪辑截不看代码，照天数） */
  work: string[];
  type: ReadonlySet<ReclaimClass>;
  recentDays: number;
  /** 按日期起名的草稿（Agent 的中间稿）几小时没动删 */
  draftHours: number;
  /** 不按日期起名的草稿（配音候选、合包暂存）几天没动删 */
  draftDays: number;
  runRecordDays: number;
  webpackDays: number;
  /** 单个 webpack 缓存目录上限（字节）；0 表示不限，缺省用 defaultWebpackMaxBytes */
  webpackMaxBytes?: number;
  columnSegDays: number;
  sectionMeshDays?: number;
  frameCheckDays: number;
  /** 剪辑表出片各截的小片几天没用删（剪辑截.ts 的 planCutPieces） */
  cutPieceDays: number;
  deliveryKeep: number;
  now: number;
};
// 草稿：按日期起名的 5 小时（用户 12-06 定，数在 环境/草稿.ts，建草稿夹时顺手清用同一个）；不按日期起名的（配音候选、合包暂存）照 11-30 定的 4 天（用户定收紧到 3～5 天）。
// 列段重解存档只要几分钟，不长期屯（用户 11-30 定收紧到 14 天）；逐帧校验的基准图 4K 整段一段约 0.5～1 GB，一般存完当天就比。
// 运行记录 30 天是 Agent 定的（12-06）：它是复盘近期出错、查谁占着资源用的，一个月够回头查；长期的耗时统计在 run/logs/耗时.tsv（一条命令一行，不删）。
//   现在每月约 1.3 万份、约 60 MB，留 30 天约 1.3 万份。出片（film、render）的不删：认指纹要翻（回收.ts 的 planRunRecords）
// 剪辑截 7 天是 Agent 定的（12-06），为什么见 剪辑截.ts 的 planCutPieces。
export const defaultDays = { recent: 2, draftHours: draftKeepHours, draftDays: 4, runRecord: 30, webpack: 3, columnSeg: 14, sectionMesh: 14, frameCheck: 7, cutPiece: 7 };

export type WebpackRootPlan = { root: string; currentVersion: string | null; entryList: PlannedWebpackEntry[] };
export type ReclaimPlan = {
  /** segmentGone：清单里没有了的段（回收.ts 的 planMedia） */
  media: (WithReasons<MediaFile> & { segmentGone?: boolean })[];
  /** 已退役 CRF1 时代旧母版（.mkv / .x264.mkv，11-06 决策/0014 后不再使用） */
  legacyMedia: WithReasons<LegacyMediaFile>[];
  tempFiles: WithReasons<PlainFile>[];
  drafts: WithReasons<DraftDirEntry>[];
  /** run/运行记录/ 的 JSON（回收.ts 的 planRunRecords） */
  runRecords: WithReasons<PlainFile & { keepMs: number }>[];
  columnSegs: WithReasons<DirEntry>[];
  /** 体素区段网格本机磁盘缓存（cache/区段网格/<版本>/<分片>/*.gz，写时自带 8 GB LRU 限额，gc 按天数清陈旧项） */
  sectionMeshes?: WithReasons<DirEntry>[];
  /** anim verify frames --save 留的基准图目录（run/逐帧校验/<作品>/<名>/<段键>/） */
  frameCheckImages: WithReasons<DirEntry>[];
  /** 剪辑表出片各截的小片（cache/剪辑截/<作品>/，剪辑截.ts） */
  cutPieces: WithReasons<CutPieceEntry>[];
  webpack: WebpackRootPlan[];
  /** 发布附件（cache/发布/*.tar 和打包残留）：各检出各作品的发布锁都不引用的删（发布附件.ts） */
  release: WithReasons<PlainFile>[];
  /** 旧地形版本目录（terrain/<包>/<版本>/）：各检出 地形版本.json 与各作品发布锁都不引用、且非近期的删（旧地形.ts） */
  oldTerrain: WithReasons<TerrainVersionEntry>[];
  /** 历史过程交付目录（交付/<作品>/<目录>/）：保留每部作品最新 N 份、含定稿、未自足、近期及异常目录（旧交付.ts；绝不碰 发布/） */
  deliveries: WithReasons<DeliveryEntry>[];
  /** 地形烘焙中断留下的暂存目录（run/暂存/terrain/<包>），归在「残留」一类 */
  staging: WithReasons<DirEntry>[];
  打包: WithReasons<DirEntry>[];
  /** 认得、但不自动删的（只报大小和用途） */
  reportOnly: { 位置: string; purpose: string; size: number }[];
  /** 只报告不删 */
  unknownGroups: { 位置: string; entryList: DirEntry[] }[];
  dedupePlan: { group: DedupGroup[]; ledger: DedupLedger; canDedupe: boolean; sha: ShaCache['stats']; includeTerrain?: boolean } | null;
  warnings: string[];
};

/**
 * 认得、不自动删的缓存和它们的用途（gc 只报大小）。删了能重建，但要么本来就小、要么是人留的对照。
 */
export const reportOnlyDirs: Record<string, string> = {
  'cache/temperature': '芯片温度探针及失败冷却标记（按架构和源码 sha 命名，删了下次重编）',
  'cache/音频数': '音频时长、峰值、响度（按 sha 寻址，anim cues 用）',
  'cache/波形': '音频包络波形缓存（按 sha 寻址，pipeline/出片/波形.ts，删了下次重算）',
  'cache/核对': '迁移时新旧画面的对照图（人看的，不自动删）',
  'cache/映射': '官方映射等本机自取、不许再分发的文件（anim extract 用，删了下次按 jars.toml 重下）',
  'cache/动作翻译映射': '动作翻译早先临时下的官方映射（新的进 cache/映射/，1.21.11 的还靠这份）',
  'cache/材质包': 'ANIM_PACKS 试样材质包生成的覆盖层资产锁（pipeline/资产/资产锁.ts，删了下次试样重算）',
  'cache/加载计划': '各段地形区段加载计划与页面快照（pipeline/渲/加载计划.ts，快照写新时顺手清 3 天旧的；删了下次渲染现算）',
  'cache/叠层': '已退役的旧叠层缓存（11-06 决策/0014 起不再使用，无代码读写，可确认后手动删除）',
  'cache/地形覆盖': '已退役的地形覆盖记录（11-22 已由 cache/加载计划 取代，无代码读写，可确认后手动删除）',
  'cache/浏览器': '渲染用的 chrome-headless-shell，按 Remotion 期望版本一个目录（现用那版渲染都用，删了下次渲染从 node_modules 克隆或重下）；旧版留给 anim bench --browser 做对照',
  'cache/着色器': '浏览器编过的着色器程序（Chrome 的 GPUCache），按浏览器版本和 gl 后端一个目录、里面留最新两份（pipeline/渲/着色器缓存.ts；删了下次首帧现编）',
  'run/沙盒': '世界服务端沙盒目录（anim world --sandbox 克隆出的临时服务端与存档，试验留档不自动删）',
  'run/预生成': '世界区块预生成看守的断点状态与日志（anim world pregen 续跑用，不自动删）',
};

/** 数据根 run/、cache/ 下 anim 认得的条目（别的只报告） */
export const runKnownNames = [
  '草稿', '运行记录', 'logs', 'locks', 'queue', 'public', 'extract', '暂存', '地形用量', '逐帧校验', '调度',
  ...Object.keys(reportOnlyDirs).filter((k) => k.startsWith('run/')).map((k) => k.slice('run/'.length)),
];
export const cacheKnownNames = [
  '母版', '求解', '私有配乐', '剪映解密', '发布', '缺字节', '接缝.json', '去重账.json', 'sha缓存.json', 'cues快检.json', '列段', '区段网格', '剪辑截',
  ...Object.keys(reportOnlyDirs).filter((k) => k.startsWith('cache/')).map((k) => k.slice('cache/'.length)),
];
export const dedupLedgerFile = () => dataPath('cache', '去重账.json');
export const shaCacheFile = () => dataPath('cache', 'sha缓存.json');
const stagingRoot = () => dataPath('run', '暂存', 'terrain');
const relativeDataKey = (p: string) => path.relative(dataRoot(), p).split(path.sep).join('/');

/** 本机所有检出（主检出、各 worktree）：webpack 缓存在各自的 node_modules/.cache/webpack */
export const allCheckouts = (): string[] => {
  const r = new Set([codeRoot(), mainCheckout()]);
  try {
    for (const l of runCapture(['git', '-C', codeRoot(), 'worktree', 'list', '--porcelain']).split('\n')) if (l.startsWith('worktree ')) r.add(path.resolve(l.slice('worktree '.length).trim()));
  } catch {
    // 不在 git 里（公开版解压包）就只有代码根
  }
  return [...r].filter((d) => fs.existsSync(d));
};

/** 严格收集所有检出（旧地形用）：git worktree list 失败或任一 worktree 路径不存在时记入 unreadable，整类跳过保留 */
const discoverCheckoutsStrict = (): { checkouts: string[]; unreadable: string[] } => {
  const found = new Set([path.resolve(codeRoot()), path.resolve(mainCheckout())]);
  const unreadable: string[] = [];
  if (fs.existsSync(path.join(codeRoot(), '.git'))) {
    try {
      for (const l of runCapture(['git', '-C', codeRoot(), 'worktree', 'list', '--porcelain']).split('\n')) {
        if (l.startsWith('worktree ')) found.add(path.resolve(l.slice('worktree '.length).trim()));
      }
    } catch (e) {
      unreadable.push(`git worktree list 失败（${(e as Error).message}）`);
    }
  }
  const checkouts: string[] = [];
  for (const d of found) {
    if (fs.existsSync(d)) checkouts.push(d);
    else unreadable.push(`worktree 目录不存在（${d}；若已废弃请先 git worktree prune）`);
  }
  return { checkouts, unreadable };
};

/** 报告里指一个检出：主检出、worktree 目录名；和主检出同名的（别处的 worktree）带上一级目录 */
const checkoutLabel = (checkout: string) => {
  const main = path.resolve(mainCheckout());
  if (path.resolve(checkout) === main) return '主检出';
  const name = path.basename(checkout);
  return name === path.basename(main) ? `${path.basename(path.dirname(checkout))}/${name}` : name;
};

const installedRemotionVersion = (checkout: string): string | null => {
  try {
    return (JSON.parse(fs.readFileSync(path.join(checkout, 'node_modules', 'remotion', 'package.json'), 'utf8')) as { version?: string }).version ?? null;
  } catch {
    return null;
  }
};

const keptMedia = (plan: ReclaimPlan) => plan.media.filter((f) => f.reason.length);
/** 保留中的地形版本目录里的实体文件（≥ 4 KB，跳过本轮待删旧地形），参与 APFS 块克隆去重 */
const keptTerrainFiles = (plan: ReclaimPlan, skipTerrain: boolean): { path: string; size: number; modifiedAt: number }[] => {
  if (skipTerrain) return [];
  const root = terrainRoot();
  if (!fs.existsSync(root)) return [];
  const deletingDirs = new Set(plan.oldTerrain.filter((d) => !d.reason.length).map((d) => path.resolve(d.path)));
  const out: { path: string; size: number; modifiedAt: number }[] = [];
  for (const packEntry of fs.readdirSync(root, { withFileTypes: true })) {
    if (!packEntry.isDirectory() || packEntry.name.startsWith('.')) continue;
    const packDir = path.join(root, packEntry.name);
    for (const verEntry of fs.readdirSync(packDir, { withFileTypes: true })) {
      if (!verEntry.isDirectory() || verEntry.name.startsWith('.')) continue;
      const verDir = path.join(packDir, verEntry.name);
      if (deletingDirs.has(path.resolve(verDir))) continue;
      for (const f of fs.readdirSync(verDir, { withFileTypes: true })) {
        if (!f.isFile() || f.name.startsWith('.')) continue;
        const p = path.join(verDir, f.name);
        const st = fs.statSync(p);
        if (st.size >= 4096) out.push({ path: p, size: st.size, modifiedAt: st.mtimeMs });
      }
    }
  }
  return out;
};
const dedupTargets = (plan: ReclaimPlan, workFiltered: boolean) => [...keptMedia(plan), ...keptTerrainFiles(plan, workFiltered)];
const pendingDeleteByInode = (plan: ReclaimPlan) => {
  const m = new Map<string, number>();
  for (const f of plan.media) if (!f.reason.length) m.set(f.inode, (m.get(f.inode) ?? 0) + 1);
  return m;
};

const subdirNames = (dir: string, keepName: (entryName: string) => boolean = () => true) =>
  fs.existsSync(dir) ? fs.readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory() && keepName(e.name)).map((e) => path.join(dir, e.name)) : [];

/** anim verify frames --save 留的基准图（run/逐帧校验/<作品>/<名>/<段键>/ 下的 PNG）：超过天数没动的整个目录删；旁边的 <段键>.tsv 留着，
 *  之后 --compare 照样能比 sha，只是报不了差多少（逐帧校验.ts 认「基准图不在了」）。按作品分目录，给了 --work 只看那几部 */
export const planFrameCheckImages = (dir: string, o: Pick<ReclaimOptions, 'work' | 'now' | 'frameCheckDays'>) =>
  planDrafts(
    subdirNames(dir, (w) => !o.work.length || o.work.includes(w))
      .flatMap((workDir) => subdirNames(workDir))
      .flatMap((checkDir) => subdirNames(checkDir).map((p) => ({ path: p, name: path.relative(dir, p).split(path.sep).join('/'), size: dirSize(p), modifiedAt: latestModifiedAt(p, 1) }))),
    { now: o.now, days: o.frameCheckDays },
  );

/** reportOnly：false 时不量只报大小的目录、不列 run/、cache/ 下不认识的（顺手回收只要删的那几类，见 顺手.ts） */
export const computeReclaimPlan = async (o: ReclaimOptions, onProgress: (s: string) => void = () => {}, extra: { reportOnly?: boolean } = {}): Promise<ReclaimPlan> => {
  const plan: ReclaimPlan = { media: [], legacyMedia: [], tempFiles: [], staging: [], 打包: [], drafts: [], runRecords: [], columnSegs: [], frameCheckImages: [], cutPieces: [], webpack: [], release: [], oldTerrain: [], deliveries: [], reportOnly: [], unknownGroups: [], dedupePlan: null, warnings: [] };
  const warn = (s: string) => plan.warnings.push(s);
  const isWanted = (c: ReclaimClass) => o.type.has(c);

  if (isWanted('母版') || isWanted('旧母版') || isWanted('残留') || isWanted('去重')) {
    const knownWorks = listWorks();
    // 只认目录：Finder 会在这里留 .DS_Store
    const masterRoot = dataPath('cache', '母版');
    const cacheEntries = new Set(fs.existsSync(masterRoot) ? fs.readdirSync(masterRoot, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name) : []);
    const targetWorks = o.work.length ? o.work : [...new Set([...knownWorks.keys(), ...cacheEntries])].sort();
    const keep = new KeepSet();
    /** 各作品清单里现有的段（已删段的切片不按「最近一份」留）；清单读不出的作品不在表里 */
    const liveKeys = new Map<string, Set<string>>();
    const needMasterKeep = isWanted('母版') || isWanted('去重');
    // 自足的交付、有认可参考的认可不再钉（用户 10-30 定「这个未来用不到的就删」）
    if (needMasterKeep) addDelivery(keep, dataPath('交付'), dataRoot(), warn, { unpin: true });
    for (const work of targetWorks) {
      if (!cacheEntries.has(work)) continue;
      const workRoot = knownWorks.get(work);
      if (!workRoot) {
        warn(`cache/ 下有作品「${work}」，代码里没有这部作品（私有的没登记、或在别的分支上），它的母版整个留着`);
        keep.addDir(dataPath('cache', '母版', work), { type: '算不出', note: '代码里没有这部作品' });
        continue;
      }
      if (needMasterKeep) {
        addApprovals(keep, workRoot, (segKey) => masterDir(segKey, work), warn, { unpin: true, referenceFile: referenceFileLookup(work) });
        const keys = await addCurrentFingerprints(keep, work, warn, onProgress);
        if (keys) liveKeys.set(work, keys);
      }
    }
    for (const work of targetWorks) {
      const mediaScan = scanMedia(dataPath('cache', '母版', work), '母版', work, { now: o.now });
      if (needMasterKeep) plan.media.push(...planMedia(mediaScan.media, keep, { now: o.now, recentDays: o.recentDays, liveKeys: liveKeys.get(work) }));
      if (isWanted('旧母版')) plan.legacyMedia.push(...planLegacyMedia(mediaScan.legacyMedia, keep, { now: o.now, recentDays: o.recentDays }));
      if (isWanted('残留')) plan.tempFiles.push(...planTemp(mediaScan.tempFiles, o.now));
      if (mediaScan.unknownFiles.length) plan.unknownGroups.push({ 位置: `cache/母版/${work}`, entryList: mediaScan.unknownFiles.map((f) => ({ ...f, name: path.relative(dataPath('cache', '母版', work), f.path) })) });
    }
    // 只要了去重、没要删的那一种：那一种的都按留算
    plan.media = plan.media.map((f) => (isWanted(f.kind) || f.reason.length ? f : { ...f, reason: [{ type: '算不出' as const, note: `这次没选 ${f.kind}` }] }));
  }

  if (isWanted('残留')) plan.打包 = scanBundles(o.now);
  if (isWanted('残留')) plan.staging = planStaging(scanStaging(stagingRoot(), config('主机')), o.now);
  if (isWanted('草稿')) plan.drafts = planDraftDir(draftRoot(), { now: o.now, hours: o.draftHours, days: o.draftDays, references: () => previewDraftRefs() });
  if (isWanted('运行记录')) plan.runRecords = planRunRecords(runLogDir(), { now: o.now, days: o.runRecordDays });
  // 区域源 读时记用过；按区域 sha 寻址，一个文件一个文件算
  if (isWanted('列段')) plan.columnSegs = planDrafts(listDir(dataPath('cache', '列段')).flatMap((d) => listDir(d.path)), { now: o.now, days: o.columnSegDays });
  if (isWanted('区段网格')) {
    const meshRoot = dataPath('cache', '区段网格');
    const meshFiles = listDir(meshRoot)
      .flatMap((verDir) => (fs.statSync(verDir.path).isDirectory() ? listDir(verDir.path) : []))
      .flatMap((shardDir) => (fs.statSync(shardDir.path).isDirectory() ? listDir(shardDir.path) : []));
    plan.sectionMeshes = planDrafts(meshFiles, { now: o.now, days: o.sectionMeshDays ?? defaultDays.sectionMesh });
  }
  if (isWanted('逐帧校验')) plan.frameCheckImages = planFrameCheckImages(dataPath('run', '逐帧校验'), o);
  if (isWanted('剪辑截')) {
    const scan = scanCutPieces(dataPath('cache', '剪辑截'), dataRoot(), o.work);
    plan.cutPieces = planCutPieces(scan.entries, { now: o.now, days: o.cutPieceDays });
    if (scan.unknownFiles.length) plan.unknownGroups.push({ 位置: 'cache/剪辑截', entryList: scan.unknownFiles });
  }

  if (isWanted('webpack')) {
    const mainDir = path.resolve(mainCheckout());
    const maxEntryBytes = o.webpackMaxBytes ?? defaultWebpackMaxBytes;
    for (const checkout of allCheckouts()) {
      const webpackCacheDir = path.join(checkout, 'node_modules', '.cache', 'webpack');
      if (!fs.existsSync(webpackCacheDir)) continue;
      const currentVersion = installedRemotionVersion(checkout);
      const webpackScan = scanWebpack(webpackCacheDir, currentVersion);
      // 主检出每环境保底留最近 1 份（别的作品在 webpackDays 内用过的仍按「近期」留）；worktree 超过 webpackDays 没用过不再保底占盘
      const keepPerEnv = path.resolve(checkout) === mainDir ? 1 : 0;
      plan.webpack.push({ root: webpackCacheDir, currentVersion, entryList: planWebpack(webpackScan.entryList, { currentVersion, now: o.now, days: o.webpackDays, keepPerEnv, maxEntryBytes }) });
      if (webpackScan.unknownEntries.length) plan.unknownGroups.push({ 位置: webpackCacheDir, entryList: webpackScan.unknownEntries });
    }
  }

  if (isWanted('发布')) {
    // 各检出的工作区（没提交的锁也算）各作品；不看 --work（地形 tar 几部作品可能共用）
    const workRoots = allCheckouts().flatMap((checkout) => {
      try {
        return [...listWorks(checkout)].map(([work, workRoot]) => [`${checkoutLabel(checkout)} ${work}`, workRoot] as const);
      } catch (e) {
        warn(`读不出 ${checkout} 的作品表（${(e as Error).message}），它的发布锁没算进去`);
        return [];
      }
    });
    const refs = collectReleaseRefs(workRoots);
    for (const x of refs.unreadable) warn(`发布锁读不出，发布附件整类都留：${x}`);
    const scan = scanReleaseDir(releaseDir(dataRoot()));
    plan.release = planReleaseFiles(scan, refs, { now: o.now, days: o.recentDays });
    if (scan.unknownFiles.length) plan.unknownGroups.push({ 位置: 'cache/发布', entryList: scan.unknownFiles });
  }

  if (isWanted('旧地形')) {
    // 收集主检出与所有 worktree 的地形版本表与作品发布锁；任一处读不出就整类留着，不看 --work
    const discovered = discoverCheckoutsStrict();
    const unreadable = [...discovered.unreadable];
    const sources: TerrainCheckoutSource[] = discovered.checkouts.map((checkout) => {
      const label = checkoutLabel(checkout);
      let workRoots: (readonly [string, string])[] = [];
      try {
        workRoots = [...listWorks(checkout)].map(([work, workRoot]) => [`${label} ${work}`, workRoot] as const);
      } catch (e) {
        unreadable.push(`${label} 的作品表读不出（${(e as Error).message}）`);
      }
      return { label, checkoutRoot: checkout, workRoots };
    });
    const refs = collectTerrainRefs(sources, unreadable);
    for (const x of refs.unreadable) warn(`地形版本表或发布锁读不出，旧地形整类都留：${x}`);
    const scan = scanTerrainDir(terrainRoot());
    plan.oldTerrain = planTerrainVersions(scan, refs, { now: o.now, days: o.recentDays });
    if (scan.unknownEntries.length) plan.unknownGroups.push({ 位置: 'terrain', entryList: scan.unknownEntries });
  }

  if (isWanted('旧交付')) {
    const knownWorks = new Set(listWorks().keys());
    const scan = scanDeliveriesDir(dataPath('交付'), o.work);
    const unknownWorks = [...new Set(scan.deliveries.map((d) => d.work).filter((w) => !knownWorks.has(w)))].sort();
    for (const w of unknownWorks) warn(`交付/ 下有作品「${w}」，代码里没有这部作品（私有的没登记、或在别的分支上），它的交付夹整个留着`);
    plan.deliveries = planDeliveries(scan.deliveries, knownWorks, { now: o.now, recentDays: o.recentDays, deliveryKeep: o.deliveryKeep });
    if (scan.unknownEntries.length) plan.unknownGroups.push({ 位置: '交付', entryList: scan.unknownEntries });
  }

  if (extra.reportOnly !== false) {
    for (const [posDir, purpose] of Object.entries(reportOnlyDirs)) {
      const p = path.join(dataRoot(), ...posDir.split('/'));
      if (fs.existsSync(p)) plan.reportOnly.push({ 位置: posDir, purpose: purpose, size: dirSize(p) });
    }
    plan.unknownGroups.push({ 位置: 'run', entryList: unrecognizedEntries(runDir(), runKnownNames) }, { 位置: 'cache', entryList: unrecognizedEntries(dataPath('cache'), cacheKnownNames) });
  }
  plan.unknownGroups = plan.unknownGroups.filter((x) => x.entryList.length);

  if (isWanted('去重')) {
    const ledger = readLedger(dedupLedgerFile());
    const shaCache = new ShaCache(shaCacheFile(), dataRoot());
    // 克隆不了的平台连 sha 也不算：同大小的有几十 GB，算了也只是报个做不了的数
    const includeTerrain = !o.work.length;
    if (canClone()) {
      const dupGroups = await findDuplicates(dedupTargets(plan, !includeTerrain), ledger, relativeDataKey, { progress: onProgress, extraDeletes: pendingDeleteByInode(plan), shaCache: shaCache });
      shaCache.存();
      plan.dedupePlan = { group: dupGroups, ledger, canDedupe: true, sha: shaCache.stats, includeTerrain };
    } else plan.dedupePlan = { group: [], ledger, canDedupe: false, sha: shaCache.stats, includeTerrain };
  }
  return plan;
};

export type ExecResult = { deletedCount: number; deletedSize: number; skipped: string[]; failed: string[]; cloneCount: number; cloneSavedBytes: number };

const dayMs = 24 * 3600 * 1000;

/** 照计划删、克隆。删之前再看一眼：文件这会儿又被改过（近期天数内；草稿、运行记录照各项的 keepMs）就跳过；去重在删完以后按现状重找一遍（sha 用账本里的，不重算） */
export const runReclaim = async (plan: ReclaimPlan, o: Pick<ReclaimOptions, 'recentDays' | 'webpackDays' | 'columnSegDays' | 'sectionMeshDays' | 'frameCheckDays' | 'cutPieceDays'>, now = Date.now()): Promise<ExecResult> => {
  const r: ExecResult = { deletedCount: 0, deletedSize: 0, skipped: [], failed: [], cloneCount: 0, cloneSavedBytes: 0 };
  const removeFile = (p: string, byteSize: number, isRecent: (modifiedAt: number) => boolean, recursive: boolean) => {
    try {
      if (!fs.existsSync(p)) return;
      const modifiedAt = recursive ? latestModifiedAt(p, 3) : fs.statSync(p).mtimeMs;
      if (isRecent(modifiedAt)) {
        r.skipped.push(`${p}（刚改过）`);
        return;
      }
      fs.rmSync(p, { recursive: recursive, force: true, maxRetries: 3 });
      r.deletedCount++;
      r.deletedSize += byteSize;
    } catch (e) {
      r.failed.push(`${p}：${(e as Error).message}`);
    }
  };
  const withinDays = (days: number) => (modifiedAt: number) => now - modifiedAt < days * dayMs;
  for (const f of plan.media) if (!f.reason.length) removeFile(f.path, f.size, withinDays(o.recentDays), false);
  for (const f of plan.legacyMedia) if (!f.reason.length) removeFile(f.path, f.size, withinDays(o.recentDays), false);
  const psOutput = plan.打包.some(d => !d.reason.length) ? 读进程() : '';
  for (const d of plan.打包) if (!d.reason.length) {
    try {
      const st = fs.lstatSync(d.path, { throwIfNoEntry: false });
      if (!st) continue;
      if (!st.isDirectory()) { r.skipped.push(`${d.path}（不再是打包目录）`); continue; }
      const reasons = bundleKeepReasons({ path: d.path, modifiedAt: latestModifiedAt(d.path, 3) }, now, psOutput);
      if (reasons.length) { r.skipped.push(`${d.path}（${reasons.map(x => x.note).join('、')}）`); continue; }
      removeBundles(d.path);
      r.deletedCount++;
      r.deletedSize += d.size;
    } catch (e) { r.failed.push(`${d.path}：${(e as Error).message}`); }
  }
  for (const f of plan.tempFiles) if (!f.reason.length) removeFile(f.path, f.size, withinDays(1), false);
  // 计划算完到删之间可能有人开始烘焙同一个包：删前再看一眼锁
  for (const d of plan.staging) if (!d.reason.length) removeFile(d.path, d.size, (modifiedAt) => withinDays(1)(modifiedAt) || isLockHeld(`${d.path}.写入.lock`, config('主机')), true);
  for (const d of plan.drafts) if (!d.reason.length) removeFile(d.path, d.size, (modifiedAt) => now - modifiedAt < d.keepMs, true);
  for (const f of plan.runRecords) if (!f.reason.length) removeFile(f.path, f.size, (modifiedAt) => now - modifiedAt < f.keepMs, false);
  for (const d of plan.columnSegs) if (!d.reason.length) removeFile(d.path, d.size, withinDays(o.columnSegDays), false);
  for (const d of plan.sectionMeshes ?? []) if (!d.reason.length) removeFile(d.path, d.size, withinDays(o.sectionMeshDays ?? defaultDays.sectionMesh), false);
  for (const d of plan.frameCheckImages) if (!d.reason.length) removeFile(d.path, d.size, withinDays(o.frameCheckDays), true);
  // 小片删前再看：这期间又被命中过（修改时间新了），源切片也还在（命中时改记了新路径）就留；mp4 删掉了才删旁边的 .json
  for (const f of plan.cutPieces) if (!f.reason.length) {
    removeFile(f.path, f.size, f.type === '残留' ? withinDays(1) : (modifiedAt) => withinDays(o.cutPieceDays)(modifiedAt) && !cutPieceSliceGone(f.metaPath, dataRoot()), false);
    if (f.metaPath && !fs.existsSync(f.path)) fs.rmSync(f.metaPath, { force: true });
  }
  for (const w of plan.webpack) {
    for (const e of w.entryList) {
      if (!e.reason.length) {
        const guard = e.hash === null ? () => false : e.overLimit ? (modifiedAt: number) => now - modifiedAt < webpackActiveGuardMs : withinDays(o.webpackDays);
        removeFile(e.path, e.size, guard, true);
      }
    }
  }
  for (const f of plan.release) if (!f.reason.length) removeFile(f.path, f.size, withinDays(f.path.endsWith('.tar') ? o.recentDays : 1), false);
  for (const d of plan.oldTerrain) if (!d.reason.length) removeFile(d.path, d.size, withinDays(o.recentDays), true);
  for (const d of plan.deliveries) if (!d.reason.length) removeFile(d.path, d.size, withinDays(o.recentDays), true);
  if (plan.dedupePlan?.canDedupe && plan.dedupePlan.group.length) {
    const shaCache = new ShaCache(shaCacheFile(), dataRoot());
    const targets = dedupTargets(plan, plan.dedupePlan.includeTerrain === false).filter((f) => fs.existsSync(f.path));
    const dupGroups = await findDuplicates(targets, plan.dedupePlan.ledger, relativeDataKey, { shaCache: shaCache });
    const d = executeDedup(dupGroups, plan.dedupePlan.ledger, relativeDataKey);
    r.cloneCount = d.cloneCount;
    r.cloneSavedBytes = d.省;
    r.failed.push(...d.failed);
    writeLedger(dedupLedgerFile(), plan.dedupePlan.ledger);
    shaCache.存();
  }
  return r;
};
