// anim world transcode：把现有地形包转成现行格式。只写新版本目录（版本是内容指纹），旧目录一个字节不动；转完核对过才登记。
// - 格式 4、5、6 → 7（去邻圈，用户 11-27 定）：区段编码不变，只是不存邻圈，重编码、重新学模型，不做可见变换（做过的照旧记在 包.json）；
//   核心格、k底、nz、海底层逐格核对。还没做可见变换的，转完再 transcode 一次做变换。
// - 格式 1、2、3，或还没做可见变换的现行格式：重编码、过可见变换（可见.ts），逐格比过（做了变换的另核格和网格，可见核对.ts）。
//   现行格式的包转出来和拿同一个存档重新 anim world bake 字节相同（区段先后、包.json 的写法都一样）；
//   格式 1～3 的旧包（32×32 区段）由 区段源.ts 拼成 64×64，k底 以下多一截填充方块，和直接烘不逐字节一样，但格子在旧区段存到的范围里逐格相同。
import fs from 'node:fs';
import os from 'node:os';
import { modelBytes, modelFileName } from '../../../engine/voxel/区段模型.ts';
import { trainPackModel } from './模型.ts';
import path from 'node:path';
import { Worker } from 'node:worker_threads';
import { loadVoxelLib } from '../体素库.ts';
import { release, newStaging, versionDir, registerTerrain, readTerrainTable, packManifest, type TerrainRecord, type TrimmedRecord } from '../版本.ts';
import { compareTrimmed, keepFileName, sha256, writeTrimmed } from '../裁级/裁剪.ts';
import type { SectionId } from '../../../engine/voxel/区段.ts';
import { packWorld } from '../声明.ts';
import { VisibleEnv, toRecord, recordCovers, type VisibleRecord, type VisibleSettings } from './可见.ts';
import { blockFiles } from './读区段.ts';
import { openSectionSource } from './区段源.ts';
import type { TrainingSections } from './训练暂存.ts';
import { packMapsEqual, readPackDoc, writePackDoc, type PackDoc } from './包信息.ts';
import type { TranscodeJob, TranscodeResult } from './转码工人.ts';

/** 默认工作线程数：留 2 核给系统和交互，最少 1 线程（烘焙预读、定稿转码、anim world transcode 共用） */
export const defaultThreads = () => Math.max(1, os.availableParallelism() - 2);

const runWorkers = async (jobs: TranscodeJob[], threads: number, onProgress: (done: number, total: number) => void, shared?: TrainingSections) => {
  const remaining = [...jobs], results: TranscodeResult[] = [], workers: Worker[] = [];
  const workerCount = Math.min(Math.max(1, Math.trunc(threads)), jobs.length);
  try {
    await Promise.all(
      Array.from({ length: workerCount }, () =>
        new Promise<void>((resolve, reject) => {
          // 每个工人只接收一次索引。行程是只读 SharedArrayBuffer，不随工人数和块数倍增。
          const w = new Worker(new URL('./转码工人.ts', import.meta.url), { workerData: shared });
          workers.push(w);
          w.on('error', reject);
          w.on('message', (m: { done?: true; 错?: string; result?: TranscodeResult }) => {
            if (m.错) return reject(new Error(m.错));
            if (m.result) {
              results.push(m.result);
              onProgress(results.length, jobs.length);
            }
            const task = remaining.shift();
            if (task) w.postMessage(task);
            else resolve();
          });
        }),
      ),
    );
  } finally {
    await Promise.all(workers.map((w) => w.terminate())); // 一个出错，别的也停：它们还在往暂存目录写
  }
  return results;
};

// 工人模块不能在主线程 import（它一载入就接 parentPort），所以不拿它的 空果，按第一个结果的键清零
const sumResults = (results: TranscodeResult[]) => {
  const sum = Object.fromEntries(Object.keys(results[0] ?? {}).map((k) => [k, 0])) as unknown as TranscodeResult;
  for (const b of results) for (const k of Object.keys(sum) as (keyof TranscodeResult)[]) if (k !== 'name') sum[k] += b[k];
  sum.name = '合计';
  return sum;
};

