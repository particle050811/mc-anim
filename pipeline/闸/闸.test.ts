// 资源闸的几条规则（假时钟、假内存、假负载，不真等）：
//   渲染闸：拿着「渲染」锁跑 fn，只等内存够、不看负载；
//   放行闸：等离上次放行满 60 秒、1 分钟负载低于核数 × 0.8、空闲内存不低于下限，记下放行时间就放锁，fn 不占锁；
//   短活位：占着位子跑 fn。第一个不看负载，第二、三个要此刻真有空闲核，内存只在真紧时挡。
//   静帧副位：主位在出别的静帧时再并着出一张，只给认得它的静帧，看此刻的空闲核和真实内存。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { MemReading } from '../环境/资源.ts';
import { ancestorLockEnv, passGate, passRenderGate, passShortGate, withShortGate, type GateEnv } from './闸.ts';
import { formatLock, holderPid } from './锁.ts';
import type { TaskDecl } from './任务.ts';
import { readSchedulerEvents } from './调度日志.ts';

let dir: string;
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'anim-闸测试-'));
});
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

const memoryReading = (freePercent: number): MemReading => ({ grandTotal: 100, free: freePercent, freePercent: freePercent, swapTotal: 0, swapUsed: 0 });

/** 假环境：睡就是把时钟往前拨；读数按序列给，给完了停在最后一个 */
const fakeEnv = (o: { memory?: (MemReading | null)[]; load?: (number | null)[]; idle?: (number | null)[]; pressure?: number[]; start?: number; footprint?: (pid: number) => number | null } = {}) => {
  let now = o.start ?? 1_000_000_000_000;
  const sleepLog: number[] = [];
  const sequence = <T>(xs: T[], fallback: T) => {
    let i = 0;
    return () => (xs.length ? xs[Math.min(i++, xs.length - 1)]! : fallback);
  };
  const env: Partial<GateEnv> = {
    lockDir: dir,
    localHost: os.hostname(),
    memFloor: 20,
    readPressure: sequence(o.pressure ?? [], 1),
    watchIdleCores: () => sequence(o.idle ?? [], 0 as number | null),
    readMemory: sequence(o.memory ?? [], memoryReading(80) as MemReading | null),
    load1Min: sequence(o.load ?? [], 0 as number | null),
    readFootprintGb: async (pid) => (o.footprint ?? (() => null))(pid),
    coreCount: () => 10,
    nowMs: () => now,
    sleep: async (ms) => {
      sleepLog.push(ms);
      now += ms;
      await new Promise((r) => setTimeout(r, 0));
    },
    queueIntervalMs: 5,
  };
  return { env: env, sleepLog, now: () => now };
};
const noPrompt = () => {};
const lastPassSec = () => Number(fs.readFileSync(path.join(dir, '上次放行'), 'utf8').trim());

describe('放行闸', () => {
  it('离上次放行不满 60 秒就等，满了才放；放行时间写成现在', async () => {
    const e = fakeEnv();e.env.queueIntervalMs=10_000;
    fs.writeFileSync(path.join(dir, '上次放行'), `${Math.floor(e.now() / 1000) - 30}\n`);
    const hints: string[] = [];
    expect(await passGate(async () => 'ok', (s) => hints.push(s), e.env)).toBe('ok');
    expect(e.sleepLog.reduce((a,b)=>a+b,0)).toBe(30_000);
    expect(lastPassSec()).toBe(Math.floor(e.now() / 1000));
    expect(hints.filter((s) => s.startsWith('等资源'))).toHaveLength(1);
  });

  it('1 分钟负载不低于核数 × 0.8 就等（10 核上限 8）', async () => {
    const e = fakeEnv({ load: [9, 8, 7.9] });
    await passGate(async () => {}, noPrompt, e.env);
    expect(e.sleepLog).toHaveLength(2);
  });

  it('空闲内存低于下限就等；读不到负载（Windows）、读不到内存都不卡', async () => {
    const e = fakeEnv({ memory: [memoryReading(10), memoryReading(19), memoryReading(20)], load: [null] });
    await passGate(async () => {}, noPrompt, e.env);
    expect(e.sleepLog).toHaveLength(2);
    const f = fakeEnv({ memory: [null], load: [null], start: e.now() + 60_000 });
    await passGate(async () => {}, noPrompt, f.env);
    expect(f.sleepLog).toHaveLength(0);
  });

  it('fn 跑的时候已经放了锁（放行锁只管排队和记时间）', async () => {
    const e = fakeEnv();
    await passGate(async () => {
      expect(fs.existsSync(path.join(dir, '放行.lock'))).toBe(false);
    }, noPrompt, e.env);
  });
});

