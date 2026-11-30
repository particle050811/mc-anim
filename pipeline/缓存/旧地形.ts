// anim cache gc 的「旧地形」一类：<数据根>/terrain/<包>/<版本>/ 里已不再被任何检出或发布锁引用的旧版本目录。
// 极度保守的保留原则（同 发布附件.ts）：
//   1. 收集主检出与所有 git worktree 工作区里 assets/地形版本.json 登记的全部版本（完整、裁级 trimmed.version/from、全部 policies 模拟起级与覆盖层）；
//   2. 收集全部检出下全部作品 发布锁.json 里引用的地形版本（含 backup 完整包备份及附件名兜底）；
//   3. 任一 worktree 不可达、作品表读不出、地形版本表或发布锁读不出/格式异常，整类跳过保留（算不出）；
//   4. 保留近 recentDays（默认 2 天）内新建或改动的版本目录，防误删刚烘完还没登记的包；
//   5. 只认 12 位小写十六进制版本目录，不跟随符号链接，其余条目只报告不删。不看 --work（地形包跨作品共用）。
import fs from 'node:fs';
import path from 'node:path';
import { readReleaseLock, releaseLockPath } from '../分发/发布锁.ts';
import { dirSize, latestModifiedAt, type DirEntry, type KeepReason, type WithReasons } from './回收.ts';

const dayMs = 24 * 3600 * 1000;
const versionPattern = /^[0-9a-f]{12}$/;
const terrainTarNamePattern = /^terrain-([0-9a-f]{12})\.tar$/;

export type TerrainVersionEntry = DirEntry & { pack: string; version: string };
export type TerrainDirScan = { versions: TerrainVersionEntry[]; unknownEntries: DirEntry[] };
export type TerrainCheckoutSource = {
  /** 检出展示名（如「主检出」「海面倒影」） */
  label: string;
  checkoutRoot: string;
  /** 该检出下各作品的 [展示名, 作品根] */
  workRoots: readonly (readonly [string, string])[];
};

/**
 * byKey："<包>/<版本>" → 引用来源列表；
 * fallbackVersions：仅从发布锁附件名解析出的版本 hash 兜底；
 * unreadable：任何不可读检出、地形版本表、发布锁（非空时整类保守留着）。
 */
export type TerrainRefs = {
  byKey: Map<string, string[]>;
  fallbackVersions: Map<string, string[]>;
  unreadable: string[];
};

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const addRef = (map: Map<string, string[]>, key: string, label: string) => {
  const prev = map.get(key);
  if (!prev) map.set(key, [label]);
  else if (!prev.includes(label)) prev.push(label);
};

const extractPackRecord = (packName: string, record: unknown, label: string, refs: TerrainRefs, sourcePath: string) => {
  if (!isRecord(record)) {
    refs.unreadable.push(`${sourcePath}（包「${packName}」结构不是对象）`);
    return;
  }
  if (typeof record.version !== 'string' || !record.version) {
    refs.unreadable.push(`${sourcePath}（包「${packName}」缺少 version 字段）`);
    return;
  }
  addRef(refs.byKey, `${packName}/${record.version}`, label);
  if (record.trimmed !== undefined) {
    if (!isRecord(record.trimmed) || typeof record.trimmed.version !== 'string' || !record.trimmed.version) {
      refs.unreadable.push(`${sourcePath}（包「${packName}」的 trimmed 结构异常）`);
      return;
    }
    addRef(refs.byKey, `${packName}/${record.trimmed.version}`, `${label}（裁级）`);
    if (typeof record.trimmed.from === 'string' && record.trimmed.from) {
      addRef(refs.byKey, `${packName}/${record.trimmed.from}`, `${label}（裁级来源）`);
    }
  }
  if (record.policies !== undefined) {
    if (!isRecord(record.policies)) {
      refs.unreadable.push(`${sourcePath}（包「${packName}」的 policies 结构不是对象）`);
      return;
    }
    for (const [policyKey, subRecord] of Object.entries(record.policies)) {
      extractPackRecord(packName, subRecord, `${label}（策略 ${policyKey}）`, refs, sourcePath);
    }
  }
};

