// 随仓库发的字节（用户 10-25 定「这个渲片用到的贴图 音频都放上去」，见 .agents/memory/决策/0005-随仓库发字节.md）：
// <作品根>/字节/<sha 前两位>/<sha256>[.gz] 只放 <作品根>/随仓库.toml 列的段渲片要用的非私有资产（用户点名的范围，不扩大），布局同数据根 store/，按内容寻址。
// 可压缩的字节（如大 JSON 方块表）由 vendor 存成确定性 .gz（固定 gzip 头 mtime=0、OS=0xff，跨平台逐字节一致），文件名仍用原始未压缩内容的 sha256；
// 补字节（fillBytes）透明解压并核对解压后 sha256，写进数据根 store/ 的永远是未压缩原始字节，段指纹不受任何影响。
// 集合按当前代码现算：这些段的 画面、段.ts、设置.ts、作品外壳（和段指纹同一组入口）沿依赖图走到的 asset:，加 cue 里的资产、台词的配音，
// 加 anim film 自己要读的（音效起音；有台词时字幕卡的像素字）。可见性是私有的一律不带：私有配乐缺了换静音（资产/私有配乐.ts）。
// 字节在 私有/ 库、可见性已改成公开的（用户 11-13 定全部公开，库不搬，见 .agents/memory/决策/0017-全部公开.md）记进 私有库件：随仓库的 字节/ 只放 store 布局，不带它们，挂 Release 的带。
// 选了材质包的段按它的选用取字节（材质包.toml，资产锁.ts 套材质包）：带的是换过的那份；环境变量的试样不算。
// 同一个包里别的段（核对段等）import、又不在集合里的字节，公开仓库没有，打包时换成占位（缺字节.ts）。
// anim assets vendor 照它重写 字节/（从数据根 store 拷、逐件核 sha），anim check 核对 字节/ 和集合一致；
// anim film/still/studio 开头 补字节：字节/ 里数据根 store/ 还没有的核过 sha 补进去（未压缩件用 APFS 克隆，.gz 解压写入），已有的不动。
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { parse } from 'smol-toml';
import { closure, type CheckContext } from '../源码/上下文.ts';
import { readContent, readLineTable } from '../源码/内容.ts';
import { readAssetRegistryBoth } from '../资产/资产表.ts';
import { pixelFontAsset } from '../合成/字幕卡.ts';
import { hintMissingRelease } from './发布锁.ts';
import { bytesPath, applySwap, applyResourcePack, resourcePackSelectionKey, readResourcePackSelection, type AssetLock, type LockEntry } from '../资产/资产锁.ts';

export const repoTableName = '随仓库.toml';
export const bytesDirName = '字节';
export const bytesDir = (workRoot: string) => path.join(workRoot, bytesDirName);

const bufferSha = (b: Buffer) => crypto.createHash('sha256').update(b).digest('hex');
const fileSha = (f: string) => bufferSha(fs.readFileSync(f));
const bytesEntryPattern = /^([0-9a-f]{2})\/([0-9a-f]{64})(\.gz)?$/;
/** gzip 压缩后体积不到原始 90% 且至少省 256 字节时存 .gz；已压缩的 png/ogg/m4a 保持原样不增耗 */
const gzipMaxRatio = 0.9;
const gzipMinSavingsBytes = 256;

/** RFC 1952 确定性 gzip：清零头里的 mtime（4..7 字节）并将 OS 字节（第 9 字节）设为 0xff，确保 macOS/Linux/Windows 输出逐字节一致 */
const deterministicGzip = (raw: Buffer): Buffer => {
  const gz = zlib.gzipSync(raw, { level: 9 });
  if (gz.length >= 10) {
    gz[4] = 0;
    gz[5] = 0;
    gz[6] = 0;
    gz[7] = 0;
    gz[9] = 0xff;
  }
  return gz;
};

const chooseVendorPayload = (raw: Buffer): { gz: boolean; bytes: Buffer } => {
  const gz = deterministicGzip(raw);
  if (gz.length < raw.length * gzipMaxRatio && raw.length - gz.length >= gzipMinSavingsBytes) {
    return { gz: true, bytes: gz };
  }
  return { gz: false, bytes: raw };
};

const readVendorRaw = (filePath: string, isGz: boolean): Buffer => {
  const disk = fs.readFileSync(filePath);
  return isGz ? zlib.gunzipSync(disk) : disk;
};