describe('渲染闸', () => {
  it('拿着渲染锁跑 fn、子进程能看出祖先持锁；跑完放锁，fn 抛错也放', async () => {
    const e = fakeEnv();
    const lockPath = path.join(dir, '渲染.lock');
    await passRenderGate(async () => {
      expect(holderPid(lockPath)).toBe(process.pid);
      expect(process.env[ancestorLockEnv]).toBe(String(process.pid));
    }, noPrompt, e.env);
    expect(fs.existsSync(lockPath)).toBe(false);
    expect(process.env[ancestorLockEnv]).toBeUndefined();
    await expect(passRenderGate(async () => { throw new Error('渲坏了'); }, noPrompt, e.env)).rejects.toThrow('渲坏了');
    expect(fs.existsSync(lockPath)).toBe(false);
  });

  it('只等内存，不看负载、不看上次放行', async () => {
    const e = fakeEnv({ load: [100], memory: [memoryReading(5), memoryReading(15), memoryReading(25)] });
    fs.writeFileSync(path.join(dir, '上次放行'), `${Math.floor(e.now() / 1000)}\n`);
    const hints: string[] = [];
    await passRenderGate(async () => {}, (s) => hints.push(s), e.env);
    expect(e.sleepLog).toEqual([5, 5]);
    expect(hints.some((s) => s.startsWith('渲染等内存'))).toBe(true);
    expect(hints.at(-1)).toMatch(/^放行渲染/);
  });

  it('两个渲染不同时跑：后来的等前一个放锁', async () => {
    const e = fakeEnv();
    const callOrder: string[] = [];
    let releaseFirst!: () => void;
    const firstGate = passRenderGate(() => new Promise<void>((r) => { callOrder.push('甲开始'); releaseFirst = () => { callOrder.push('甲结束'); r(); }; }), noPrompt, e.env);
    await new Promise((r) => setTimeout(r, 30));
    const secondGate = passRenderGate(async () => { callOrder.push('乙开始'); }, noPrompt, e.env);
    await new Promise((r) => setTimeout(r, 30));
    expect(callOrder).toEqual(['甲开始']);
    releaseFirst();
    await Promise.all([firstGate, secondGate]);
    expect(callOrder).toEqual(['甲开始', '甲结束', '乙开始']);
  });
});

const lockFile = (slot: string) => path.join(dir, `${slot}.lock`);
const shortSlots = ['短活', '短活2', '短活3'];
const heldShortSlots = () => shortSlots.filter((s) => fs.existsSync(lockFile(s)));
/** 别的活进程（测试的父进程）占着这个位子 */
const occupy = (slot: string, info?: Record<string, unknown>) => {
  fs.writeFileSync(lockFile(slot), formatLock(process.ppid, os.hostname()));
  if (info) fs.writeFileSync(`${lockFile(slot)}.信息.json`, JSON.stringify({ pid: process.ppid, task: '别人', ticket: '别人的票', initiator: { pid: process.ppid }, lockAcquiredAt: 0, heartbeat: 0, frameTime: 0, framesDone: 0, ...info }));
};
const eventsOf = (name: string) => readSchedulerEvents(path.join(dir, 'logs')).filter((x) => x.event === name);

