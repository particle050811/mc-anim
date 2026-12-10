// film、still、studio 开跑前自动跑 anim cues：段框架的段生成的 声音表.生成.ts、声音地址.生成.ts 和 段.ts 的 cue 对不上就重新生成（变了才写）。
// 为什么自动生成、不是报错让人去跑：这两份文件只由 段.ts、场时间线、资产锁、台词.toml 和字节算出来，人去跑也是同一条命令、同一个结果；
// 报错的话 studio 起不来、改一声就要多敲一条命令。写了哪份会打出来（进 Git，git diff 看得见），anim check 照样核对。
// 按 esbuild metafile 精确记录每段 段.ts 的全部依赖文件（含场时间线、跨段上一段、两份生成文件）与资产锁/台词签名到 cache/cues快检.json：
// 依赖文件未变时逐个 stat 校验通过即跳过（25 段总耗时从 ~41 秒降到 ~15 毫秒）；任一依赖有改动时仅重跑受影响的段。
// 必须在 清单/清单.ts 的 全部段 之前跑：声音表过期时 放() 直接抛错，全部段 连加载都过不去。
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { codeRoot, relativeToCodeRoot } from '../环境/路径.ts';
import { workRoot } from '../环境/作品.ts';
import { dataPath, dataRoot } from '../环境/配置.ts';
import { readWorkAssetLock } from '../资产/资产锁.ts';
import { readLineTable } from '../合成/台词落点.ts';
import type { ManifestEntry } from '../../engine/段/清单条目.ts';
import type { SegmentDef } from '../../engine/段/段定义.ts';
import { freshExecWithMeta, generateSeg, isFrameworkSegDir, soundTableFile, soundUrlFile, type GenerateEnv } from './生成.ts';
import { getAudioMeasure } from './音频数.ts';

type WorkManifest = { manifest: readonly ManifestEntry[]; segDir: (segKey: string) => string };

export type AutoResult = { written: string[]; failed: Map<string, string> };

type DepStat = { path: string; size: number; mtimeMs: number };
type CuesCacheEntry = { assetLockSig: string; lineTableSig: string; prevSegKey: string | null; deps: DepStat[] };
type CuesCache = { format: number; entries: Record<string, CuesCacheEntry> };

const cacheFormat = 1;
const cuesCacheFile = () => dataPath('cache', 'cues快检.json');

const statFile = (p: string): DepStat | null => {
  try {
    const st = fs.statSync(p);
    return st.isFile() ? { path: p, size: st.size, mtimeMs: Math.trunc(st.mtimeMs) } : null;
  } catch {
    return null;
  }
};

const readCuesCache = (file: string): CuesCache => {
  try {
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8')) as CuesCache;
    if (parsed?.format === cacheFormat && parsed.entries && typeof parsed.entries === 'object') return parsed;
  } catch {
    // 首次或损坏时重建
  }
  return { format: cacheFormat, entries: {} };
};

