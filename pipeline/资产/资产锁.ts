// 资产锁 assets/资产锁/（工具生成，人不手改）：按 id 首段大类分片为 <类>.jsonl（每行一条紧凑 JSON，id 在首位、其余键排序、按 id 码位排序、UTF-8 末尾换行）。
// 以前单文件 资产锁.json 合并冲突 26 次，改成一件一文件后又产生 3,500+ 个小文件占 ~14 MB APFS 块和数千次读盘；
// 改为按大类分片 .jsonl + .gitattributes merge=union：全仓从 3,541 个文件降到 ~43 个，并行追加不同资产免冲突，同 id 改出两行时 readAssetLock 立即报重复。
// 登记在作品资产表（<作品根>/资产表/）的 id 写在 <作品根>/资产锁/，格式一样；一部作品用的是两份并起来（读作品资产锁）。
// 字节按内容寻址放在数据根：可见性=私有 的进 私有/，其余进 store/，路径 <库>/<sha 前 2 位>/<sha256>，无后缀，只增不改。
// 这个文件也被 remotion.config.ts 打进 Remotion 的配置包，只能用 Node 自带模块和本仓库的纯 TS。
import { AsyncLocalStorage } from 'node:async_hooks';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { dataRoot } from '../环境/配置.ts';
import { codeRoot } from '../环境/路径.ts';

export type AssetStorage = 'store' | '私有';
/** 时长（秒）、峰值（采样峰值 dBFS）、响度（积分响度 LUFS）：音频入库时量的可选字段（资产/音频量.ts），不进指纹 */
export type LockEntry = { sha256: string; size: number; lib: AssetStorage; suffix: string; duration?: number; peakDb?: number; loudness?: number };
export type AssetLock = Record<string, LockEntry>;

/** 锁目录 */
export const assetLockPath = () => path.join(codeRoot(), 'assets', '资产锁');
export const workAssetLockPath = (workRoot: string) => path.join(workRoot, '资产锁');
/** 资产 id 归属的分片名（取首段大类，同 assets/registry/<类>.toml） */
export const lockShardName = (id: string) => {
  const slash = id.indexOf('/');
  return slash > 0 ? id.slice(0, slash) : '_';
};
/** 一件资产所在的分片锁文件（<锁目录>/<大类>.jsonl） */
export const lockShardPath = (lockDir: string, id: string) => path.join(lockDir, `${lockShardName(id)}.jsonl`);

/** 单条锁记录的规范化 JSON 行：id 在首位，其余非 undefined 字段按键名排序，无多余空格（和 Python json.dumps(..., separators=(",", ":")) 逐字节一致） */
export const formatLockLine = (id: string, entry: LockEntry): string => {
  const ordered: Record<string, unknown> = { id };
  for (const k of Object.keys(entry).sort()) {
    const v = (entry as Record<string, unknown>)[k];
    if (v !== undefined) ordered[k] = v;
  }
  return JSON.stringify(ordered);
};

const codepointCompare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** 旧格式还在（老分支合进来又带回来）就报错，不悄悄漏掉它里面的条目 */
const rejectOldFormat = (lockDir: string) => {
  if (fs.existsSync(`${lockDir}.json`)) throw new Error(`${lockDir}.json 是整份一个文件的旧资产锁，现在按大类分片为 <类>.jsonl 放 ${lockDir}/：把它的条目并进去（writeAssetLock）再删掉它`);
  if (!fs.existsSync(lockDir)) return;
  for (const rel of fs.readdirSync(lockDir, { recursive: true }) as string[]) {
    if (rel.endsWith('.json')) {
      throw new Error(`${path.join(lockDir, rel)} 是旧版单件 .json 资产锁，现在按大类分片为 <类>.jsonl 放 ${lockDir}/ 顶层：把条目并进去再删掉旧 .json`);
    }
    if (rel.endsWith('.jsonl') && (rel.includes(path.sep) || rel.includes('/'))) {
      throw new Error(`${path.join(lockDir, rel)} 放错了层级：分片锁文件只能放在 ${lockDir}/ 顶层`);
    }
  }
};

