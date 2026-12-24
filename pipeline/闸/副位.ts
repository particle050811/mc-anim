// 静帧副位：主位在出别的静帧时，再并着出一张。能不能并只看此刻的真读数（空闲核、空闲内存、两边进程树现在占多少），
// 不按「一段占多少」估：主位一次开几页、同一帧重不重，都已经在读数里了。
// 起因：12-22～12-24 静帧等锁 15.75 小时里 11.1 小时是在等别的工作树的静帧，而一张静帧大半时间只用一个核建场景。
import path from 'node:path';
import type { MemReading } from '../环境/资源.ts';
import { measuredPeakGb } from './估计.ts';
import type { LockRecord } from './看.ts';
import type { TaskDecl } from './任务.ts';

/** 首帧建场景主要吃一个核。一个都不空就一张一张来（用户 10-05：负载太大就一个一个来） */
const sideIdleCores = 1;
/** 两张都涨到头以后至少还空这么多：渲染明细里空闲 20% 往下开始换出，10%～15% 时三分之一的采样段在换出，压力 4 只在 10% 以下见过 */
const floorPercent = 15;
/** 进程树占用把显存、压缩过的页也算上，实测每涨 1 GB，空闲只少按总内存折算的六成多（静帧五成，整段渲染七成多） */
const idlePerFootprint = 0.65;
/** 短活位里一个解码的峰值；守护的 Chrome 出完图不退，还占着的 */
const decodeGb = 0.5, keptGb = 0.5;
/** 没量过的按见过的大头算：静帧、认指纹连出十几帧 */
const unmeasuredStillGb = 6.5, unmeasuredGb = 12;

/** 要独占机器或要删缓存的：它们在跑时不给副位，它们自己也等副位空了才开始 */
export const runsAlone = (d: TaskDecl) => Boolean(d.noRender) || d.kind === 'bench' || d.kind === 'mcai game start';

type SideEnv = {
    logDir: string;
    memFloor: number;
    readMemory: () => MemReading | null;
    readPressure: () => number | null;
    readFootprintGb: (pid: number) => Promise<number | null>;
};
/** 卡在什么；空串是可以去。mainOnlyWaiting：有只认主位的票（旧代码、整段渲染）在等，主位还了以后空闲要回得到渲染下限，不能让它比没有副位时等得更久 */
export const sideBlockedBy = async (e: SideEnv, decl: TaskDecl, main: LockRecord | null, mainOnlyWaiting: boolean, idle: number | null): Promise<'' | '主位' | '空闲核' | '内存'> => {
    if (main?.decl.kind !== 'still')
        return '主位';
    if (idle === null || idle < sideIdleCores)
        return '空闲核';
    const m = e.readMemory();
    if (!m || e.readPressure() === 4)
        return '内存';
    /** 占用多这么多 GB，空闲少几个百分点 */
    const points = (gb: number) => (gb * 2 ** 30 / m.grandTotal) * 100 * idlePerFootprint;
    const [mine, theirs] = await Promise.all([e.readFootprintGb(process.pid), e.readFootprintGb(main.pid)]);
    // 读不到现在占多少就当还没涨，按整个峰值扣
    const growth = (d: TaskDecl, nowGb: number | null) => Math.max(0, (measuredPeakGb(d, path.dirname(e.logDir)) ?? (d.purpose === '认指纹' ? unmeasuredGb : unmeasuredStillGb)) - (nowGb ?? 0));
    const myGrowth = growth(decl, mine);
    if (m.freePercent - points(myGrowth + growth(main.decl, theirs) + decodeGb) < floorPercent)
        return '内存';
    return mainOnlyWaiting && m.freePercent + points(Math.max(0, (theirs ?? 0) - keptGb) - myGrowth) < e.memFloor ? '内存' : '';
};