/** 包.json 的 可见：做过可见变换的包记着按什么做的（可见.ts 的 可见记录）；没有 = 原样。各格式都在 包.json 里 */
const readVisibleRecord = (dir: string) => (JSON.parse(fs.readFileSync(path.join(dir, '包.json'), 'utf8')) as { visible?: VisibleRecord }).visible ?? null;

/** 拼旧区段时 k底 以下补的方块：跟可见变换的填充（世界声明），没有声明用石头 */
const legacyFill = (visible: VisibleSettings | null) => visible?.fillBlock ?? 'minecraft:stone';

/** 原样带过去的文件：烘出来的包有 缺失.tsv，bake-far 的有航线索引（包.json 的 routeIndex），覆盖层两样都没有 */
const sideFiles = (dir: string) => {
  const routeIndex = (JSON.parse(fs.readFileSync(path.join(dir, '包.json'), 'utf8')) as { routeIndex?: string }).routeIndex;
  return ['缺失.tsv', ...(routeIndex ? [routeIndex] : [])].filter((f) => fs.existsSync(path.join(dir, f)));
};

/** 旧目录（格式 1～7）→ 新目录（现行格式）：块文件、包.json、粗图、缺失.tsv，区段重编码。给了 可见 就过可见变换，训练也拿变换后的格子学，包.json 记下 可见 */
export const transcodeDir = async (oldDir: string, newDir: string, threads: number = defaultThreads(), onProgress: (done: number, total: number) => void = () => {}, visible: VisibleSettings | null = null, shared?: TrainingSections) => {
  const voxelLib = await loadVoxelLib();
  const t0 = performance.now();
  const source = openSectionSource(voxelLib, oldDir, legacyFill(visible), shared);
  let trainingFull: ReturnType<typeof trainPackModel>, tileNames: string[];
  const doc = source.info, coarsestLevel = source.coarsestLevel;
  try {
    const env = visible ? new VisibleEnv(voxelLib, source, visible) : null;
    trainingFull = trainPackModel(source, env ? (d) => env.transform(d).d : undefined);
    tileNames = source.tiles();
  } finally {
    source.close();
  }
  const { model: sectionModel, ...training } = trainingFull;
  const modelTable = modelBytes(sectionModel);
  fs.writeFileSync(path.join(newDir, modelFileName), modelTable);
  const trainSec = (performance.now() - t0) / 1000, t1 = performance.now();
  const result = sumResults(await runWorkers(tileNames.map((fileName) => ({ action: '转' as const, oldDir, 新: newDir, name: fileName, visible, fill: legacyFill(visible) })), threads, onProgress, shared));
  writePackDoc(voxelLib, newDir, { ...doc, coarsestLevel, extra: { ...doc.extra, ...(visible ? { visible: toRecord(visible) } : {}) } });
  for (const f of sideFiles(oldDir)) fs.copyFileSync(path.join(oldDir, f), path.join(newDir, f));
  return { ...training, 训练秒: trainSec, transcodeSec: (performance.now() - t1) / 1000, modelBytesCount: modelTable.length, modelClassCount: sectionModel.classes, transformCounts: result };
};

/** 两边的包信息除格式（和 可见）外一样：元数据、最粗级、粗图逐格 */
const samePackDoc = (a: PackDoc, b: PackDoc, ignore: string[]) => {
  const meta = (d: PackDoc) => JSON.stringify({ ...d, format: 0, maps: null, extra: Object.fromEntries(Object.entries(d.extra).filter(([k]) => !ignore.includes(k))) });
  return meta(a) === meta(b) && packMapsEqual(a.maps, b.maps);
};

/** 从磁盘上两边各解一遍逐格比，不一样抛错；包信息除版本（和 可见）外也要一样。旧包可以是任何格式（旧格式拼成现行再比），新包是现行格式。
 *  给了 可见：新包要记着这份 可见，旧包的格子重做一遍变换再比，改了的区段另核格和网格 */