export const readAssetLock = (lockDir = assetLockPath()): AssetLock => {
  rejectOldFormat(lockDir);
  if (!fs.existsSync(lockDir)) return {};
  const entries: [string, LockEntry][] = [];
  const seen = new Map<string, string>();
  for (const name of fs.readdirSync(lockDir).sort()) {
    if (!name.endsWith('.jsonl')) continue;
    const shard = name.slice(0, -'.jsonl'.length);
    const f = path.join(lockDir, name);
    const lines = fs.readFileSync(f, 'utf8').split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i]!.trim();
      if (!line) continue;
      let parsed: Record<string, unknown>;
      try {
        parsed = JSON.parse(line) as Record<string, unknown>;
      } catch (e) {
        throw new Error(`${f}:${i + 1} 读不了：${(e as Error).message}`);
      }
      const id = parsed.id;
      if (typeof id !== 'string' || !id) throw new Error(`${f}:${i + 1} 缺字符串字段 id`);
      if (lockShardName(id) !== shard) throw new Error(`${f}:${i + 1} 的「${id}」不该放在 ${name}（应放 ${lockShardName(id)}.jsonl）`);
      if (seen.has(id)) {
        throw new Error(`${f}:${i + 1}：资产锁里重复出现了「${id}」（先前出现在 ${seen.get(id)}；若是 git merge=union 合并同一件资产改出的两行，请保留要的那一行）`);
      }
      seen.set(id, `${name}:${i + 1}`);
      const { id: _ignored, ...rest } = parsed;
      entries.push([id, rest as unknown as LockEntry]);
    }
  }
  // 键按 id 码位排（和以前整份 JSON、单件 .json 的键序完全一致）
  return Object.fromEntries(entries.sort(([a], [b]) => codepointCompare(a, b)));
};

/** 打包一部作品用的锁：共用的 assets/资产锁/ 并上 <作品根>/资产锁/（没有就只用共用的）；同一个 id 两边都有就报错。
 *  这部作品选用了材质包就再盖上材质包覆盖层（套材质包）：在 照材质包选用 里按那一组的选用，不在就按作品的 "pack"（当前材质包选用）；
 *  作品写了 换用.toml 的先照它把共用 id 换成作品自己那件的字节（套换用），材质包覆盖层盖在换过的上面；换用 = false 是没换的（取材配方的输入要原件）。
 *  写锁的地方（assets add、extract --register）读的是 读资产锁(单份)，不经这里 */
export const readWorkAssetLock = (workRoot: string, packSelection = currentResourcePackSelection(workRoot), useSwap = true): AssetLock => {
  const sharedLock = readAssetLock();
  const workAssetLock = readAssetLock(workAssetLockPath(workRoot));
  const duplicates = Object.keys(workAssetLock).filter((id) => id in sharedLock);
  if (duplicates.length) throw new Error(`资产 id 在共用锁和 ${workAssetLockPath(workRoot)} 里都有：${duplicates.join('、')}（一个 id 只登记在一侧）`);
  const merged = { ...sharedLock, ...workAssetLock };
  return applyResourcePack(useSwap ? applySwap(merged, workRoot) : merged, workRoot, packSelection);
};

// 按作品换用：<作品根>/换用.toml 一行一条 "<共用 id>" = "<本作品资产 id>"，这部作品里引用左边 id 的地方（asset:、打包、指纹）拿到的是右边那件的字节，
// 别的作品不受影响。现在只给体素方块表用：全局表、图集公开发且别的作品的画面钉在它上面，作品要的模组方块做成「全局表 + 追加」的附加表登记在作品侧
// （sourcing/extract.toml「方块附加-…」，.agents/memory/取材/方块表.md「给方块表加模组方块」）。
export const swapTablePath = (workRoot: string) => path.join(workRoot, '换用.toml');

