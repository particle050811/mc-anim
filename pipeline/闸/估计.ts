import fs from 'node:fs';
import path from 'node:path';
import { detailFilePart, detailFileTag, listFiles, readJson } from './文件.ts';
import type { TaskDecl } from './任务.ts';
/** 表的最后几条（新的在前）；取 返回 null 的行不算。 */
const tailTableValue = (file: string, readColumn: (cols: string[]) => number | null) => {
    const values: number[] = [];
    try {
        for (const l of fs.readFileSync(file, 'utf8').trim().split('\n').reverse()) {
            const n = readColumn(l.split('\t'));
            if (n !== null)
                values.push(n);
            if (values.length === 5)
                break;
        }
    }
    catch { /* 尚无样本 */ }
    return values;
};
type Detail = {
    label: string;
    summary?: {
        frameCount: number;
        firstFrameMs: number;
        medianMs: number;
    };
    system?: {
        treeFootprintGiB?: number;
    }[];
};
const labelPrefix = (taskKind: string, taskDecl: TaskDecl) => taskKind + ':' + (taskDecl.work ? taskDecl.work + '/' : '');
const matchesTag = (label: string, prefix: string, { segment, level }: TaskDecl) => label.startsWith(prefix) && (!segment || label.includes('/' + segment + ':')) && (!level || label.endsWith(':' + level));
/** 这类活最近 5 份明细里读得出的值，新的在前。 */
const recentDetailValues = <T>(taskKind: string, taskDecl: TaskDecl, logRoot: string, read: (d: Detail) => T | null): T[] => {
    const dir = path.join(logRoot, '渲染明细'), labelStart = labelPrefix(taskKind, taskDecl);
    // 只对明细写入器的标准文件名预筛；旧名仍读内容。文件名有转义碰撞，最终以 JSON 的标签为准。
    const prefix = detailFilePart(labelStart), segmentPart = taskDecl.segment && detailFilePart('/' + taskDecl.segment + ':');
    const values: T[] = [];
    for (const name of listFiles(dir).sort().reverse()) {
        const tag = detailFileTag(name);
        if (tag && (!tag.startsWith(prefix) || (segmentPart && !tag.includes(segmentPart)))) continue;
        const d = readJson<Detail>(path.join(dir, name)), value = d && matchesTag(d.label ?? '', labelStart, taskDecl) ? read(d) : null;
        if (value !== null && values.push(value) === 5)
            break;
    }
    return values;
};
/** 这类活以往整棵进程树的峰值（GB），取最近几份里最大的；没量过是 null，由调用方按最坏的算。出图时十秒才采一次，真峰值会再高一点 */
export const measuredPeakGb = (taskDecl: TaskDecl, logRoot: string): number | null => {
    const kind = taskDecl.purpose === '认指纹' ? '认指纹' : taskDecl.kind ?? 'render';
    const peaks = recentDetailValues(kind, taskDecl, logRoot, d => { const xs = (d.system ?? []).flatMap(s => s.treeFootprintGiB ?? []); return xs.length ? Math.max(...xs) : null; });
    return peaks.length ? Math.max(...peaks) : null;
};
/**
 * 明细 > 阶段表 > 耗时表。still 只用纯出帧记录，不能用含排队的 anim still 命令总时长；
 * render 的耗时表行从拿锁后算，可以作回退。级别差一档每帧差很多，声明了级别就只认同级。
 */
export const estimate = (taskDecl: TaskDecl, logRoot: string): number | null => {
    const taskKind = taskDecl.kind ?? 'render', prefix = labelPrefix(taskKind, taskDecl), matches = (label = '') => matchesTag(label, prefix, taskDecl);
    let samples = recentDetailValues(taskKind, taskDecl, logRoot, d => d.summary ? (d.summary.firstFrameMs + Math.max(0, (taskDecl.frameCount ?? d.summary.frameCount) - 1) * d.summary.medianMs) / 1000 : null);
    if (!samples.length)
        samples = tailTableValue(path.join(logRoot, '阶段耗时.tsv'), cols => cols[2] === '出帧' && matches(cols[1]) ? Number(cols[3]) : null);
    if (!samples.length && taskKind === 'render')
        samples = tailTableValue(path.join(logRoot, '耗时.tsv'), cols => matches(cols[1]) && cols[3] === '0' ? Number(cols[2]) : null);
    const valid = samples.filter(Number.isFinite).sort((a, b) => a - b);
    return valid.length ? valid[Math.floor(valid.length / 2)]! : null;
};