describe('短活位', () => {
  it('没有别的短活就立刻开始：不看负载、空闲核和上次放行；跑的时候占位，跑完就还，不动上次放行', async () => {
    const e = fakeEnv({ load: [100], idle: [0] });
    const stamp = `${Math.floor(e.now() / 1000)}\n`;
    fs.writeFileSync(path.join(dir, '上次放行'), stamp);
    expect(await passShortGate(async () => heldShortSlots(), noPrompt, e.env)).toEqual(['短活']);
    expect(e.sleepLog).toEqual([]);
    expect(heldShortSlots()).toEqual([]);
    expect(fs.readFileSync(path.join(dir, '上次放行'), 'utf8')).toBe(stamp);
    await expect(passShortGate(async () => { throw new Error('解坏了'); }, noPrompt, e.env)).rejects.toThrow('解坏了');
    expect(heldShortSlots()).toEqual([]);
  });

  it('前面有短活在跑：此刻空着两个核才并着跑，读不到空闲核就再等一轮', async () => {
    occupy('短活');
    const e = fakeEnv({ idle: [null, 1.9, 2] });
    expect(await passShortGate(async () => heldShortSlots(), noPrompt, e.env)).toEqual(['短活', '短活2']);
    expect(e.sleepLog).toHaveLength(2);
    // 第一个先跑完：空出来的位子照样要看空闲核，因为 2 号还在跑
    fs.rmSync(lockFile('短活'));
    occupy('短活2');
    const f = fakeEnv({ idle: [0, 3] });
    expect(await passShortGate(async () => heldShortSlots(), noPrompt, f.env)).toEqual(['短活', '短活2']);
    expect(f.sleepLog).toHaveLength(1);
  });

  it('最多三个：都占着就等有人还，再空也不加', async () => {
    for (const s of shortSlots) occupy(s);
    const e = fakeEnv({ idle: [10] });
    let rounds = 0;
    const sleep = e.env.sleep!;
    e.env.sleep = async (ms) => { if (++rounds === 3) fs.rmSync(lockFile('短活3')); await sleep(ms); };
    expect(await passShortGate(async () => heldShortSlots(), noPrompt, e.env)).toEqual(shortSlots);
    expect(rounds).toBe(3);
  });

  it('内存只在真紧时挡：低于渲染下限照放，低于它的一半或压力 4 才等', async () => {
    const e = fakeEnv({ memory: [memoryReading(11)] });
    await passShortGate(async () => {}, noPrompt, e.env);
    expect(e.sleepLog).toHaveLength(0);
    const f = fakeEnv({ memory: [memoryReading(9), memoryReading(10)] });
    const hints: string[] = [];
    await passShortGate(async () => {}, (s) => hints.push(s), f.env);
    expect(f.sleepLog).toHaveLength(1);
    expect(hints.join()).toContain('内存');
    const g = fakeEnv({ pressure: [4, 4, 2] });
    await passShortGate(async () => {}, noPrompt, g.env);
    expect(g.sleepLog).toHaveLength(2);
  });

  it('有整段渲染占着主位：短活一次只放一个，空着再多核也不并', async () => {
    occupy('渲染', { decl: { kind: 'render' } });
    const e = fakeEnv();
    expect(await passShortGate(async () => heldShortSlots(), noPrompt, e.env)).toEqual(['短活']);
    occupy('短活');
    const f = fakeEnv({ idle: [10] });
    let rounds = 0;
    const sleep = f.env.sleep!;
    f.env.sleep = async (ms) => { if (++rounds === 4) fs.rmSync(lockFile('短活')); await sleep(ms); };
    expect(await passShortGate(async () => heldShortSlots(), noPrompt, f.env)).toEqual(['短活']);
    expect(rounds).toBe(4);
    // 占主位的是静帧就照常看空闲核
    occupy('渲染', { decl: { kind: 'still' } });
    occupy('短活');
    expect(await passShortGate(async () => heldShortSlots(), noPrompt, fakeEnv({ idle: [10] }).env)).toEqual(['短活', '短活2']);
  });

  it('先来先放：前面的还在等，后来的不插队', async () => {
    fs.mkdirSync(path.join(dir, '短活.排队'));
    const front = path.join(dir, '短活.排队', `000000000000001-${os.hostname().replace(/[^A-Za-z0-9._-]/g, '_')}-${process.ppid}`);
    fs.writeFileSync(front, JSON.stringify({ v: 1, task: '前面', start: Date.now(), heartbeat: Date.now(), initiator: { pid: process.ppid }, decl: {} }));
    const e = fakeEnv({ idle: [10] });
    const sleep = e.env.sleep!;
    e.env.sleep = async (ms) => { fs.rmSync(front, { force: true }); await sleep(ms); };
    await passShortGate(async () => {}, noPrompt, e.env);
    expect(e.sleepLog).toHaveLength(1);
  });

  it('占着位子的进程中途没了，下一个来的把位子收回', async () => {
    const deadPid = spawnSync(process.execPath, ['-e', '0']).pid!;
    for (const s of shortSlots) fs.writeFileSync(lockFile(s), formatLock(deadPid, os.hostname()));
    const e = fakeEnv();
    expect(await passShortGate(async () => heldShortSlots(), noPrompt, e.env)).toEqual(['短活']);
    expect(e.sleepLog).toHaveLength(0);
    expect(eventsOf('回收死锁')).toHaveLength(3);
  });

  it('日志沿用放行闸的字段：lock 是短活，slot 记是哪个位子，等了多久、卡在什么都有', async () => {
    occupy('短活');
    const e = fakeEnv({ idle: [0, 5] });
    await passShortGate(async () => {}, noPrompt, e.env, { kind: 'preview frames' });
    expect(eventsOf('放行')).toMatchObject([{ lock: '短活', slot: '短活2', waitSec: 0.005, stuckOn: ['空闲核'], decl: { kind: 'preview frames' } }]);
    expect(eventsOf('拿锁')).toMatchObject([{ lock: '短活', slot: '短活2' }]);
    expect(eventsOf('放锁')).toMatchObject([{ lock: '短活', slot: '短活2', result: '成' }]);
  });

  it('懒的短活位：真要干活才占，占到 fn 跑完；没干活不占，干两次只占一次', async () => {
    const e = fakeEnv();
    const gateFn: typeof passShortGate = (fn, _hint, _env, decl) => passShortGate(fn, noPrompt, e.env, decl);
    expect(await withShortGate(async () => '没干活', { kind: 'verify' }, gateFn)).toBe('没干活');
    expect(eventsOf('拿锁')).toEqual([]);
    const held = await withShortGate(async (waitGate) => {
      await Promise.all([waitGate(), waitGate()]);
      await waitGate();
      return heldShortSlots();
    }, { kind: 'verify' }, gateFn);
    expect(held).toEqual(['短活']);
    expect(heldShortSlots()).toEqual([]);
    expect(eventsOf('拿锁')).toMatchObject([{ decl: { kind: 'verify' } }]);
  });

  it('懒的短活位：中途 done 先还，再要就重新排；排不上、fn 抛错都照样抛，位子也还了', async () => {
    const e = fakeEnv();
    const gateFn: typeof passShortGate = (fn, _hint, _env, decl) => passShortGate(fn, noPrompt, e.env, decl);
    await withShortGate(async (waitGate) => {
      await waitGate();
      await waitGate.done();
      expect(heldShortSlots()).toEqual([]);
      await passRenderGate(async () => {}, noPrompt, e.env);
      await waitGate();
      expect(heldShortSlots()).toEqual(['短活']);
    }, {}, gateFn);
    expect(eventsOf('拿锁').map((x) => x.lock)).toEqual(['短活', '渲染', '短活']);
    await expect(withShortGate(async (waitGate) => {
      await waitGate();
      throw new Error('解坏了');
    }, {}, gateFn)).rejects.toThrow('解坏了');
    expect(heldShortSlots()).toEqual([]);
    await expect(withShortGate((waitGate) => waitGate(), {}, async () => { throw new Error('让路'); })).rejects.toThrow('让路');
  });
});