/** 换用.toml 的条目；没有这个文件是空的。随 remotion.config.ts 打包不能用 TOML 库，只认 "…" = "…" 和 # 注释 */
export const readSwapTable = (workRoot: string): [string, string][] => {
  const f = swapTablePath(workRoot);
  if (!fs.existsSync(f)) return [];
  const pairs: [string, string][] = [];
  for (const line of fs.readFileSync(f, 'utf8').split(/\r?\n/)) {
    const t = line.replace(/\s+#.*$/, '').trim();
    if (!t || t.startsWith('#')) continue;
    const m = /^"([^"]+)"\s*=\s*"([^"]+)"$/.exec(t);
    if (!m) throw new Error(`${f}：一行一条，写成 "<共用资产 id>" = "<本作品资产 id>"，这里认不出：${t}`);
    if (pairs.some(([a]) => a === m[1])) throw new Error(`${f}：${m[1]} 写了两次`);
    pairs.push([m[1], m[2]]);
  }
  return pairs;
};

export const applySwap = (assetLock: AssetLock, workRoot: string): AssetLock => {
  const swapTable = readSwapTable(workRoot);
  if (!swapTable.length) return assetLock;
  const swapped = { ...assetLock };
  for (const [originalId, newId] of swapTable) {
    if (!assetLock[originalId]) throw new Error(`${swapTablePath(workRoot)}：${originalId} 不在资产锁里（只能换已登记的资产）`);
    if (!assetLock[newId]) throw new Error(`${swapTablePath(workRoot)}：${newId} 不在资产锁里：先登记、入库（anim assets add，或对应的 anim extract … --register）`);
    if (assetLock[originalId].suffix !== assetLock[newId].suffix) throw new Error(`${swapTablePath(workRoot)}：${originalId}（${assetLock[originalId].suffix}）和 ${newId}（${assetLock[newId].suffix}）后缀不一样`);
    swapped[originalId] = assetLock[newId];
  }
  return swapped;
};

// 材质包兼容层（用户 11-02「找一个更好的材质包」「写个统一的兼容层…也兼容现有的光影和材质包」）：标准 Java 版资源包 zip 按资产 id 登记（类 材质包/），
// 作品在 <作品根>/材质包.toml 写 "pack" = [...] 选用（顺序同 MC 资源包界面，上面的盖下面的），anim assets packs 生成覆盖层锁：
// 被包换掉的 id → 换后的字节，盖在作品锁上，打包、指纹都看盖过的（换了的贴图 sha 不同，段指纹跟着变）。没写或空 = 原版，锁、指纹都不变。
// 试样不改作品：环境变量 ANIM_PACKS=<名,名…> 顶掉作品的选用（=原版 关掉），覆盖层锁放数据根 cache/材质包/<作品>/。变量名用 ASCII：本机 zsh 会把中文变量名搅乱。
// 封顶：一格最多几个贴图像素（16 = 缩回原版尺寸；不写按作品画风放到最大，见 材质包.ts 放大上限），环境变量 ANIM_PACKS_RES 或 材质包.toml 的 "cap" = 16（全作品一个）。
// 分辨率：材质包.toml 的 "resolution" = 64（全作品一个）同试验倍数一样不按画风整除，照这个分辨率上屏（用户 11-07 定《把回忆拼好给你》直接用 64x）。
// 试验倍数（用户 11-06 要看 64x、128x、256x 真上屏的样子和渲染时长）：环境变量 ANIM_PACKS_TRY=64|128|256 只跟 ANIM_PACKS 一起才起作用，
// 不按画风整除、照这个分辨率放（一个贴图像素不再是整数个成片像素），覆盖层锁名带 @试验<N>；作品的 材质包.toml 不认它。
// 按段选（用户 11-02「材质包应该也是可选项 而不是耦合的」）：材质包.toml 的 [segment] 小节 "<段键>" = [...] 给这一段换包，[] = 这一段用原版，没写的段用 "pack"。
// 选的包只进那一段自己的指纹（换了的贴图 sha 在它闭包的 asset: 叶子里），别的段不动；打包、算指纹按选用分组，一组一个打包（按材质包分组、照材质包选用）。
// Studio（remotion.config.ts）只有一个打包，按作品的 "pack"：[segment] 里另选的段在 Studio 里看到的是作品的包，以 anim still、film 为准。
export const resourcePackEnvVar = 'ANIM_PACKS';
export const resourcePackCapEnvVar = 'ANIM_PACKS_RES';
export const resourcePackTrialEnvVar = 'ANIM_PACKS_TRY';
export const workResourcePackTablePath = (workRoot: string) => path.join(workRoot, '材质包.toml');
/** 来自：作品 = 作品的 "pack"；段 = [segment] 小节给这一段另选的（和 "pack" 一样的算 作品）；环境 = 试样的环境变量 */
export type ResourcePackSelection = { pack: string[]; source: '无' | '作品' | '段' | '环境'; resolutionCap?: number; trial?: number; resolution?: number };
export type ResourcePackLock = { pack: { id: string; sha256: string }[]; resolutionCap?: number; trial?: number; resolution?: number; overrides: AssetLock; report?: unknown };

const addPackPrefix = (x: string) => (x.startsWith('材质包/') ? x : `材质包/${x}`);

const readResCap = (x: string, source: string) => {
  const n = Number(x.trim());
  if (!Number.isInteger(n) || n < 16 || (n & (n - 1)) !== 0) throw new Error(`${source}：cap（封顶）要写 16、32、64 这样 16 起的 2 的幂，现在是「${x}」`);
  return n;
};

const readPackArray = (x: string, source: string) => {
  try {
    return (JSON.parse(`[${x.replace(/,\s*$/, '')}]`) as unknown[]).map((v) => addPackPrefix(String(v)));
  } catch {
    throw new Error(`${source}：包名只能是双引号字符串`);
  }
};

export type ResourcePackTable = { file: string; pack: string[]; resolutionCap?: number; resolution?: number; segment: Map<string, string[]> };

/** <作品根>/材质包.toml；没有这个文件是 null。这个文件随 remotion.config.ts 打包，不能用 TOML 库，只认下面这几种写法：
 *  "pack" = [ … ]、"cap" = 32、"resolution" = 64、[segment] 小节里一行一段 "<段键>" = [ … ]（# 开头的行是注释） */
export const readResourcePackTable = (workRoot: string): ResourcePackTable | null => {
  const f = workResourcePackTablePath(workRoot);
  if (!fs.existsSync(f)) return null;
  const lines = fs.readFileSync(f, 'utf8').split('\n').filter((l) => !l.trim().startsWith('#'));
  const sectionIndex = lines.findIndex((l) => /^\s*\[/.test(l) && !/^\s*"?pack"?\s*=/.test(l));
  const topText = (sectionIndex < 0 ? lines : lines.slice(0, sectionIndex)).join('\n');
  const m = /^\s*"?pack"?\s*=\s*\[([^\]]*)\]/m.exec(topText);
  if (!m) throw new Error(`${f}：要写成 "pack" = ["材质包/<名>", …]（空数组 = 原版）`);
  const c = /^\s*"?cap"?\s*=\s*(\S+)/m.exec(topText);
  const resolutionMatch = /^\s*"?resolution"?\s*=\s*(\S+)/m.exec(topText);
  const segmentPacks = new Map<string, string[]>();
  if (sectionIndex >= 0) {
    if (lines[sectionIndex]!.trim() !== '[segment]') throw new Error(`${f}：只认 [segment] 小节，现在是「${lines[sectionIndex]!.trim()}」`);
    let body = lines.slice(sectionIndex + 1).join('\n');
    for (const e of body.matchAll(/^\s*"([^"]+)"\s*=\s*\[([^\]]*)\]/gm)) {
      if (segmentPacks.has(e[1]!)) throw new Error(`${f}：[segment] 里「${e[1]}」写了两次`);
      segmentPacks.set(e[1]!, readPackArray(e[2]!, `${f} [segment] 的「${e[1]}」`));
      body = body.replace(e[0], '');
    }
    if (body.trim()) throw new Error(`${f}：[segment] 里一行一段，写成 "<段键>" = ["材质包/<名>", …]（[] = 这段用原版），这里认不出：${body.trim().split('\n')[0]}`);
  }
  return { file: f, pack: readPackArray(m[1]!, `${f} 的「包」`), ...(c ? { resolutionCap: readResCap(c[1]!, f) } : {}), ...(resolutionMatch ? { resolution: readResCap(resolutionMatch[1]!, f) } : {}), segment: segmentPacks };
};