/** 随仓库.toml：段 = [段键或章, …]（章写成字符串，如 "2"；「全部」是清单里的每一段） */
export const readRepoManifest = (text: string): { segment: string[] } => {
  const doc = parse(text) as { segment?: unknown };
  if (!Array.isArray(doc.segment) || !doc.segment.length || doc.segment.some((x) => typeof x !== 'string' || !x)) throw new Error(`${repoTableName} 要写 "segment" = ["<段键或章>", …]（章也写成字符串）`);
  return { segment: doc.segment as string[] };
};

export type BundledItem = { entry: LockEntry; ids: string[] };
export type BundleSet = {
  /** sha256 → 锁条目和引用它的 id（几个 id 同一份字节只放一份） */
  files: Map<string, BundledItem>;
  /** 用到了、但可见性是私有、不带的 id */
  privateFiles: string[];
  /** 字节在 私有/ 库、可见性不是私有的（旧私有改公开、按 cue 现取的配乐）：sha256 → 条目和 id；只挂 Release 发 */
  privateLibItems: Map<string, BundledItem>;
  /** 这些段声明的地形包（随仓库不带，挂 Release 的才发，见 发布.ts） */
  terrain: string[];
  /** 选中的段键 */
  segKeys: string[];
  issues: string[];
};

/** 按 随仓库.toml 的段现算要随仓库发的资产（用 anim check 的依赖图和纯模块执行结果） */
export const computeRepoBundle = async (c: CheckContext, selectors: string[]): Promise<BundleSet> => {
  const bundleSet: BundleSet = { files: new Map(), privateFiles: [], privateLibItems: new Map(), segKeys: [], terrain: [], issues: [] };
  const parsedContent = await readContent(c);
  if ('errors' in parsedContent) {
    bundleSet.issues.push(parsedContent.errors);
    return bundleSet;
  }
  const depGraph = await c.depGraph();
  if (depGraph.errors.length) bundleSet.issues.push(`依赖图不全（打包失败 ${depGraph.errors.length} 处），随仓库的集合算不全，先修好 anim check 的 结构`);
  // 「全部」= 清单里的每一段（用户 11-13 定全部公开，以后加章不用再改表）
  const matchesSeg = (s: { key: string; 章: number | '核对' }, x: string) => x === '全部' || x === s.key || x === String(s.章);
  for (const x of selectors) if (!parsedContent.segments.some((s) => matchesSeg(s, x))) bundleSet.issues.push(`${repoTableName} 的「${x}」没对上清单里的段（只认段键、章或「全部」）`);
  const lockPair = c.assetLocks();
  const workRoot = c.absPath(c.workDir);
  // 换用.toml 换过的 id 拿的是作品那件的字节（和打包一样，资产锁.ts 读作品资产锁），发的也得是那件
  const assetLock: AssetLock = applySwap({ ...lockPair.作品, ...lockPair.共用 }, workRoot);
  const entries = readAssetRegistryBoth(workRoot, c.absPath('assets/registry')).entryMap;
  const appliedCache = new Map<string, AssetLock | null>();
  /** 这一段的选用下的锁；覆盖层锁没建、过期的记成问题，返回 null */
  const segmentLock = (segKey: string) => {
    const packSelection = readResourcePackSelection(workRoot, '', '', segKey);
    const k = resourcePackSelectionKey(packSelection);
    if (!appliedCache.has(k)) {
      try {
        appliedCache.set(k, applyResourcePack(assetLock, workRoot, packSelection));
      } catch (e) {
        bundleSet.issues.push((e as Error).message);
        appliedCache.set(k, null);
      }
    }
    return appliedCache.get(k)!;
  };
  /** id → 用到它的段的锁（材质包按段选时同一个 id 在不同段可以是不同的字节） */
  const usedBy = new Map<string, Set<AssetLock>>();
  const addUse = (id: string, l: AssetLock) => usedBy.set(id, (usedBy.get(id) ?? new Set()).add(l));
  const voiceById = new Map((readLineTable(c) ?? []).map((t) => [t.id, t.voice]));
  let hasLine = false;
  for (const s of parsedContent.segments.filter((s) => selectors.some((x) => matchesSeg(s, x)))) {
    bundleSet.segKeys.push(s.key);
    if (!s.definition) {
      bundleSet.issues.push(`${s.key}：${s.errors ?? '段.ts 读不出来'}`);
      continue;
    }
    const l = segmentLock(s.key);
    if (!l) continue;
    for (const terrainName of s.definition.terrain) if (!bundleSet.terrain.includes(terrainName)) bundleSet.terrain.push(terrainName);
    const entries = [`${s.目录}/画面.tsx`, s.segmentFile, 'engine/段/设置.ts', c.workPath('index.ts'), ...(s.definition.overlay ?? []).map((l) => `${s.目录}/${l.entry}`)];
    for (const f of closure(depGraph, entries.filter((p) => depGraph.edges.has(p)))) for (const id of depGraph.asset.get(f) ?? []) addUse(id, l);
    for (const cue of s.definition.sound ?? []) {
      if (cue.asset !== undefined) addUse(cue.asset, l);
      else {
        hasLine = true;
        const id = voiceById.get(cue.lines);
        if (id) addUse(id, l);
      }
    }
  }
  // 不经 cue 引用、直接按 id 读的：有台词时字幕卡的像素字
  if (hasLine && assetLock[pixelFontAsset]) addUse(pixelFontAsset, assetLock);
  bundleSet.terrain.sort();
  for (const id of [...usedBy.keys()].sort()) {
    for (const l of usedBy.get(id)!) {
      const entry = l[id];
      if (!entry) {
        bundleSet.issues.push(`「${id}」不在资产锁里`);
        break;
      }
      if (entries.get(id)?.visibility === '私有') {
        if (!bundleSet.privateFiles.includes(id)) bundleSet.privateFiles.push(id);
        continue;
      }
      const shaMap = entry.lib === '私有' ? bundleSet.privateLibItems : bundleSet.files;
      const existing = shaMap.get(entry.sha256);
      if (!existing) shaMap.set(entry.sha256, { entry, ids: [id] });
      else if (!existing.ids.includes(id)) existing.ids.push(id);
    }
  }
  return bundleSet;
};

