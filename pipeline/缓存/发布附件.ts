// anim cache gc 的「发布」一类：<数据根>/cache/发布/ 里 anim assets pack 打的附件 tar（分发/发布.ts）。pack 换掉的旧 tar 以前只能手删。
// 各检出（主检出、各 worktree；读工作区里的锁，没提交的也算）各作品的 发布锁.json 都不再引用的才删。
// 留：有锁引用的；近 N 天打的（新锁可能还没写进哪个检出）；有一份锁读不出就整类都留（算不出）。打包中途留下的 .写入中-<pid>、.列表 1 天内留。
// 不看 --work：地形 tar 按版本起名，几部作品可能引用同一个，锁要全读。删掉的已传 Release 的能 anim assets pull 回来；没传的锁里还引用着，不会删。
import fs from 'node:fs';
import path from 'node:path';
import { readReleaseLock, releaseLockPath } from '../分发/发布锁.ts';
import { isTempName, type DirEntry, type KeepReason, type PlainFile, type WithReasons } from './回收.ts';

const dayMs = 24 * 3600 * 1000;

/** 附件名 → 引用它的锁（「<检出> <作品>」）；读不出的锁另列 */
export type ReleaseRefs = { byName: Map<string, string[]>; unreadable: string[] };

/** workRoots：[说明, 作品根]，说明给报告看（如「主检出 应力转动」）；同一个作品根只读一次 */
export const collectReleaseRefs = (workRoots: readonly (readonly [string, string])[]): ReleaseRefs => {
  const r: ReleaseRefs = { byName: new Map(), unreadable: [] };
  const seen = new Set<string>();
  for (const [label, workRoot] of workRoots) {
    const lockFile = path.resolve(releaseLockPath(workRoot));
    if (seen.has(lockFile)) continue;
    seen.add(lockFile);
    let names: string[];
    try {
      names = readReleaseLock(workRoot)?.attachments.map((a) => a.name) ?? [];
    } catch (e) {
      r.unreadable.push(`${lockFile}（${(e as Error).message}）`);
      continue;
    }
    for (const n of names) r.byName.set(n, [...new Set([...(r.byName.get(n) ?? []), label])]);
  }
  return r;
};

export type ReleaseDirScan = { attachments: PlainFile[]; tempFiles: PlainFile[]; unknownFiles: DirEntry[] };

/** 扫 cache/发布/：.tar 是附件，打包中途的残留另列，别的只报告 */
export const scanReleaseDir = (dir: string): ReleaseDirScan => {
  const r: ReleaseDirScan = { attachments: [], tempFiles: [], unknownFiles: [] };
  if (!fs.existsSync(dir)) return r;
  for (const name of fs.readdirSync(dir).sort()) {
    const p = path.join(dir, name);
    const st = fs.statSync(p, { throwIfNoEntry: false });
    if (!st) continue;
    const f = { path: p, size: st.size, modifiedAt: st.mtimeMs };
    if (st.isFile() && (isTempName(name) || name.endsWith('.tar.列表'))) r.tempFiles.push(f);
    else if (st.isFile() && name.endsWith('.tar')) r.attachments.push(f);
    else r.unknownFiles.push({ ...f, name });
  }
  return r;
};

/** 附件 tar：有锁引用的留（在用），近 天数 天打的留（近期）；有锁读不出时全留（算不出）。打包残留 1 天内留 */
export const planReleaseFiles = (scan: ReleaseDirScan, refs: ReleaseRefs, o: { now: number; days: number }): WithReasons<PlainFile>[] => [
  ...scan.attachments.map((f) => {
    const reasons: KeepReason[] = (refs.byName.get(path.basename(f.path)) ?? []).map((who) => ({ type: '在用' as const, note: `${who} 的发布锁` }));
    if (o.now - f.modifiedAt < o.days * dayMs) reasons.push({ type: '近期', note: `${o.days} 天内打的` });
    if (refs.unreadable.length) reasons.push({ type: '算不出', note: `有发布锁读不出：${refs.unreadable[0]}` });
    return { ...f, reason: reasons };
  }),
  ...scan.tempFiles.map((f) => ({ ...f, reason: o.now - f.modifiedAt < dayMs ? [{ type: '近期' as const, note: '1 天内，可能还在打包' }] : [] })),
];
