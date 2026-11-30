// anim cache gc 的「旧交付」一类：<数据根>/交付/<作品>/<目录>/ 里 anim film 留下的历史自足过程交付夹（用户 11-30 定纳管）。
// 绝对不碰 <数据根>/发布/（对外发布成品独立存放）。
// 保守保留规则：
//   1. 每部作品按目录最近改动时间最新的 deliveryKeep（默认 2）份；
//   2. 名称包含「定稿」的交付夹；
//   3. 未自足（缺 全片-未拉响度.flac）或近 recentDays（默认 2 天）内生成的交付夹；
//   4. 读不出 manifest.json、目录异常或作品不在代码里的目录。
import fs from 'node:fs';
import path from 'node:path';
import { deliverySelfContained, dirSize, latestModifiedAt, type DirEntry, type KeepReason, type WithReasons } from './回收.ts';

const dayMs = 24 * 3600 * 1000;
/** 每部作品默认保留的最新过程交付份数（用户 11-30 定） */
export const defaultDeliveryKeep = 2;

export type DeliveryEntry = DirEntry & {
  work: string;
  folder: string;
  selfContained: boolean;
  isFinal: boolean;
  error: string | null;
};

export type DeliveryDirScan = {
  deliveries: DeliveryEntry[];
  unknownEntries: DirEntry[];
};

const isPlainObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

const validateManifest = (folderDir: string): string | null => {
  const manifestPath = path.join(folderDir, 'manifest.json');
  if (!fs.existsSync(manifestPath)) return '缺 manifest.json';
  try {
    const parsed: unknown = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    if (!isPlainObject(parsed)) return 'manifest.json 不是对象';
    return null;
  } catch (e) {
    return `manifest.json 读不出：${(e as Error).message}`;
  }
};

/** 扫 <数据根>/交付/<作品>/<目录>/：只认两层真实目录，跳过 .DS_Store；旧一级目录、符号链接与散文件只报告不删 */
export const scanDeliveriesDir = (deliveryRoot: string, filterWorks: readonly string[] = []): DeliveryDirScan => {
  const r: DeliveryDirScan = { deliveries: [], unknownEntries: [] };
  if (!fs.existsSync(deliveryRoot)) return r;
  for (const workName of fs.readdirSync(deliveryRoot).sort()) {
    if (workName === '.DS_Store') continue;
    const workDir = path.join(deliveryRoot, workName);
    const workStat = fs.lstatSync(workDir, { throwIfNoEntry: false });
    if (!workStat) continue;
    if (!workStat.isDirectory()) {
      r.unknownEntries.push({ path: workDir, name: workName, size: workStat.isFile() ? workStat.size : 0, modifiedAt: workStat.mtimeMs });
      continue;
    }
    if (fs.existsSync(path.join(workDir, 'manifest.json'))) {
      r.unknownEntries.push({ path: workDir, name: workName, size: dirSize(workDir), modifiedAt: latestModifiedAt(workDir, 2) });
      continue;
    }
    if (filterWorks.length && !filterWorks.includes(workName)) continue;
    let folderNames: string[];
    try {
      folderNames = fs.readdirSync(workDir).sort();
    } catch (e) {
      r.deliveries.push({
        path: workDir, name: workName, work: workName, folder: workName,
        size: 0, modifiedAt: workStat.mtimeMs, selfContained: false, isFinal: false,
        error: `读作品交付目录失败：${(e as Error).message}`,
      });
      continue;
    }
    for (const folderName of folderNames) {
      if (folderName === '.DS_Store') continue;
      const folderDir = path.join(workDir, folderName);
      const folderStat = fs.lstatSync(folderDir, { throwIfNoEntry: false });
      if (!folderStat) continue;
      const relName = `${workName}/${folderName}`;
      if (!folderStat.isDirectory()) {
        r.unknownEntries.push({ path: folderDir, name: relName, size: folderStat.isFile() ? folderStat.size : 0, modifiedAt: folderStat.mtimeMs });
        continue;
      }
      let size = 0;
      let modifiedAt = folderStat.mtimeMs;
      let error = validateManifest(folderDir);
      let selfContained = false;
      try {
        size = dirSize(folderDir);
        modifiedAt = latestModifiedAt(folderDir, 2);
        selfContained = deliverySelfContained(folderDir);
      } catch (e) {
        error ??= `读目录异常：${(e as Error).message}`;
      }
      r.deliveries.push({
        path: folderDir, name: relName, work: workName, folder: folderName,
        size, modifiedAt, selfContained, isFinal: folderName.includes('定稿'), error,
      });
    }
  }
  return r;
};

/** 规划旧交付目录留或删：最新 N 份、含定稿、未自足、近期、异常或未知作品一律留着，其余旧自足过程交付可删 */
export const planDeliveries = (
  deliveries: readonly DeliveryEntry[],
  knownWorks: ReadonlySet<string>,
  o: { now: number; recentDays: number; deliveryKeep: number },
): WithReasons<DeliveryEntry>[] => {
  const keepCount = Math.max(0, o.deliveryKeep);
  const byWork = new Map<string, DeliveryEntry[]>();
  for (const d of deliveries) {
    if (d.error) continue;
    const list = byWork.get(d.work);
    if (list) list.push(d);
    else byWork.set(d.work, [d]);
  }
  const latestPaths = new Set<string>();
  for (const list of byWork.values()) {
    const sorted = [...list].sort((a, b) => b.modifiedAt - a.modifiedAt || b.folder.localeCompare(a.folder));
    for (const item of sorted.slice(0, keepCount)) latestPaths.add(item.path);
  }
  return deliveries.map((d) => {
    const reasons: KeepReason[] = [];
    if (!knownWorks.has(d.work)) reasons.push({ type: '算不出', note: '代码里没有这部作品' });
    if (d.error) reasons.push({ type: '算不出', note: d.error });
    if (d.isFinal) reasons.push({ type: '交付', note: '名称含定稿' });
    if (!d.selfContained) reasons.push({ type: '交付', note: '未自足（缺 全片-未拉响度.flac）' });
    if (latestPaths.has(d.path)) reasons.push({ type: '最近一份', note: `最新 ${keepCount} 份之一` });
    if (o.now - d.modifiedAt < o.recentDays * dayMs) reasons.push({ type: '近期', note: `${o.recentDays} 天内` });
    return { ...d, reason: reasons };
  });
};