const samePacks = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x, i) => x === b[i]);

/** 选用哪些材质包：环境变量（试样，所有段一样）> 材质包.toml [segment] 里这一段的 > "pack"。不给段键就是作品的 */
export const readResourcePackSelection = (workRoot: string, env = process.env[resourcePackEnvVar], envResCap = process.env[resourcePackCapEnvVar], segKey?: string, envTrialRes = process.env[resourcePackTrialEnvVar]): ResourcePackSelection => {
  const withResCap = (packSelection: ResourcePackSelection, resCap: number | undefined): ResourcePackSelection => (packSelection.pack.length && resCap !== undefined ? { ...packSelection, resolutionCap: resCap } : packSelection);
  const envResCapNum = envResCap !== undefined && envResCap.trim() !== '' ? readResCap(envResCap, resourcePackCapEnvVar) : undefined;
  if (env !== undefined && env.trim() !== '') {
    const resourcePacks = env.trim() === '原版' ? [] : env.split(',').map((x) => x.trim()).filter(Boolean).map(addPackPrefix);
    const packSelection = withResCap({ pack: resourcePacks, source: resourcePacks.length ? '环境' : '无' }, envResCapNum);
    if (!resourcePacks.length || envTrialRes === undefined || envTrialRes.trim() === '') return packSelection;
    return { ...packSelection, trial: readResCap(envTrialRes, resourcePackTrialEnvVar) };
  }
  const resourcePackTable = readResourcePackTable(workRoot);
  if (!resourcePackTable) return { pack: [], source: '无' };
  const resCap = envResCapNum ?? resourcePackTable.resolutionCap;
  const segPacks = segKey === undefined ? undefined : resourcePackTable.segment.get(segKey);
  const withResolution = (packSelection: ResourcePackSelection): ResourcePackSelection => (packSelection.pack.length && resourcePackTable.resolution !== undefined ? { ...packSelection, resolution: resourcePackTable.resolution } : packSelection);
  if (segPacks && !samePacks(segPacks, resourcePackTable.pack)) return withResolution(withResCap({ pack: segPacks, source: segPacks.length ? '段' : '无' }, resCap));
  return withResolution(withResCap({ pack: resourcePackTable.pack, source: resourcePackTable.pack.length ? '作品' : '无' }, resCap));
};

