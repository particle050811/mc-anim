import fs from 'node:fs';
import path from 'node:path';
import { UsageError } from '../cli/参数.ts';
import { writeJson, readJson, promptOnly } from './文件.ts';
import { readNewEvents, type LogPosition, type SchedulerEvent } from './调度日志.ts';
import { processAlive, tryLocked, lockPath } from './锁.ts';
import { readState, oneLineStatus, type SchedulerState } from './看.ts';
import { monitorRound, type AlertOwner } from './告警.ts';
import { parseTicket } from './票.ts';
import type { SchedulerEnv, WatchRecord } from './任务.ts';
export const timeoutExitCode = 124;
const maxPerRound = 3;
/** 新会话第一次挂：更早的事当新事件报，只会让人去查不存在的事故。默认挂 29 分钟，30 分钟内的算重挂间隙里该知道的。 */
const firstAttachLookbackMs = 1800_000;
const safeSlug = (s: string) => s.replace(/[^a-zA-Z0-9._-]/g, '_');
const initiatorOwner = (x: unknown): { source?: string; session?: string } => {
    const ini = (x as { initiator?: { source?: string; session?: string } } | undefined)?.initiator;
    return { source: ini?.source, session: ini?.session };
};
/** 此刻有任务在跑、持锁或排队的会话归属；人手起的、旧闸的没有会话，记成空串。 */
const activeOwners = (s: SchedulerState): AlertOwner[] => {
    const out: AlertOwner[] = [], seen = new Set<string>();
    const pushOwner = (o: { source?: string; session?: string }) => {
        const source = o.source || '人', session = o.session ?? '';
        const key = `${source}:${session}`;
        if (seen.has(key)) return;
        seen.add(key);
        out.push({ source, session });
    };
    for (const x of s.在跑) pushOwner(initiatorOwner(x));
    for (const x of s.lockHolders) if (!x.死) pushOwner(initiatorOwner(x));
    for (const t of s.ticket) if (!t.死) pushOwner(initiatorOwner(t.content));
    return out;
};
const recordedActiveOwners = (x: SchedulerEvent): AlertOwner[] | null => {
    const raw = x.activeOwners;
    if (!Array.isArray(raw)) return null;
    return raw.map(item => {
        const obj = item as { source?: unknown; session?: unknown } | null;
        return { source: typeof obj?.source === 'string' ? obj.source : '', session: typeof obj?.session === 'string' ? obj.session : '' };
    });
};
const eventOwner = (x: SchedulerEvent): { source?: string; session?: string } => {
    if (x.event === '告警') {
        const ini = initiatorOwner(x);
        return {
            source: typeof x.source === 'string' ? x.source : ini.source,
            session: typeof x.session === 'string' ? x.session : ini.session,
        };
    }
    if (x.event === '回收死锁')
        return initiatorOwner(x.prevHolder);
    return initiatorOwner(x);
};
/**
 * 严格归属比对：带会话的看守只接自己的事件，绝不跨会话或跨客户端误告（用户 12-07 定）。
 * 两边都有明确客户端来源（非「人」）时，来源也必须一致，避免 Claude Code 与 Antigravity/Gemini 串台。
 */
const ownerMatches = (owner: { source?: string; session?: string }, mySource: string, mySession: string): boolean => {
    if (!owner.session || owner.session !== mySession)
        return false;
    if (owner.source && mySource && mySource !== '人' && owner.source !== mySource)
        return false;
    return true;
};
/**
 * 告警按归属严格分发（用户 11-15 定按归属、12-07 定通用钩子接入 Claude Code 与 Gemini 且杜绝跨会话/跨客户端误告）：
 * - 人手挂的 盯（没有会话）或显式 --all：什么都看；
 * - 任务类（排队长、等内存、持锁超时、无帧、持锁者死、静帧重复失败、崩溃、回收死锁、放行过期等）：只醒归属本 (source, session) 的会话；
 * - 机器/全局类（负载、内存压力、发热、swap 增长、队深、孤儿 Chrome）：只醒告警发生时（activeOwners）或此刻在机器上有活的会话；
 * - 不再把别人（别的客户端、别的会话、未归属/旧 worktree、人手终端任务）的告警兜底广播给闲着的 Claude Code。
 */