/** 收集所有检出的 assets/地形版本.json 与各作品 发布锁.json 中的地形版本引用；extraUnreadable 透传检出发现阶段的失败 */
export const collectTerrainRefs = (sources: readonly TerrainCheckoutSource[], extraUnreadable: readonly string[] = []): TerrainRefs => {
  const refs: TerrainRefs = { byKey: new Map(), fallbackVersions: new Map(), unreadable: [...extraUnreadable] };
  const seenTables = new Set<string>();
  const seenLocks = new Set<string>();

  for (const src of sources) {
    const tableFile = path.resolve(path.join(src.checkoutRoot, 'assets', '地形版本.json'));
    if (!seenTables.has(tableFile)) {
      seenTables.add(tableFile);
      if (!fs.existsSync(tableFile)) {
        refs.unreadable.push(`${tableFile}（文件不存在）`);
      } else {
        try {
          const parsed: unknown = JSON.parse(fs.readFileSync(tableFile, 'utf8'));
          if (!isRecord(parsed) || !isRecord(parsed.pack)) {
            refs.unreadable.push(`${tableFile}（缺少 pack 对象）`);
          } else {
            for (const [packName, record] of Object.entries(parsed.pack)) {
              extractPackRecord(packName, record, `${src.label} 地形版本.json`, refs, tableFile);
            }
          }
        } catch (e) {
          refs.unreadable.push(`${tableFile}（${(e as Error).message}）`);
        }
      }
    }

    for (const [workLabel, workRoot] of src.workRoots) {
      const lockFile = path.resolve(releaseLockPath(workRoot));
      if (seenLocks.has(lockFile)) continue;
      seenLocks.add(lockFile);
      let lock: ReturnType<typeof readReleaseLock>;
      try {
        lock = readReleaseLock(workRoot);
      } catch (e) {
        refs.unreadable.push(`${lockFile}（${(e as Error).message}）`);
        continue;
      }
      if (!lock) continue;
      if (!isRecord(lock) || !Array.isArray(lock.attachments)) {
        refs.unreadable.push(`${lockFile}（attachments 字段异常）`);
        continue;
      }
      for (const att of lock.attachments) {
        if (!isRecord(att)) {
          refs.unreadable.push(`${lockFile}（附件项不是对象）`);
          continue;
        }
        if (att.terrain !== undefined) {
          if (!isRecord(att.terrain) || typeof att.terrain.pack !== 'string' || !att.terrain.pack || typeof att.terrain.version !== 'string' || !att.terrain.version) {
            refs.unreadable.push(`${lockFile}（地形附件字段异常）`);
            continue;
          }
          const suffix = att.terrain.backup ? '（完整备份）' : '';
          addRef(refs.byKey, `${att.terrain.pack}/${att.terrain.version}`, `${workLabel} 的发布锁${suffix}`);
        } else if (typeof att.name === 'string') {
          const m = terrainTarNamePattern.exec(att.name);
          if (m) addRef(refs.fallbackVersions, m[1]!, `${workLabel} 的发布锁附件名`);
        }
      }
    }
  }
  return refs;
};

/** 扫 <数据根>/terrain/<包>/<版本>/：只认 12 位小写十六进制真实目录，其余条目只报告不删 */
export const scanTerrainDir = (root: string): TerrainDirScan => {
  const r: TerrainDirScan = { versions: [], unknownEntries: [] };
  if (!fs.existsSync(root)) return r;
  for (const packName of fs.readdirSync(root).sort()) {
    if (packName === '.DS_Store') continue;
    const packDir = path.join(root, packName);
    const packStat = fs.lstatSync(packDir, { throwIfNoEntry: false });
    if (!packStat) continue;
    if (!packStat.isDirectory()) {
      r.unknownEntries.push({ path: packDir, name: packName, size: packStat.isFile() ? packStat.size : 0, modifiedAt: packStat.mtimeMs });
      continue;
    }
    for (const verName of fs.readdirSync(packDir).sort()) {
      if (verName === '.DS_Store') continue;
      const verDir = path.join(packDir, verName);
      const verStat = fs.lstatSync(verDir, { throwIfNoEntry: false });
      if (!verStat) continue;
      const relName = `${packName}/${verName}`;
      if (verStat.isDirectory() && versionPattern.test(verName)) {
        r.versions.push({ path: verDir, name: relName, pack: packName, version: verName, size: dirSize(verDir), modifiedAt: latestModifiedAt(verDir, 3) });
      } else {
        r.unknownEntries.push({ path: verDir, name: relName, size: dirSize(verDir), modifiedAt: latestModifiedAt(verDir, 1) });
      }
    }
  }
  return r;
};

/** 规划旧地形版本目录留或删：任何检出/版本表/发布锁读不出时整类留着；引用到的留；近期改动的留 */
export const planTerrainVersions = (
  scan: TerrainDirScan,
  refs: TerrainRefs,
  o: { now: number; days: number },
): WithReasons<TerrainVersionEntry>[] =>
  scan.versions.map((e) => {
    const reasons: KeepReason[] = [];
    for (const who of refs.byKey.get(`${e.pack}/${e.version}`) ?? []) reasons.push({ type: '在用', note: who });
    for (const who of refs.fallbackVersions.get(e.version) ?? []) reasons.push({ type: '在用', note: who });
    if (o.now - e.modifiedAt < o.days * dayMs) reasons.push({ type: '近期', note: `${o.days} 天内` });
    if (refs.unreadable.length) reasons.push({ type: '算不出', note: `有地形版本表或发布锁读不出：${refs.unreadable[0]}` });
    return { ...e, reason: reasons };
  });