describe('静帧副位', () => {
  const still = (segment: string, o: Partial<TaskDecl> = {}): TaskDecl => ({ kind: 'still', work: '甲作', segment, level: '视频', sideSlot: true, ...o });
  const gb32 = (freePercent: number): MemReading => ({ ...memoryReading(freePercent), grandTotal: 32 * 2 ** 30 });
  /** 以往量过的峰值（渲染明细里的 treeFootprintGiB） */
  const measured = (label: string, gb: number) => {
    fs.mkdirSync(path.join(dir, '渲染明细'), { recursive: true });
    fs.writeFileSync(path.join(dir, '渲染明细', `${label.replace(/[:/]/g, '_')}.json`), JSON.stringify({ label, summary: { frameCount: 1, firstFrameMs: 1, medianMs: 1 }, system: [{ treeFootprintGiB: gb / 2 }, { treeFootprintGiB: gb }] }));
  };
  const sideEnv = (o: Parameters<typeof fakeEnv>[0] = {}) => fakeEnv({ memory: [gb32(60)], idle: [6], footprint: (pid) => (pid === process.pid ? 1 : 3), ...o });
  const heldRender = () => ['渲染', '渲染副位'].filter((s) => fs.existsSync(lockFile(s)));
  /** 别人的票，排在最前 */
  const frontTicket = (decl: TaskDecl) => {
    const file = path.join(dir, '渲染.排队', `000000000000001-${os.hostname().replace(/[^A-Za-z0-9._-]/g, '_')}-${process.ppid}`);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify({ v: 1, task: '前面', start: Date.now(), heartbeat: Date.now(), initiator: { pid: process.ppid }, decl }));
    return file;
  };
  /** 等到第几轮时做一件事 */
  const onRound = (e: ReturnType<typeof fakeEnv>, round: number, fn: () => void) => {
    let rounds = 0;
    const sleep = e.env.sleep!;
    e.env.sleep = async (ms) => { if (++rounds === round) fn(); await sleep(ms); };
    return () => rounds;
  };
  beforeEach(() => { measured('still:甲作/主:视频', 4); measured('still:甲作/副:视频', 4); });

  it('主位在出别的静帧：有空闲核、内存够就去副位并着出，跑完就还；日志记清是哪个位子', async () => {
    occupy('渲染', { decl: still('主') });
    const e = sideEnv();
    expect(await passRenderGate(async () => heldRender(), noPrompt, e.env, still('副'))).toEqual(['渲染', '渲染副位']);
    expect(e.sleepLog).toEqual([]);
    expect(heldRender()).toEqual(['渲染']);
    expect(eventsOf('拿锁')).toMatchObject([{ lock: '渲染', slot: '渲染副位' }]);
    expect(eventsOf('放锁')).toMatchObject([{ lock: '渲染', slot: '渲染副位', result: '成' }]);
  });

  it('主位空着就照常拿主位', async () => {
    const e = sideEnv();
    expect(await passRenderGate(async () => heldRender(), noPrompt, e.env, still('副'))).toEqual(['渲染']);
    expect(eventsOf('拿锁')).toMatchObject([{ slot: '渲染' }]);
  });

  it.each([
    ['整段渲染的票', { kind: 'render', segment: '副' }, still('主')],
    ['没标认得副位的静帧（旧代码、认指纹）', still('副', { sideSlot: undefined }), still('主')],
    ['主位在测速', still('副'), { kind: 'bench' }],
    ['主位在开游戏', still('副'), { kind: 'mcai game start' }],
    ['主位在清缓存', still('副'), { kind: 'cache gc', noRender: true }],
    ['主位没写清在干什么', still('副'), undefined],
  ] as [string, TaskDecl, TaskDecl | undefined][])('不给副位：%s', async (_, mine, main) => {
    occupy('渲染', main && { decl: main });
    const e = sideEnv();
    const rounds = onRound(e, 3, () => fs.rmSync(lockFile('渲染')));
    expect(await passRenderGate(async () => heldRender(), noPrompt, e.env, mine)).toEqual(['渲染']);
    expect(rounds()).toBe(3);
  });

  it('此刻空闲核不到一个、读不到，或内存压力 4：等一轮再看', async () => {
    occupy('渲染', { decl: still('主') });
    const e = sideEnv({ idle: [null, 0.9, 1] });
    expect(await passRenderGate(async () => heldRender(), noPrompt, e.env, still('副'))).toEqual(['渲染', '渲染副位']);
    expect(e.sleepLog).toHaveLength(2);
    const f = sideEnv({ pressure: [4, 1] });
    await passRenderGate(async () => {}, noPrompt, f.env, still('副'));
    expect(f.sleepLog).toHaveLength(1);
  });

  it('内存按真实空闲判：扣掉自己、主位还要涨的和一个解码，剩 15% 以上才去', async () => {
    occupy('渲染', { decl: still('主') });
    // 32 GB 里占用每多 1 GB，空闲少约 2 个点。自己从 1 涨到 4、主位从 3 涨到 4、解码 0.5，共 4.5 GB 约 9.1 点
    const e = sideEnv({ memory: [gb32(24), gb32(25)] });
    await passRenderGate(async () => {}, noPrompt, e.env, still('副'));
    expect(e.sleepLog).toHaveLength(1);
    // 没量过的按 6.5 GB 算，读不到占多少就当还没涨：自己 6.5、主位 4、解码 0.5，共 11 GB 约 22.3 点
    const f = sideEnv({ memory: [gb32(37), gb32(38)], footprint: () => null });
    await passRenderGate(async () => {}, noPrompt, f.env, still('没量过'));
    expect(f.sleepLog).toHaveLength(1);
  });

  it('有只认主位的票在等：主位还了以后空闲要回得到渲染下限，不让它等得更久', async () => {
    occupy('渲染', { decl: still('主') });
    const front = frontTicket({ kind: 'still' });
    // 主位还 2.5 GB（守护的 Chrome 留 0.5）、自己还要涨 3 GB，差 0.5 GB 约 1 点：空闲 31 时回到 29.98，32 时回到 30.98
    const e = sideEnv({ memory: [gb32(31), gb32(32)] });
    e.env.memFloor = 30;
    expect(await passRenderGate(async () => heldRender(), noPrompt, e.env, still('副'))).toEqual(['渲染', '渲染副位']);
    expect(e.sleepLog).toHaveLength(1);
    fs.rmSync(front);
    const f = sideEnv({ memory: [gb32(31)] });
    f.env.memFloor = 30;
    await passRenderGate(async () => {}, noPrompt, f.env, still('副'));
    expect(f.sleepLog).toHaveLength(0);
  });

  it('认得副位的静帧之间先来先拿', async () => {
    occupy('渲染', { decl: still('主') });
    const front = frontTicket(still('先来的'));
    const e = sideEnv();
    const rounds = onRound(e, 2, () => fs.rmSync(front));
    expect(await passRenderGate(async () => heldRender(), noPrompt, e.env, still('副'))).toEqual(['渲染', '渲染副位']);
    expect(rounds()).toBe(2);
  });

  it('副位上的进程中途没了，下一个来的收回', async () => {
    occupy('渲染', { decl: still('主') });
    const deadPid = spawnSync(process.execPath, ['-e', '0']).pid!;
    fs.writeFileSync(lockFile('渲染副位'), formatLock(deadPid, os.hostname()));
    expect(await passRenderGate(async () => holderPid(lockFile('渲染副位')), noPrompt, sideEnv().env, still('副'))).toBe(process.pid);
    expect(eventsOf('回收死锁')).toMatchObject([{ slot: '渲染副位' }]);
  });

  it.each([{ kind: 'bench' }, { kind: 'mcai game start' }, { kind: 'cache gc', noRender: true }] as TaskDecl[])('$kind 要等副位也空了才开始，别的照常', async (decl) => {
    occupy('渲染副位', { decl: still('副') });
    const e = sideEnv();
    const rounds = onRound(e, 2, () => fs.rmSync(lockFile('渲染副位')));
    expect(await passRenderGate(async () => heldRender(), noPrompt, e.env, decl)).toEqual(['渲染']);
    expect(rounds()).toBe(2);
    occupy('渲染副位', { decl: still('副') });
    const f = sideEnv();
    expect(await passRenderGate(async () => heldRender(), noPrompt, f.env, { kind: 'render' })).toEqual(['渲染', '渲染副位']);
    expect(f.sleepLog).toEqual([]);
  });
});