const judgeWake = (e: SchedulerEnv, x: SchedulerEvent, getState: () => SchedulerState, all: boolean): '醒' | '跳' => {
    const mySession = e.caller.session, mySource = e.caller.source;
    if (['路完', '路败'].includes(x.event)) {
        const owner = initiatorOwner(x);
        if (!mySession) return all ? '醒' : (owner.session ? '跳' : '醒');
        return ownerMatches(owner, mySource, mySession) ? '醒' : '跳';
    }
    if (!['告警', '崩溃', '回收死锁', '放行过期'].includes(x.event))
        return '跳';
    // 人手挂的 盯（没有会话）或显式 --all，什么都看
    if (!mySession || all)
        return '醒';
    if (x.event === '告警' && ['机器', '全局'].includes(String(x.subject))) {
        const owners = recordedActiveOwners(x) ?? activeOwners(getState());
        return owners.some(o => ownerMatches(o, mySource, mySession)) ? '醒' : '跳';
    }
    return ownerMatches(eventOwner(x), mySource, mySession) ? '醒' : '跳';
};
const taskEnded = (x: SchedulerEvent, task: string) => (x.event === '任务止' || x.event === '崩溃') && x.task === task;
/** 票会改名，一个任务多张票，看 又只显示 #pid：一律按日志里见过的名字解析成任务 id。同 pid 取最新，pid 会复用。 */
const parseTask = (schedDir: string, target: string) => {
    const { 行: rows, endCursor } = readNewEvents(schedDir), pid = Number(/^#?(\d+)$/.exec(target)?.[1]);
    const matchesEvent = (x: SchedulerEvent) => [x.task, x.ticket, x.原序, x.新序, x.原名, x.新名].includes(target) || (pid > 0 && ((x.initiator as { pid?: number } | undefined)?.pid === pid || parseTicket(String(x.ticket))?.pid === pid));
    const task = rows.findLast(r => r.events.task && matchesEvent(r.events))?.events.task;
    if (!task)
        throw new UsageError(`--task ${target} 在调度日志里找不到；要 #pid、任务 id 或票名。旧闸的任务不写日志，用 anim sched wait --pid`);
    return { task: task, stoppedEvent: rows.findLast(r => taskEnded(r.events, task))?.events, 位: endCursor };
};
const describeEvent = (x: SchedulerEvent) => {
    const initiator = x.initiator as { pid?: number } | undefined, eventDecl = x.decl as { segment?: string } | undefined, prevHolder = x.prevHolder as { pid?: number } | undefined;
    const source = x.lane ?? (x.event === '回收死锁' ? `#${prevHolder?.pid ?? '?'}` : x.pid !== undefined ? `#${x.pid} ${x.segment ?? ''}` : x.subject ?? (initiator?.pid ? `#${initiator.pid} ${eventDecl?.segment ?? ''}` : x.task));
    const suffix = Number(x.attempts) > 1 ? ` 第${x.attempts}次` : x.exitCode !== undefined ? ` 退出码${x.exitCode}` : '';
    return `${x.timestamp.slice(5, 19)}Z ${x.event === '告警' ? x.type : x.event} ${String(source).trim()}${suffix}`;
};
const heaviest = (events: SchedulerEvent[]) => { const eventNames = events.map(x => String(x.event === '告警' ? x.type : x.event)); return ['持锁者死', '崩溃', '回收死锁', '内存压力'].find(x => eventNames.includes(x)) ?? eventNames[0]; };
const cursorNameFor = (source: string, session: string) => {
    if (!session) return '游标-人';
    // Claude 与旧数据沿用 游标-<session>，其余客户端带来源前缀防跨客户端测试或重名串游标
    return !source || source === 'claude' || source === '人' ? `游标-${safeSlug(session)}` : `游标-${safeSlug(source)}-${safeSlug(session)}`;
};
export const watchSched = async (e: SchedulerEnv, o: {
    maxSec?: number;
    task?: string;
    once?: boolean;
    all?: boolean;
    hostPid?: number;
    output?: (s: string) => void;
    读?: () => SchedulerState;
    sleep?: (ms: number) => Promise<void>;
    parentAlive?: () => boolean;
} = {}) => {
    const targetTask = o.task ? parseTask(e.logDir, o.task) : undefined;
    const pause = () => (o.sleep ?? (ms => new Promise(r => setTimeout(r, ms))))(5000);
    const startMs = e.nowMs(), parentPid = process.ppid, onceMode = Boolean(o.once), watchAll = Boolean(o.all);
    const watchDir = path.join(e.schedulerDir, '盯');
    const live = onceMode && e.caller.session
        ? path.join(watchDir, `hook-${safeSlug(e.caller.source || 'agent')}-${safeSlug(e.caller.session)}.json`)
        : path.join(watchDir, process.pid + '.json');
    // --task 只等自己的任务，不算挂了看守：它不报告警。
    if (!targetTask) {
        const record: WatchRecord = onceMode
            ? { pid: process.pid, hostPid: o.hostPid ?? parentPid, source: e.caller.source, session: e.caller.session, mode: 'hook', updatedAt: startMs }
            : { pid: process.pid, source: e.caller.source, session: e.caller.session, mode: 'watch', start: startMs };
        promptOnly('盯登记', () => writeJson(live, record));
    }
    // 按客户端和会话一份；同会话两只 盯 共用，一件事只醒一只。
    const cursorName = cursorNameFor(e.caller.source, e.caller.session), cursorFile = path.join(e.schedulerDir, cursorName + '.json'), cursorLock = lockPath(e.schedulerDir, cursorName);
    const pollUnread = (getState: () => SchedulerState, referenceNow: number) => tryLocked(cursorLock, e.localHost, () => {
        const savedCursor = readJson<LogPosition>(cursorFile), cursor = typeof savedCursor?.offset === 'number' ? savedCursor : null;
        const { 行: rows, endCursor } = readNewEvents(e.logDir, cursor);
        const unread: typeof rows = [];
        for (const r of rows) {
            if (cursor || referenceNow - Date.parse(r.events.timestamp) <= firstAttachLookbackMs) {
                if (judgeWake(e, r.events, getState, watchAll) === '醒')
                    unread.push(r);
            }
        }
        const batch = unread.slice(0, maxPerRound), unreported = unread.slice(batch.length);
        // 没报的留在游标后面，下一只接着报；游标写坏了顶多重报，不能挡住这次叫醒。
        const nextCursor = unreported.length ? batch.at(-1)!.dest : endCursor;
        if (nextCursor && (nextCursor.month !== cursor?.month || nextCursor.offset !== cursor.offset))
            promptOnly('盯游标', () => writeJson(cursorFile, nextCursor));
        return { report: batch.map(r => r.events), 余: unreported.map(r => r.events) };
    });
    const emitBatch = (trialResult: { report: SchedulerEvent[]; 余: SchedulerEvent[] }, state: SchedulerState) => {
        (o.output ?? console.log)(`${trialResult.report.map(describeEvent).join('；')}${trialResult.余.length ? `；另${trialResult.余.length}件未报（最重 ${heaviest(trialResult.余)}），重挂接着报` : ''} | ${oneLineStatus(state)}`);
    };
    try {
        if (onceMode) {
            if (targetTask) {
                const { 行: rows } = readNewEvents(e.logDir, targetTask.位), endEvent = targetTask.stoppedEvent ?? rows.find(r => taskEnded(r.events, targetTask.task))?.events;
                if (endEvent) {
                    const s = (o.读 ?? (() => readState(e)))();
                    (o.output ?? console.log)(`${describeEvent(endEvent)} | ${oneLineStatus(s)}`);
                    return 0;
                }
                return timeoutExitCode;
            }
            // 同步钩子单次快检：无新告警时不读机器快照，避免阻塞 Antigravity / Gemini 每轮调用
            let cachedState: SchedulerState | undefined;
            const getState = () => (cachedState ??= (o.读 ?? (() => readState(e)))());
            const trialResult = pollUnread(getState, startMs);
            if (trialResult?.report.length) {
                emitBatch(trialResult, getState());
                return 0;
            }
            return timeoutExitCode;
        }
        while ((o.parentAlive ?? (() => process.ppid === parentPid && processAlive(parentPid)))()) {
            if (e.nowMs() - startMs >= (o.maxSec ?? 1740) * 1000)
                return timeoutExitCode;
            const s = (o.读 ?? (() => readState(e)))();
            promptOnly('监测', () => { monitorRound(e, s); });
            // --task 不碰共用游标：主子 Agent 可能共用会话，子代理读走告警主 Agent 就不醒了；`sched watch --task X && 下一步` 也不能因为别的告警提前走。
            if (targetTask) {
                const { 行: rows, endCursor } = readNewEvents(e.logDir, targetTask.位), endEvent = targetTask.stoppedEvent ?? rows.find(r => taskEnded(r.events, targetTask.task))?.events;
                targetTask.位 = endCursor;
                if (endEvent) {
                    (o.output ?? console.log)(`${describeEvent(endEvent)} | ${oneLineStatus(s)}`);
                    return 0;
                }
                await pause();
                continue;
            }
            const trialResult = pollUnread(() => s, s.timestamp);
            if (trialResult?.report.length) {
                emitBatch(trialResult, s);
                return 0;
            }
            await pause();
        }
        return 0;
    }
    finally {
        // 同步钩子的租约文件保留给 checkWatch 判活，常驻 盯 退出时清掉自己的 pid 登记
        if (!onceMode)
            fs.rmSync(live, { force: true });
    }
};