/** 字节/ 下现有的文件：相对 字节/ 的正斜杠路径 → 绝对路径 */
const existingBytes = (dir: string): Map<string, string> => {
  const out = new Map<string, string>();
  const walk = (rel: string[]) => {
    for (const e of fs.readdirSync(path.join(dir, ...rel), { withFileTypes: true })) {
      if (e.isDirectory()) walk([...rel, e.name]);
      else out.set([...rel, e.name].join('/'), path.join(dir, ...rel, e.name));
    }
  };
  if (fs.existsSync(dir)) walk([]);
  return out;
};

/** 字节/ 里一件该在的相对路径 */
const bytesRelPath = (sha: string, gz = false) => `${sha.slice(0, 2)}/${sha}${gz ? '.gz' : ''}`;

export type CompareResult = { added: string[]; changed: string[]; removed: string[]; fileCount: number; size: number; diskSize?: number };

/** 字节/ 和集合比：缺的（添）、内容和文件名对不上的（改）、多余或放错位置的（删），都是相对 字节/ 的正斜杠路径；未压缩与 .gz 均认，同一 sha 不能同时放两份 */
export const compareBytes = (bundleSet: BundleSet, workRoot: string): CompareResult => {
  const dir = bytesDir(workRoot);
  const existing = existingBytes(dir);
  const r: CompareResult = { added: [], changed: [], removed: [], fileCount: bundleSet.files.size, size: 0, diskSize: 0 };
  for (const [sha, { entry }] of bundleSet.files) {
    r.size += entry.size;
    const rawRel = bytesRelPath(sha, false);
    const gzRel = bytesRelPath(sha, true);
    const hasRaw = existing.has(rawRel);
    const hasGz = existing.has(gzRel);
    if (!hasRaw && !hasGz) {
      r.added.push(rawRel);
      continue;
    }
    if (hasRaw && hasGz) r.removed.push(rawRel);
    const primaryRel = hasGz ? gzRel : rawRel;
    const primaryPath = existing.get(primaryRel)!;
    r.diskSize! += fs.statSync(primaryPath).size;
    try {
      const raw = readVendorRaw(primaryPath, hasGz);
      if (bufferSha(raw) !== sha) r.changed.push(primaryRel);
    } catch {
      r.changed.push(primaryRel);
    }
  }
  for (const rel of existing.keys()) {
    const m = bytesEntryPattern.exec(rel);
    if (!m || !bundleSet.files.has(m[2]!) || m[1] !== m[2]!.slice(0, 2)) r.removed.push(rel);
  }
  return r;
};

