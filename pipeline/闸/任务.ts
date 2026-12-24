import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { dataPath, config } from '../环境/配置.ts';
import { readCaller, type Caller } from './发起者.ts';
import { recordSchedulerEvent } from './调度日志.ts';
import { readJson, writeJson, listFiles, promptOnly } from './文件.ts';
import { registerCleanup } from '../环境/收尾.ts';
import { pidReplaced, processAlive } from './锁.ts';
import { readDirective, directiveFile } from './指令.ts';
import type { SchedulerEnv } from './调度环境.ts';
import { load1Min } from '../环境/资源.ts';
export type TaskDecl = {
    kind?: string;
    work?: string;
    segment?: string;
    frameCount?: number;
    /** 帧号摘要：只为认出重复的票，帧多时截短。 */
    frame?: string;
    level?: string;
    estimatedSec?: number | null;
    purpose?: string;
    itemCount?: number;
    连贯?: {
        why: string;
    };
    noRender?: boolean;
    /** 静帧认得渲染副位（副位.ts）。旧代码的票没有这一项，排队时按只认主位算 */
    sideSlot?: boolean;
    canYield?: boolean;
    /** anim --low-priority（ANIM_PRIORITY=low）：票排在所有普通票后面，多段批有普通票在等就在项间让开 */
    lowPriority?: boolean;
    needsLoad?: boolean;
    /** needsLoad 时 1 分钟负载要低于 核数×它 才放行（默认 0.8）；测速要更空的机器，见 测速.ts */
    loadLimit?: number;
};
export type { SchedulerEnv };
export type TaskInfo = {
    task: string;
    start: number;
    heartbeat: number;
    initiator: Caller;
    decl: TaskDecl;
    host: string;
    ticket?: string;
    /** 被杀时说得清当时在干嘛；崩溃事件也从在跑文件带出来。 */
    then?: '排队' | '持锁' | '';
};
const liveTasks = new Map<string, ReturnType<typeof buildTask>>();
export const resolveSchedulerEnv = (e: Partial<SchedulerEnv> = {}): SchedulerEnv => ({ lockDir: e.lockDir ?? config('锁目录'),
    logDir: e.logDir ?? (e.lockDir ? path.join(e.lockDir, 'logs') : dataPath('run', 'logs', '调度')),
    schedulerDir: e.schedulerDir ?? (e.lockDir ? path.join(e.lockDir, 'state') : dataPath('run', '调度')), localHost: e.localHost ?? config('主机'),
    caller: e.caller ?? readCaller(), nowMs: e.nowMs ?? Date.now });