export const compareDirPerCell = async (oldDir: string, newDir: string, threads: number, onProgress: (done: number, total: number) => void = () => {}, visible: VisibleSettings | null = null) => {
  const side = sideFiles(oldDir);
  if (JSON.stringify(side) !== JSON.stringify(sideFiles(newDir))) throw new Error(`带的文件不一样：${side.join('、')} 对 ${sideFiles(newDir).join('、')}`);
  for (const f of side) if (!fs.readFileSync(path.join(oldDir, f)).equals(fs.readFileSync(path.join(newDir, f)))) throw new Error(`${f} 不一样`);
  const voxelLib = await loadVoxelLib(), source = openSectionSource(voxelLib, oldDir, legacyFill(visible));
  const blockFileNames = source.tiles();
  source.close();
  if (JSON.stringify(blockFiles(newDir)) !== JSON.stringify(blockFileNames)) throw new Error('两边的块文件不一样');
  if (!samePackDoc(readPackDoc(voxelLib, oldDir), readPackDoc(voxelLib, newDir), ['visible'])) throw new Error('包信息除版本、可见外不一样');
  if (visible && JSON.stringify(readVisibleRecord(newDir)) !== JSON.stringify(toRecord(visible))) throw new Error('新包 包.json 的 可见 和这次的设置不一样');
  return sumResults(await runWorkers(blockFileNames.map((fileName) => ({ action: '比' as const, oldDir, 新: newDir, name: fileName, visible, fill: legacyFill(visible) })), threads, onProgress));
};

/** outRoot：版本目录放 <outRoot>/<包>/<版本>，不放数据根 terrain/、不登记（试做的包用） */
export type TranscodeOptions = { 从?: string; noRegister?: boolean; outRoot?: string; threads: number; log: (s: string) => void };