/**
 * 照集合重写 <作品根>/字节/：缺的从数据根 store 拷（先核 store 里那份的 sha），可压缩的存确定性 .gz，内容不对或可压缩但仍是未压缩的重拷，多余的删掉。
 * checkOnly = true 时不写，只返回 compareBytes 结果。数据根里缺字节就报错，列出全部缺的。
 */
export const writeRepoBundle = (bundleSet: BundleSet, workRoot: string, dataRoot: string, checkOnly = false): CompareResult => {
  const dir = bytesDir(workRoot);
  const r = compareBytes(bundleSet, workRoot);
  if (checkOnly) return r;
  const existing = existingBytes(dir);
  const needsUpdate = new Set([...r.added, ...r.changed].map((rel) => bytesEntryPattern.exec(rel)![2]!));
  // 已有未压缩件若压缩后能显著缩小，vendor 一并升级成 .gz（旧未压缩件随之删掉）
  const upgradedShas = new Set<string>();
  for (const [sha] of bundleSet.files) {
    if (needsUpdate.has(sha)) continue;
    const rawRel = bytesRelPath(sha, false);
    const gzRel = bytesRelPath(sha, true);
    if (existing.has(rawRel) && !existing.has(gzRel)) {
      const rawBuf = fs.readFileSync(existing.get(rawRel)!);
      if (chooseVendorPayload(rawBuf).gz) {
        needsUpdate.add(sha);
        upgradedShas.add(sha);
      }
    }
  }
  const missingSources: string[] = [];
  const toWrite: { sha: string; sourcePath: string; targetRel: string; targetPath: string; gzBytes: Buffer | null; removeAfter: string[] }[] = [];
  for (const sha of needsUpdate) {
    const { entry, ids } = bundleSet.files.get(sha)!;
    const sourcePath = bytesPath(entry, dataRoot);
    if (!fs.existsSync(sourcePath)) {
      missingSources.push(`${ids.join('、')}（${sourcePath}）`);
      continue;
    }
    const rawBuf = fs.readFileSync(sourcePath);
    const actualSha = bufferSha(rawBuf);
    if (actualSha !== sha) throw new Error(`数据根里 ${ids.join('、')} 的字节 ${sourcePath} sha256 是 ${actualSha.slice(0, 12)}，资产锁记的是 ${sha.slice(0, 12)}（anim check --deep 查一遍数据根）`);
    const payload = chooseVendorPayload(rawBuf);
    const targetRel = bytesRelPath(sha, payload.gz);
    const otherRel = bytesRelPath(sha, !payload.gz);
    const removeAfter = existing.has(otherRel) ? [path.join(dir, ...otherRel.split('/'))] : [];
    toWrite.push({ sha, sourcePath, targetRel, targetPath: path.join(dir, ...targetRel.split('/')), gzBytes: payload.gz ? payload.bytes : null, removeAfter });
  }
  if (missingSources.length) throw new Error(`数据根里缺这些资产的字节，拷不进 字节/：\n  ${missingSources.join('\n  ')}`);
  const writtenRelBySha = new Map<string, string>();
  for (const item of toWrite) {
    fs.mkdirSync(path.dirname(item.targetPath), { recursive: true });
    const tmp = `${item.targetPath}.写入中-${process.pid}`;
    try {
      if (item.gzBytes) fs.writeFileSync(tmp, item.gzBytes);
      else fs.copyFileSync(item.sourcePath, tmp, fs.constants.COPYFILE_FICLONE);
      // 库里是只读的；进 Git 的文件照常可写（Windows 上改名盖不掉只读文件）
      fs.chmodSync(tmp, 0o644);
      fs.renameSync(tmp, item.targetPath);
    } finally {
      fs.rmSync(tmp, { force: true });
    }
    for (const oldPath of item.removeAfter) fs.rmSync(oldPath, { force: true });
    writtenRelBySha.set(item.sha, item.targetRel);
  }
  for (const rel of r.removed) fs.rmSync(path.join(dir, ...rel.split('/')), { force: true });
  // 删空了的子目录
  if (fs.existsSync(dir)) for (const d of fs.readdirSync(dir)) if (fs.statSync(path.join(dir, d)).isDirectory() && !fs.readdirSync(path.join(dir, d)).length) fs.rmdirSync(path.join(dir, d));
  const mapRel = (rel: string) => {
    const sha = bytesEntryPattern.exec(rel)?.[2];
    return (sha && writtenRelBySha.get(sha)) || rel;
  };
  const added = r.added.map(mapRel);
  const changed = [...r.changed.map(mapRel), ...[...upgradedShas].map((sha) => writtenRelBySha.get(sha)!)];
  let diskSize = 0;
  for (const p of existingBytes(dir).values()) diskSize += fs.statSync(p).size;
  return { ...r, added, changed, diskSize };
};

