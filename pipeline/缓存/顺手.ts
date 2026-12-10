// 顺手回收：anim cache gc 里便宜的几类，每天第一次 anim still、anim preview new 时顺手删（用户 12-06 要把 gc 便宜的那部分挂到常跑的命令上，不拖慢它）。
// 挑哪几类、一天一次是 Agent 定的：只挑只 stat、不读内容、不算哈希、删了也不用过渲染闸的——运行记录（按文件名的时间）、列段、webpack 缓存，
// 实测三类一起不到 1 秒。草稿不在里面：按日期起名的建草稿夹时已经清了（环境/草稿.ts），剩下不按日期起名的几十 MB 留给 gc。
// 不挑的：母版要算全片指纹（几十秒）、去重要算哈希，旧交付、旧地形、发布附件、残留要读 manifest、锁和 .指纹.json，
// 逐帧校验的基准图 anim verify frames --compare 可能正读着（不过闸会撞上），都留给 anim cache gc。
// 一天一次看 run/logs/顺手回收.tsv 的改动时间，每次做完往里记一行；出错只报一行，不挡命令。
import fs from 'node:fs';
import path from 'node:path';
import { dataPath } from '../环境/配置.ts';
import { sizeText } from './回收.ts';
import { computeReclaimPlan, defaultDays, defaultDeliveryKeep, defaultWebpackMaxBytes, runReclaim, type ReclaimClass, type ReclaimPlan } from './计划.ts';

export const casualKinds: readonly ReclaimClass[] = ['运行记录', '列段', '区段网格', 'webpack'];
const intervalMs = 24 * 3600 * 1000;
export const casualLogFile = () => dataPath('run', 'logs', '顺手回收.tsv');

/** 计划里各类要删几项（webpack 按检出合在一起） */
const deletionsByKind = (plan: ReclaimPlan): [string, number][] =>
  (
    [
      ['运行记录', plan.runRecords.filter((x) => !x.reason.length).length],
      ['列段', plan.columnSegs.filter((x) => !x.reason.length).length],
      ['区段网格', (plan.sectionMeshes ?? []).filter((x) => !x.reason.length).length],
      ['webpack', plan.webpack.flatMap((w) => w.entryList).filter((x) => !x.reason.length).length],
    ] as [string, number][]
  ).filter(([, n]) => n);

/** 到点了就回收一遍；没到点只 stat 一个文件就返回。kinds 只给测试（webpack 一类会扫本机所有检出） */
export const casualReclaim = async (o: { now?: number; logFile?: string; log?: (line: string) => void; kinds?: readonly ReclaimClass[] } = {}) => {
  const now = o.now ?? Date.now();
  const log = o.log ?? ((line: string) => console.error(line));
  const file = o.logFile ?? casualLogFile();
  try {
    const st = fs.statSync(file, { throwIfNoEntry: false });
    if (st && now - st.mtimeMs < intervalMs) return;
    // 先把时间占上：同时起的几条命令只有一条去做
    fs.mkdirSync(path.dirname(file), { recursive: true });
    if (!st) fs.writeFileSync(file, '时间（UTC）\t删了几项\t大小\t各类\n');
    fs.utimesSync(file, new Date(now), new Date(now));
    const options = {
      work: [], type: new Set(o.kinds ?? casualKinds), now,
      recentDays: defaultDays.recent, draftHours: defaultDays.draftHours, draftDays: defaultDays.draftDays, runRecordDays: defaultDays.runRecord,
      webpackDays: defaultDays.webpack, webpackMaxBytes: defaultWebpackMaxBytes, columnSegDays: defaultDays.columnSeg, frameCheckDays: defaultDays.frameCheck, cutPieceDays: defaultDays.cutPiece, deliveryKeep: defaultDeliveryKeep,
    };
    const plan = await computeReclaimPlan(options, () => {}, { reportOnly: false });
    const byKind = deletionsByKind(plan);
    const r = byKind.length ? await runReclaim(plan, options, now) : { deletedCount: 0, deletedSize: 0, failed: [] as string[] };
    const kinds = byKind.map(([k, n]) => `${k} ${n}`).join('、');
    fs.appendFileSync(file, `${new Date(now).toISOString().replace(/\.\d+Z$/, 'Z')}\t${r.deletedCount}\t${r.deletedSize}\t${kinds}\n`);
    fs.utimesSync(file, new Date(now), new Date(now));
    if (r.deletedCount) log(`顺手回收：删了 ${r.deletedCount} 项 ${sizeText(r.deletedSize)}（${kinds}；每天一次，全量用 anim cache gc）`);
    for (const x of r.failed) log(`!! 顺手回收没删成：${x}`);
  } catch (e) {
    log(`!! 顺手回收没做成（不影响这条命令）：${(e as Error).message}`);
  }
};
