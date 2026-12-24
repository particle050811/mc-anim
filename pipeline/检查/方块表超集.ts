// anim check「资产」里的一项：作品用 换用.toml 把全局体素方块表换成自己的附加表时，附加表得是全局表的超集（.agents/memory/取材/方块表.md「给方块表加模组方块」）。
// 区段包里存的是方块号、贴图号、面组号，全局表已有的号一变，旧地形画出来就是别的方块；sourcing/extract/关键帧方块.py 的 --基 保证只在后面追加，这里核它。
// 各作品都查（不只这次 --work 的那部）：全局表一换，受影响的是别的作品的附加表。字节不在本机的跳过、记进跳过。
import fs from 'node:fs';
import { decode } from 'fast-png';
import type { CheckContext, CheckReport } from '../源码/上下文.ts';
import { bytesPath, readAssetLock, readSwapTable, type AssetLock, type LockEntry } from '../资产/资产锁.ts';
import { dataRoot as configDataRoot } from '../环境/配置.ts';

/** 全局方块表的两件：表（json）和贴图竖条（png，16 像素宽、一张贴图 16 行） */
export const blockTableIds = { table: '数据/场景/关键帧/方块表', atlas: '贴图/场景/关键帧/方块表' } as const;

export type BlockTable = { '贴图': unknown[]; '面组': unknown[]; '方块': Record<string, unknown>; '变体'?: Record<string, unknown> };
export type Atlas = { width: number; height: number; channels: number; data: ArrayLike<number> };

const sameValue = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const listedSome = (xs: string[], n = 3) => `${xs.slice(0, n).join('、')}${xs.length > n ? ` 等 ${xs.length} 处` : ''}`;

/** 附加表对全局表的问题：贴图、面组、方块的号和内容都照旧（只许在后面追加），图集全局那几行像素不变；没问题是空的 */
export const supersetIssues = (base: { table: BlockTable; atlas: Atlas }, ext: { table: BlockTable; atlas: Atlas }): string[] => {
  const issues: string[] = [];
  for (const k of ['贴图', '面组'] as const) {
    const a = base.table[k] ?? [];
    const b = ext.table[k] ?? [];
    if (b.length < a.length) {
      issues.push(`${k}只有 ${b.length} 项，比全局表的 ${a.length} 项少`);
      continue;
    }
    const changed: string[] = [];
    for (let i = 0; i < a.length; i++) if (!sameValue(a[i], b[i])) changed.push(`第 ${i} 项`);
    if (changed.length) issues.push(`${k}的${listedSome(changed)}和全局表不一样（号变了，区段包里存的号会指到别的${k === '贴图' ? '贴图' : '面'}）`);
  }
  const baseStates = Object.keys(base.table['方块'] ?? {});
  const extStates = Object.keys(ext.table['方块'] ?? {});
  const missing = baseStates.filter((s) => !(s in (ext.table['方块'] ?? {})));
  if (missing.length) issues.push(`少了全局表的方块状态 ${listedSome(missing)}`);
  const changedStates = baseStates.filter((s) => s in (ext.table['方块'] ?? {}) && !sameValue(base.table['方块'][s], ext.table['方块'][s]));
  if (changedStates.length) issues.push(`方块状态 ${listedSome(changedStates)} 的面组、贴图和全局表不一样`);
  // 随机模型的候选（变体）：全局表有的，附加表要一模一样（候选的体素号排在真方块后面，网格按坐标挑的时候用）
  const baseVariants = base.table['变体'] ?? {}, extVariants = ext.table['变体'] ?? {};
  const changedVariants = Object.keys(baseVariants).filter((s) => !sameValue(baseVariants[s], extVariants[s]));
  if (changedVariants.length) issues.push(`方块状态 ${listedSome(changedVariants)} 的随机模型候选和全局表不一样`);
  const moved = baseStates.filter((s, i) => extStates[i] !== s);
  if (!missing.length && moved.length) issues.push(`方块状态的顺序变了（方块号跟着变）：${listedSome(moved)}`);
  if (ext.atlas.width !== base.atlas.width) issues.push(`图集宽 ${ext.atlas.width}，全局的是 ${base.atlas.width}`);
  else if (ext.atlas.height < base.atlas.height) issues.push(`图集高 ${ext.atlas.height}，比全局的 ${base.atlas.height} 矮`);
  else if (ext.atlas.channels !== base.atlas.channels) issues.push(`图集是 ${ext.atlas.channels} 通道，全局的是 ${base.atlas.channels} 通道`);
  else {
    const n = base.atlas.width * base.atlas.height * base.atlas.channels;
    const rowLength = base.atlas.width * base.atlas.channels;
    for (let i = 0; i < n; i++) {
      if (base.atlas.data[i] !== ext.atlas.data[i]) {
        const row = Math.floor(i / rowLength);
        issues.push(`图集第 ${row} 行（第 ${Math.floor(row / 16)} 张贴图）的像素和全局的不一样`);
        break;
      }
    }
  }
  return issues;
};