export type FillBytesResult = { copied: number; total: number };

/**
 * 把 <作品根>/字节/ 里数据根 store/ 还没有的补进去：先核文件内容的 sha256 和文件名一致（.gz 透明解压后再核），不一致就报错（字节/ 被改坏或换行被改了）。
 * store 只增不改：已有的不动、不重核（anim check --deep 核数据根）。先写临时名再改名，几个命令同时补也不会留下半个文件。
 */
export const fillBytes = (workRoot: string, dataRoot: string): FillBytesResult => {
  const dir = bytesDir(workRoot);
  const r: FillBytesResult = { copied: 0, total: 0 };
  const parts = [...existingBytes(dir)];
  const seenDigests = new Set<string>();
  const parsed: { sourcePath: string; hashPrefix: string; digest: string; isGz: boolean }[] = [];
  for (const [rel, sourcePath] of parts) {
    const m = bytesEntryPattern.exec(rel);
    if (!m || m[1] !== m[2]!.slice(0, 2)) throw new Error(`${sourcePath}：${bytesDirName}/ 里只放 <sha 前两位>/<sha256>[.gz]（anim assets vendor 重写一遍）`);
    if (seenDigests.has(m[2]!)) throw new Error(`${sourcePath}：${bytesDirName}/ 里同一 sha256 不能同时放未压缩和 .gz 两份（anim assets vendor 重写一遍）`);
    seenDigests.add(m[2]!);
    parsed.push({ sourcePath, hashPrefix: m[1]!, digest: m[2]!, isGz: Boolean(m[3]) });
  }
  for (const { sourcePath, hashPrefix, digest, isGz } of parsed) {
    r.total++;
    const targetPath = path.join(dataRoot, 'store', hashPrefix, digest);
    if (fs.existsSync(targetPath)) continue;
    let unpacked: Buffer | null = null;
    if (isGz) {
      try {
        unpacked = zlib.gunzipSync(fs.readFileSync(sourcePath));
      } catch (e) {
        throw new Error(`${sourcePath} 解压失败（.gz 文件损坏或被改动，见 .gitattributes；或重新 clone）：${(e as Error).message}`);
      }
      const actualSha = bufferSha(unpacked);
      if (actualSha !== digest) throw new Error(`${sourcePath} 解压后的内容 sha256 是 ${actualSha.slice(0, 12)}，和文件名对不上（字节/ 被改过？git 要按二进制检出，见 .gitattributes；或重新 clone）`);
    } else {
      const actualSha = fileSha(sourcePath);
      if (actualSha !== digest) throw new Error(`${sourcePath} 的内容 sha256 是 ${actualSha.slice(0, 12)}，和文件名对不上（字节/ 被改过？git 要按二进制检出，见 .gitattributes；或重新 clone）`);
    }
    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
    const tmp = `${targetPath}.写入中-${process.pid}`;
    try {
      if (unpacked) fs.writeFileSync(tmp, unpacked);
      else fs.copyFileSync(sourcePath, tmp, fs.constants.COPYFILE_FICLONE);
      fs.chmodSync(tmp, 0o444);
      try {
        fs.renameSync(tmp, targetPath);
      } catch (e) {
        // 别的命令同时补进了同一份（Windows 上改名盖不掉已有的只读文件）：内容寻址，有了就行
        if (!fs.existsSync(targetPath)) throw e;
      }
    } finally {
      fs.rmSync(tmp, { force: true });
    }
    r.copied++;
  }
  return r;
};

/** 补字节，补了才打一行；挂 Release 发的还没下，提示 anim assets pull */
export const fillBytesAndReport = (workRoot: string, dataRoot: string) => {
  const r = fillBytes(workRoot, dataRoot);
  hintMissingRelease(workRoot, dataRoot);
  if (r.copied) console.log(`从 ${path.relative(process.cwd(), bytesDir(workRoot)) || bytesDir(workRoot)} 补了 ${r.copied} 件字节进 ${path.join(dataRoot, 'store')}（共 ${r.total} 件，其余已有）`);
  return r;
};