const writeCuesCache = (file: string, cache: CuesCache) => {
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const tmp = `${file}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(cache), 'utf8');
    fs.renameSync(tmp, file);
  } catch {
    // 写快检缓存失败不影响渲染
  }
};

const isCacheHit = (entry: CuesCacheEntry | undefined, segDir: string, assetLockSig: string, lineTableSig: string, prevSegKey: string | null): boolean => {
  if (!entry || entry.assetLockSig !== assetLockSig || entry.lineTableSig !== lineTableSig || entry.prevSegKey !== prevSegKey || !entry.deps.length) return false;
  const tablePath = path.resolve(segDir, soundTableFile);
  const urlPath = path.resolve(segDir, soundUrlFile);
  if (!entry.deps.some((d) => d.path === tablePath) || !entry.deps.some((d) => d.path === urlPath)) return false;
  for (const dep of entry.deps) {
    const cur = statFile(dep.path);
    if (!cur || cur.size !== dep.size || cur.mtimeMs !== dep.mtimeMs) return false;
  }
  return true;
};

/** 所选作品里段框架的段逐个校验/生成一遍（未变跳过，变了才写）；出错的不抛，记进 failed（段键 → 原因），由调用的命令决定要不要停 */
export const runCuesBeforeRender = async (o: { log?: (line: string) => void } = {}): Promise<AutoResult> => {
  const log = o.log ?? ((x: string) => console.error(x));
  const root = codeRoot();
  const workDir = workRoot();
  const m = (await import(pathToFileURL(path.join(workDir, '清单.ts')).href)) as WorkManifest;
  const segDirOf = (segKey: string) => path.join(workDir, ...m.segDir(segKey).split('/'));
  const frameworkSegs = m.manifest.filter((t) => isFrameworkSegDir(segDirOf(t.key)));
  const autoResult: AutoResult = { written: [], failed: new Map() };
  if (!frameworkSegs.length) return autoResult;
  const assetLock = readWorkAssetLock(workDir);
  const lineTablePath = path.join(workDir, '台词.toml');
  const lineTable = readLineTable(lineTablePath);
  const assetLockSig = crypto.createHash('sha256').update(JSON.stringify(assetLock)).digest('hex').slice(0, 16);
  const lineStat = statFile(lineTablePath);
  const lineTableSig = lineStat ? `${lineStat.size}:${lineStat.mtimeMs}` : 'none';
  const cachePath = cuesCacheFile();
  const cache = readCuesCache(cachePath);
  let cacheDirty = false;
  const filmSegments = m.manifest.filter((t) => t.章 !== '核对');
  for (const t of frameworkSegs) {
    const segDir = segDirOf(t.key);
    const segFile = path.resolve(segDir, '段.ts');
    const i = filmSegments.findIndex((x) => x.key === t.key);
    const prevSegKey = i > 0 ? filmSegments[i - 1]!.key : null;
    if (isCacheHit(cache.entries[segFile], segDir, assetLockSig, lineTableSig, prevSegKey)) continue;
    const prevDeps: string[] = [];
    const prevSeg = async (): Promise<SegmentDef | undefined> => {
      if (!prevSegKey) return undefined;
      const { mod, inputs } = await freshExecWithMeta(path.join(segDirOf(prevSegKey), '段.ts'), root);
      prevDeps.push(...inputs);
      return mod.default as SegmentDef;
    };
    const env: GenerateEnv = { assetLock, lineTable, getMeasure: (id) => getAudioMeasure(id, assetLock[id], dataRoot()), prevSeg };
    try {
      const r = await generateSeg(segFile, root, env);
      if (r.changed.length) {
        const changedFiles = r.changed.map((f) => relativeToCodeRoot(path.join(segDir, f)));
        autoResult.written.push(...changedFiles);
        log(`✎ anim cues ${t.key}：段.ts 的 cue 和生成的文件对不上，重新生成了 ${r.changed.join('、')}`);
      }
      const allDeps = [...new Set([...r.deps, ...prevDeps])];
      const depStats = allDeps.map(statFile).filter((x): x is DepStat => x !== null);
      if (depStats.length === allDeps.length) {
        cache.entries[segFile] = { assetLockSig, lineTableSig, prevSegKey, deps: depStats };
        cacheDirty = true;
      }
    } catch (e) {
      delete cache.entries[segFile];
      cacheDirty = true;
      autoResult.failed.set(t.key, (e as Error).message);
    }
  }
  if (cacheDirty) writeCuesCache(cachePath, cache);
  return autoResult;
};

/** film、still 用：所选的段里有 cues 生成失败的就停（声音会放错），别的段失败只提醒 */
export const checkSelectedSegCues = (r: AutoResult, selected: readonly { key: string }[], log: (line: string) => void = (x) => console.error(x)) => {
  const selectedKeys = new Set(selected.map((s) => s.key));
  const failed = [...r.failed].filter(([k]) => selectedKeys.has(k));
  for (const [k, x] of r.failed) if (!selectedKeys.has(k)) log(`!! ${k} 的 anim cues 没跑通（这次没选它，先不管）：${x}`);
  if (failed.length) throw new Error(`段框架的段生成声音表失败，声音会放错：${failed.map(([k, x]) => `${k}：${x}`).join('；')}`);
};