/** 材质包.toml 里用得上的每一种选用（作品的 "pack" 和 [segment] 另选的，去重、不含原版），anim assets packs 逐个建覆盖层锁 */
export const workResourcePackSelections = (workRoot: string): ResourcePackSelection[] => {
  const resourcePackTable = readResourcePackTable(workRoot);
  if (!resourcePackTable) return [];
  const packPicks = new Map<string, ResourcePackSelection>();
  for (const segKey of [undefined, ...resourcePackTable.segment.keys()]) {
    const packSelection = readResourcePackSelection(workRoot, '', '', segKey);
    if (packSelection.pack.length) packPicks.set(resourcePackSelectionKey(packSelection), packSelection);
  }
  return [...packPicks.values()];
};

/** 两份选用打出来的包一样，键就一样（分组用） */
const trialSuffix = (packSelection: ResourcePackSelection) => (packSelection.trial !== undefined ? `@试验${packSelection.trial}` : '');
export const resourcePackSelectionKey = (packSelection: ResourcePackSelection) => (packSelection.pack.length ? `${packSelection.source}:${packSelection.pack.join(',')}${packSelection.resolutionCap !== undefined ? `@${packSelection.resolutionCap}` : ''}${trialSuffix(packSelection)}` : '原版');
const describeSelection = (packSelection: ResourcePackSelection) => (packSelection.pack.length ? `${packSelection.pack.join('、')}${packSelection.resolutionCap !== undefined ? `（封顶 ${packSelection.resolutionCap}）` : ''}${packSelection.trial !== undefined ? `（试验 ${packSelection.trial}）` : ''}` : '原版');

// 打包、算指纹时这一组的选用：webpack改写、补缺字节占位、建默克尔图 都在里面调 读作品资产锁，不用一路传参（webpack.ts 的文本进全片指纹，改不得）
const buildSelection = new AsyncLocalStorage<ResourcePackSelection>();
/** fn 里（连同它发起的打包、算指纹）读作品资产锁 默认按 选 */
export const withResourcePackSelection = <T>(packSelection: ResourcePackSelection, fn: () => T): T => buildSelection.run(packSelection, fn);
/** 只渲一段（still、bench）：按这一段的选用 */
export const withSegResourcePack = <T>(workRoot: string, segKey: string, fn: () => T): T => withResourcePackSelection(readResourcePackSelection(workRoot, undefined, undefined, segKey), fn);
/** 在 照材质包选用 里就是那一组的，不在就是作品的 */
export const currentResourcePackSelection = (workRoot: string): ResourcePackSelection => buildSelection.getStore() ?? readResourcePackSelection(workRoot);

/** 按段的选用分组，组的顺序、组里的顺序都照原来的先后；没写材质包.toml 或都一样时只有一组 */
export const groupByResourcePackSelection = <T>(workRoot: string, items: readonly T[], segKey: (x: T) => string): { 选: ResourcePackSelection; items: T[] }[] => {
  const packGroups = new Map<string, { 选: ResourcePackSelection; items: T[] }>();
  for (const x of items) {
    const packSelection = readResourcePackSelection(workRoot, undefined, undefined, segKey(x));
    const k = resourcePackSelectionKey(packSelection);
    const g = packGroups.get(k) ?? { 选: packSelection, items: [] };
    g.items.push(x);
    packGroups.set(k, g);
  }
  return [...packGroups.values()];
};