/** 转一个版本：写新版本目录、逐格核对，不登记 */
const transcodeVersion = async (pack: string, oldVersion: string, o: TranscodeOptions) => {
  const oldDir = versionDir(pack, oldVersion);
  if (!fs.existsSync(oldDir)) throw new Error(`没有 ${oldDir}`);
  const voxelLib = await loadVoxelLib(), libFormat = voxelLib.sectionPack.formatVersion;
  if (!blockFiles(oldDir).length) throw new Error(`${oldDir} 里没有块文件，不是区段格式的包（主世界-116-远景 是整文件的高度、群系网格，不用转）`);
  // 覆盖层用底包的模型编码、包.json 记着配哪一版底包；单独转会和转好的底包不配套，模型也只能拿几段学
  const overlayBase = (JSON.parse(fs.readFileSync(path.join(oldDir, '包.json'), 'utf8')) as { overlay?: { base: string } }).overlay?.base;
  if (overlayBase) throw new Error(`${pack} 是作品覆盖层，跟着底包走：先转 ${overlayBase}，再 anim world bake-overlay ${overlayBase} --simulate-from <每一套> 重烘`);
  const probe = openSectionSource(voxelLib, oldDir), formatVersion = probe.format, blockFileNames = probe.tiles();
  probe.close();
  // 可见变换的设置跟着烘这个包的世界声明走；没有声明的包（旧项目烘的试验包）只换格式。格式 4～6 只去邻圈，不做变换
  const world = packWorld(pack), stripOnly = formatVersion >= 4 && formatVersion < libFormat;
  const visible: VisibleSettings | null = world && !stripOnly ? { fillBlock: world.visible.fillBlock, faithful: world.visible.faithful.map((b) => b.boxes) } : null;
  const priorRecord = readVisibleRecord(oldDir);
  if (priorRecord && visible && !recordCovers(priorRecord, toRecord(visible))) throw new Error(`${pack}/${oldVersion} 做过可见变换，世界声明 ${world!.displayName} 现在的保真范围或填充它没有：保真范围里埋着的格已经换掉了，要 anim world bake 从存档重烘`);
  if (formatVersion === libFormat && (priorRecord || !visible)) throw new Error(`${pack}/${oldVersion} 已经是格式 ${formatVersion}${priorRecord ? '、做过可见变换' : `，也没有世界声明（${pack} 不在 sourcing/worlds/ 的哪个 [[烘焙.包]] 里），不做可见变换`}，不用转`);
  if (visible) o.log(`${pack}：可见变换按 ${world!.displayName} 的声明，填充 ${visible.fillBlock}，保真范围 ${visible.faithful.length} 个盒`);
  else if (stripOnly) o.log(`${pack}：格式 ${formatVersion} → ${libFormat}，去邻圈重编码，不做可见变换${priorRecord ? '（做过的照旧记着）' : world ? '；还没做过，转完再 transcode 一次' : ''}`);
  else o.log(`${pack}：没有世界声明，只换格式，不做可见变换`);

  const staging = newStaging(pack);
  const progressFor = (label: string) => (done: number, total: number) => {
    if (done === total || done % 10 === 0) o.log(`  ${label} ${done}/${total} 个块文件`);
  };
  let version: string, dir: string, existed: boolean;
  let training: Awaited<ReturnType<typeof transcodeDir>>;
  try {
    const t0 = performance.now();
    training = await transcodeDir(oldDir, staging.dir, o.threads, progressFor('转'), visible);
    o.log(`  训练 ${training.样本数}/${training.sections} 区段 ${training.训练秒.toFixed(3)} 秒，模型 ${training.modelBytesCount} 字节（${training.modelClassCount} 类）；转码 ${training.transcodeSec.toFixed(3)} 秒`);
    if (visible) { const v = training.transformCounts; o.log(`  可见变换：改了 ${v.changedSectionCount} 个区段（保真范围里原样 ${v.保真段} 个）；封腔填 ${v.filledCount}、埋格换 ${v.buriedCount}、核心边换 ${v.核心边} 格`); }
    o.log(`  转完 ${((performance.now() - t0) / 1000).toFixed(0)} 秒`);
    ({ version: version, 目录: dir, existed } = o.outRoot ? release(pack, staging.dir, o.outRoot) : release(pack, staging.dir));
  } finally {
    staging.放();
  }

  const compareStart = performance.now();
  const result = await compareDirPerCell(oldDir, dir, o.threads, progressFor('逐格比'), visible);
  const verifySec = (performance.now() - compareStart) / 1000;
  const ratioPct = ((100 * result.新字节) / result.旧字节).toFixed(1);
  o.log(`${pack}：${oldVersion} → ${version}${existed ? '（这一版已经有了）' : ''}`);
  o.log(`  ${blockFileNames.length} 个块文件（现行）、${result.sections} 个区段、${result.cell} 格核心（非空气 ${result.非空气格}）逐格${visible ? '和重做一遍变换的' : ''}相同，读盘验证 ${verifySec.toFixed(3)} 秒`);
  if (visible) o.log(`  改了的 ${result.changedSectionCount} 个区段核过格（只换埋住的、封死的）和网格（${result.meshCheckCount} 个区段原样、改后各建一遍：前八组不变或只少腔壁，裙边只换贴图）`);
  o.log(`  区段字节 ${result.旧字节} → ${result.新字节}（${ratioPct}%），平均解一个区段 ${(result.decodeMs / result.sections).toFixed(3)} 毫秒（工人并行时测的，机器忙时偏大）`);

  const note = `anim world transcode 从 ${oldVersion} ${formatVersion === libFormat ? '过可见变换（只保真看得见的格子' : stripOnly ? `转成格式 ${libFormat}（去邻圈` : `转成格式 ${libFormat}（64×64 区段、每包状态条件模型${visible ? '，过可见变换' : ''}`}；.agents/memory/决策/0011-地形压缩.md）`;
  return { pack: pack, oldVersion, version: version, 目录: dir, existed, note, 块文件: blockFileNames.length, ...training, ...result, verifySec };
};