const readTable = (e: LockEntry, dataRoot: string) => JSON.parse(fs.readFileSync(bytesPath(e, dataRoot), 'utf8')) as BlockTable;
const readAtlas = (e: LockEntry, dataRoot: string): Atlas => decode(fs.readFileSync(bytesPath(e, dataRoot)));

/** 作品/ 下各部（加上这次查的那部）的 换用.toml：换了全局方块表的，附加表要是全局表的超集 */
export const checkBlockTableSupersets = (c: CheckContext, report: CheckReport, sharedLock: AssetLock) => {
  const dataRoot = c.dataRoot ?? configDataRoot();
  const workDirs = [...new Set([...c.file().filter((p) => /^作品\/[^/]+\/换用\.toml$/.test(p)).map((p) => p.slice(0, -'/换用.toml'.length)), c.workDir])].sort();
  const base = { table: sharedLock[blockTableIds.table], atlas: sharedLock[blockTableIds.atlas] };
  let cachedBase: { table: BlockTable; atlas: Atlas } | undefined;
  for (const dir of workDirs) {
    const swapFile = `${dir}/换用.toml`;
    if (!c.exists(swapFile)) continue;
    let swaps: Map<string, string>;
    try {
      swaps = new Map(readSwapTable(c.absPath(dir)));
    } catch (e) {
      report.错((e as Error).message, swapFile);
      continue;
    }
    const tableId = swaps.get(blockTableIds.table);
    const atlasId = swaps.get(blockTableIds.atlas);
    if (!tableId && !atlasId) continue;
    if (!tableId || !atlasId) {
      report.错(`方块表和图集要一起换：只换了 ${tableId ? blockTableIds.table : blockTableIds.atlas}`, swapFile);
      continue;
    }
    if (!base.table || !base.atlas) {
      report.错(`全局方块表 ${blockTableIds.table}、${blockTableIds.atlas} 不在共用资产锁里，换不了`, swapFile);
      continue;
    }
    const workLock = readAssetLock(c.absPath(`${dir}/资产锁`));
    const ext = { table: workLock[tableId] ?? sharedLock[tableId], atlas: workLock[atlasId] ?? sharedLock[atlasId] };
    if (!ext.table || !ext.atlas) continue; // 不在锁里由 套换用、打包报
    const missingBytes = [base.table, base.atlas, ext.table, ext.atlas].filter((e) => !fs.existsSync(bytesPath(e, dataRoot)));
    if (missingBytes.length) {
      report.skipped.push(`${dir} 的附加方块表是不是全局表的超集：本机缺 ${missingBytes.length} 件字节（anim assets pull）`);
      continue;
    }
    cachedBase ??= { table: readTable(base.table, dataRoot), atlas: readAtlas(base.atlas, dataRoot) };
    const issues = supersetIssues(cachedBase, { table: readTable(ext.table, dataRoot), atlas: readAtlas(ext.atlas, dataRoot) });
    for (const q of issues) report.错(`附加方块表 ${tableId}、${atlasId} 不是全局表的超集：${q}（附加表要用 sourcing/extract/关键帧方块.py --基 在全局表后面追加，全局表换过就重跑配方）`, swapFile);
    if (!issues.length) report.infoLines.push(`${dir} 的附加方块表是全局表的超集（全局 ${cachedBase.table['贴图'].length} 张贴图、${Object.keys(cachedBase.table['方块']).length} 种方块状态照旧）`);
  }
};