/** 一组一组在各自的选用里跑 fn（一组一个打包），结果按组的顺序 */
export const perGroupWithResourcePacks = async <T, R>(workRoot: string, items: readonly T[], segKey: (x: T) => string, fn: (group: T[]) => Promise<R>): Promise<R[]> => {
  const results: R[] = [];
  for (const g of groupByResourcePackSelection(workRoot, items, segKey)) results.push(await withResourcePackSelection(g.选, () => fn(g.items)));
  return results;
};

/** 渲一段前核对：这个打包的选用和这一段的一样（调用处忘了按材质包分组时在这里拦下，不出错的画面） */
export const verifySegResourcePacks = (workRoot: string, segKey: string) => {
  const segmentPack = readResourcePackSelection(workRoot, undefined, undefined, segKey);
  const resourcePackPick = currentResourcePackSelection(workRoot);
  if (resourcePackSelectionKey(segmentPack) !== resourcePackSelectionKey(resourcePackPick)) throw new Error(`${segKey} 选用的材质包是 ${describeSelection(segmentPack)}，这次打包按的是 ${describeSelection(resourcePackPick)}：调用处要按材质包分组打包（资产锁.ts 逐组照材质包）`);
};

/** 覆盖层锁放哪：作品选用的进 Git（<作品根>/材质包.锁.json，像资产锁一样钉住字节；[segment] 另选的是 材质包-<包+包>[@封顶].锁.json）；环境变量试样的放数据根 cache/ */
export const resourcePackLockPath = (workRoot: string, packSelection: ResourcePackSelection, root = dataRoot()) => {
  const lockName = `${packSelection.pack.map((x) => x.slice('材质包/'.length)).join('+')}${packSelection.resolutionCap !== undefined ? `@${packSelection.resolutionCap}` : ''}${trialSuffix(packSelection)}`;
  if (packSelection.source === '作品') return path.join(workRoot, '材质包.锁.json');
  if (packSelection.source === '段') return path.join(workRoot, `材质包-${lockName}.锁.json`);
  return path.join(root, 'cache', '材质包', path.basename(workRoot), `${lockName}.锁.json`);
};

export const applyResourcePack = (assetLock: AssetLock, workRoot: string, packSelection: ResourcePackSelection): AssetLock => {
  if (!packSelection.pack.length) return assetLock;
  const file = resourcePackLockPath(workRoot, packSelection);
  const rebuildCmd = `anim${packSelection.source === '环境' ? ` 前面带 ${resourcePackEnvVar}=${packSelection.pack.join(',')}${packSelection.resolutionCap !== undefined ? ` ${resourcePackCapEnvVar}=${packSelection.resolutionCap}` : ''}${packSelection.trial !== undefined ? ` ${resourcePackTrialEnvVar}=${packSelection.trial}` : ''}` : ''} assets packs`;
  if (!fs.existsSync(file)) throw new Error(`选用了材质包 ${packSelection.pack.join('、')}，但覆盖层锁 ${file} 不存在：先跑 ${rebuildCmd}`);
  const resourcePackLock = JSON.parse(fs.readFileSync(file, 'utf8')) as ResourcePackLock;
  const chosenPacks = packSelection.pack.map((id) => `${id}@${assetLock[id]?.sha256 ?? '没登记'}`).join(',');
  const buildKey = resourcePackLock.pack.map((x) => `${x.id}@${x.sha256}`).join(',');
  if (chosenPacks !== buildKey) throw new Error(`覆盖层锁 ${file} 是按 ${buildKey} 建的，现在选用 ${chosenPacks}：重跑 ${rebuildCmd}`);
  if (resourcePackLock.resolution !== packSelection.resolution) throw new Error(`覆盖层锁 ${file} 是按分辨率 ${resourcePackLock.resolution ?? '按画风'} 建的，现在选用 ${packSelection.resolution ?? '按画风'}：重跑 ${rebuildCmd}`);
  if (resourcePackLock.trial !== packSelection.trial) throw new Error(`覆盖层锁 ${file} 是按试验 ${resourcePackLock.trial ?? '无'} 建的，现在选用试验 ${packSelection.trial ?? '无'}：重跑 ${rebuildCmd}`);
  if (resourcePackLock.resolutionCap !== packSelection.resolutionCap) throw new Error(`覆盖层锁 ${file} 是按封顶 ${resourcePackLock.resolutionCap ?? '不限'} 建的，现在选用封顶 ${packSelection.resolutionCap ?? '不限'}：重跑 ${rebuildCmd}`);
  const unknownIds = Object.keys(resourcePackLock.overrides).filter((id) => !(id in assetLock));
  if (unknownIds.length) throw new Error(`${file} 盖了作品锁里没有的 id：${unknownIds.slice(0, 5).join('、')}（覆盖层只能换已登记的资产）`);
  return { ...assetLock, ...resourcePackLock.overrides };
};