const buildTask = (e: SchedulerEnv, taskDecl: TaskDecl, onEnd?: (exitCode: number) => void) => {
    const now = e.nowMs();
    const info: TaskInfo = { task: `${now.toString(36)}-${process.pid}-${randomUUID().slice(0, 8)}`, start: now, heartbeat: now, initiator: e.caller, decl: taskDecl, host: e.localHost };
    const file = path.join(e.lockDir, '在跑', info.task + '.json');
    const save = () => promptOnly('在跑登记', () => writeJson(file, info));
    save();
    const logEvent = (eventName: string, fields: Record<string, unknown> = {}) => recordSchedulerEvent(e.logDir, eventName, { task: info.task, initiator: info.initiator, decl: info.decl, ...fields }, e.nowMs());
    logEvent('任务起');
    promptOnly('盯未挂记录', () => checkWatch(e, info));
    let ended = false;
    const finish = (exitCode = 0, signal?: string, errorText?: string) => {
        if (ended)
            return;
        ended = true;
        clearInterval(timer);
        undo();
        const directive = readDirective(e, info.task), cancel = directive?.动作 === '取消' ? directive : undefined, now = e.nowMs();
        if (signal) {
            if (cancel)
                console.error(`被调度取消：${cancel.why}，不要原样重发`);
            logEvent('被杀', { signal: signal, exitCode: exitCode, why: cancel?.why, ticket: info.ticket, then: info.then || '其他', elapsedSec: (now - info.start) / 1000, afterCancelSec: cancel?.timestamp ? (now - cancel.timestamp) / 1000 : undefined, machine: { load: load1Min() } });
        }
        logEvent('任务止', { ticket: info.ticket, exitCode: exitCode, signal: signal, errors: errorText, sec: (now - info.start) / 1000 });
        promptOnly('耗时记录', () => {
            if (onEnd)
                onEnd(exitCode);
            else {
                const timingFile = path.join(e.logDir, '..', '耗时.tsv');
                fs.mkdirSync(path.dirname(timingFile), { recursive: true });
                const line = [new Date(info.start).toISOString(), `脚本 ${taskDecl.kind ?? '过闸'}`, ((e.nowMs() - info.start) / 1000).toFixed(1), exitCode, e.localHost, info.initiator.command].join('\t') + '\n';
                fs.appendFileSync(timingFile, line);
            }
        });
        promptOnly('在跑登记', () => {
            fs.rmSync(file, { force: true });
            fs.rmSync(directiveFile(e, info.task), { force: true });
        });
        liveTasks.delete(e.lockDir);
    };
    const undo = registerCleanup(finish);
    const timer = setInterval(() => { info.heartbeat = e.nowMs(); save(); }, 30000);
    timer.unref();
    return { info, logEvent, endedAt: finish, update: (taskDecl: TaskDecl, ticket?: string, phase = info.then) => { info.decl = taskDecl; info.ticket = ticket; info.then = phase; save(); } };
};
export const openTask = (e: SchedulerEnv, taskDecl: TaskDecl, onDone?: (exitCode: number) => void) => {
    let t = liveTasks.get(e.lockDir);
    if (!t) {
        t = buildTask(e, taskDecl, onDone);
        liveTasks.set(e.lockDir, t);
    }
    return t;
};
export type WatchRecord = {
    pid: number;
    session: string;
    source?: string;
    mode?: 'watch' | 'hook';
    hostPid?: number;
    start?: number;
    updatedAt?: number;
};
/** 同步钩子（Antigravity / Gemini CLI）每轮刷新登记，2 小时内且宿主进程存活即视为已挂看守。 */
export const hookLeaseTtlMs = 7_200_000;
export const isWatchRecordAlive = (x: WatchRecord | null | undefined, nowMs: number): x is WatchRecord => {
    if (!x)
        return false;
    if (x.mode === 'hook') {
        const last = x.updatedAt ?? x.start ?? 0;
        if (nowMs - last > hookLeaseTtlMs)
            return false;
        return x.hostPid ? processAlive(x.hostPid) : true;
    }
    return x.pid > 0 && processAlive(x.pid);
};
export const checkWatch = (e: SchedulerEnv, taskInfo: TaskInfo) => {
    // 挂盯是给接入通用告警钩子的 Agent 会话（Claude Code、Antigravity/Gemini、Codex）定的纪律；人手在终端跑看到这句只会困惑（11-14 在 Windows 上从 GitHub 走一遍时见到）
    if (e.caller.source === '人' || !e.caller.session)
        return;
    const dir = path.join(e.schedulerDir, '盯'), now = e.nowMs();
    if (listFiles(dir).some(n => {
        const x = readJson<WatchRecord>(path.join(dir, n));
        return isWatchRecordAlive(x, now) && x.session === e.caller.session && (!x.source || x.source === e.caller.source);
    }))
        return;
    const f = path.join(e.schedulerDir, `未挂-${e.caller.session || process.pid}.json`);
    const prevCheck = readJson<{
        timestamp: number;
    }>(f);
    if (prevCheck && now - prevCheck.timestamp < 600000)
        return;
    writeJson(f, { timestamp: now });
    console.error('!! 盯未挂：请主 Agent 挂 anim sched watch（或确认通用告警钩子已启用）；任务照常排队');
    recordSchedulerEvent(e.logDir, '盯未挂', { task: taskInfo.task, initiator: e.caller }, now);
};
/** unlink 的胜者才记崩溃，多个等待者不会重复归因；跨主机不按本机 pid 猜死。 */
export const cleanCrashed = (e: SchedulerEnv, isAlive = (pid: number, heartbeat: number) => processAlive(pid) && !pidReplaced(pid, heartbeat)) => {
    for (const fileName of listFiles(path.join(e.lockDir, '在跑'))) {
        const file = path.join(e.lockDir, '在跑', fileName), t = readJson<TaskInfo>(file);
        if (!t || t.host !== e.localHost || isAlive(t.initiator.pid, t.heartbeat))
            continue;
        try {
            fs.unlinkSync(file);
        }
        catch {
            continue;
        }
        recordSchedulerEvent(e.logDir, '崩溃', t, e.nowMs());
    }
};
export const hasTask = (lockDir: string) => liveTasks.has(lockDir);