const parseKeepTable = (text: string): SectionId[] =>
  text.split('\n').filter(Boolean).map((l) => {
    const [L, i, j] = l.split('\t').map(Number) as [number, number, number];
    return { L, i, j };
  });

/** 裁过的包跟着完整包换：从转好的完整包照旧留表重裁（留表的区段号转码不变），再逐段比字节。完整包已逐格核过，裁过的包就逐格不变 */
const retrim = async (pack: string, old: TrimmedRecord, full: TerrainRecord, log: (s: string) => void): Promise<TrimmedRecord> => {
  const oldDir = versionDir(pack, old.version), fullDir = versionDir(pack, full.version);
  const keepText = fs.readFileSync(path.join(oldDir, keepFileName), 'utf8');
  if (sha256(keepText) !== old.keepSha256) throw new Error(`${oldDir} 的 ${keepFileName} 和登记的 keepSha256 对不上`);
  const { trimmed: _t, policies: _p, activePolicy: _a, policyFrom: _f, ...record } = full;
  const staging = newStaging(pack);
  try {
    const keepSha256 = await writeTrimmed(fullDir, { pack, record }, parseKeepTable(keepText), staging.dir, old.method);
    const v = release(pack, staging.dir);
    const check = await compareTrimmed(fullDir, v.目录);
    if (check.problems.length) throw new Error(`重裁的 ${v.目录} 和完整包逐段比对不一致：\n  ${check.problems.join('\n  ')}`);
    const m = await packManifest(v.目录);
    log(`  裁过的 ${old.version} → ${v.version}：从 ${full.version} 照旧留表重裁，逐段核对 ${check.checked} 段一致，${(old.size / 1e6).toFixed(1)} → ${(m.size / 1e6).toFixed(1)} MB`);
    return { ...old, version: v.version, from: full.version, keepSha256, ...m };
  } finally {
    staging.放();
  }
};

/** 登记项（完整包、模拟起级的各套、裁过的）整个换成转好的：每个完整版本转码逐格核对，裁过的从转好的完整包重裁 */
const transcodeRecord = async (pack: string, rec: TerrainRecord, made: Awaited<ReturnType<typeof transcodeVersion>>, o: TranscodeOptions): Promise<TerrainRecord> => {
  const next: TerrainRecord = { ...rec, version: made.version, source: `${rec.source}；${made.note}`, ...(await packManifest(made.目录)) };
  if (rec.trimmed) next.trimmed = await retrim(pack, rec.trimmed, next, o.log);
  if (rec.policies) {
    const policies: Record<string, TerrainRecord> = {};
    for (const [name, p] of Object.entries(rec.policies)) {
      o.log(`${pack}：模拟起级 ${name}`);
      policies[name] = await transcodeRecord(pack, p, await transcodeVersion(pack, p.version, o), o);
    }
    next.policies = policies;
  }
  return next;
};

export const transcodePack = async (pack: string, o: TranscodeOptions) => {
  const existing = readTerrainTable().pack[pack];
  const oldVersion = o.从 ?? existing?.version;
  if (!oldVersion) throw new Error(`地形包 ${pack} 没登记，用 --from <版本> 指定转哪一版`);
  const made = await transcodeVersion(pack, oldVersion, o);
  const shouldRegister = !o.noRegister && !o.outRoot && existing !== undefined && oldVersion === existing.version;
  if (shouldRegister && existing.version !== made.version) {
    registerTerrain(pack, await transcodeRecord(pack, existing, made, o));
    o.log('  已登记进 assets/地形版本.json（连同裁过的、各套模拟起级），要随代码提交');
  } else if (!shouldRegister) o.log(`  没登记（${o.outRoot ? `--to ${o.outRoot}` : o.noRegister ? '--no-register' : existing ? `--from 给的不是登记的版本 ${existing.version}` : '这个包不在 assets/地形版本.json 里'}）；裁过的、各套模拟起级只在登记时跟着转`);
  return made;
};