/** 让目录里的分片锁文件和 assetLock 一样：内容变了的分片才重写，没变的不碰，已空的分片删掉 */
export const writeAssetLock = (assetLock: AssetLock, lockDir = assetLockPath()) => {
  rejectOldFormat(lockDir);
  const byShard = new Map<string, [string, LockEntry][]>();
  for (const [id, entry] of Object.entries(assetLock)) {
    const shard = lockShardName(id);
    const list = byShard.get(shard);
    if (list) list.push([id, entry]);
    else byShard.set(shard, [[id, entry]]);
  }
  for (const [shard, pairs] of byShard) {
    pairs.sort(([a], [b]) => codepointCompare(a, b));
    const text = `${pairs.map(([id, entry]) => formatLockLine(id, entry)).join('\n')}\n`;
    const target = path.join(lockDir, `${shard}.jsonl`);
    if (fs.existsSync(target) && fs.readFileSync(target, 'utf8') === text) continue;
    fs.mkdirSync(lockDir, { recursive: true });
    const tmp = `${target}.写入中-${process.pid}`;
    try {
      fs.writeFileSync(tmp, text, 'utf8');
      fs.renameSync(tmp, target);
    } finally {
      fs.rmSync(tmp, { force: true });
    }
  }
  if (!fs.existsSync(lockDir)) return;
  for (const name of fs.readdirSync(lockDir)) {
    if (!name.endsWith('.jsonl')) continue;
    const shard = name.slice(0, -'.jsonl'.length);
    if (!byShard.has(shard)) fs.rmSync(path.join(lockDir, name));
  }
};

export const bytesPath = (entry: Pick<LockEntry, 'sha256' | 'lib'>, root = dataRoot()) => path.join(root, entry.lib, entry.sha256.slice(0, 2), entry.sha256);

export const fileSha256 = (file: string) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');

/** 资产 id 规则：<类>/<名>，Windows 文件名合法、不含空格 */
export const isValidId = (id: string) => /^[^/\s]+(\/[^/\s]+)+$/.test(id) && !/[<>:"\\|?*\x00-\x1f]/.test(id);

export class MissingAsset extends Error {}

/** 按 id 查锁、确认字节在库里；查不到给出该跑的命令 */
export const resolveAsset = (id: string, assetLock: AssetLock, root = dataRoot()) => {
  const entry = assetLock[id];
  if (!entry) {
    throw new MissingAsset(
      `资产锁里没有「${id}」：先在 assets/registry/<类>.toml（只有一部作品用的在 <作品根>/资产表/）登记，再跑 anim assets add ${id} <文件> 入库、写资产锁`,
    );
  }
  const file = bytesPath(entry, root);
  if (!fs.existsSync(file)) throw new MissingAsset(`资产「${id}」的字节不在 ${file}：数据根不全（检查 ANIM_DATA，或从别的机器同步 store/、私有/）`);
  return { entry, file: file };
};

/** 文件放进库（APFS 上是克隆，不占空间），返回锁条目；同 sha 已在就不动 */
export const importToStore = (sourcePath: string, libName: AssetStorage, root = dataRoot()): LockEntry => {
  const sha256 = fileSha256(sourcePath);
  const entry: LockEntry = { sha256, size: fs.statSync(sourcePath).size, lib: libName, suffix: path.extname(sourcePath).toLowerCase() };
  const targetPath = bytesPath(entry, root);
  if (!fs.existsSync(targetPath)) {
    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
    const tmp = `${targetPath}.写入中-${process.pid}`;
    fs.copyFileSync(sourcePath, tmp, fs.constants.COPYFILE_FICLONE);
    fs.chmodSync(tmp, 0o444);
    fs.renameSync(tmp, targetPath);
  }
  return entry;
};
