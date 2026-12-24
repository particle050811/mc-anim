// 资源闸的几条规则（假时钟、假内存、假负载，不真等）：
//   渲染闸：拿着「渲染」锁跑 fn，只等内存够、不看负载；
//   放行闸：等离上次放行满 60 秒、1 分钟负载低于核数 × 0.8、空闲内存不低于下限，记下放行时间就放锁，fn 不占锁；
//   短活位：占着位子跑 fn。第一个不看负载，第二、三个要此刻真有空闲核，内存只在真紧时挡。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { MemReading } from '../环境/资源.ts';
import { ancestorLockEnv, passGate, passRenderGate, passShortGate, withShortGate, type GateEnv } from './闸.ts';
import { formatLock, holderPid } from './锁.ts';
import { readSchedulerEvents } from './调度日志.ts';

let dir: string;
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'anim-闸测试-'));
});
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

const memoryReading = (freePercent: number): MemReading => ({ grandTotal: 100, free: freePercent, freePercent: freePercent, swapTotal: 0, swapUsed: 0 });

/** 假环境：睡就是把时钟往前拨；读数按序列给，给完了停在最后一个 */
const fakeEnv = (o: { memory?: (MemReading | null)[]; load?: (number | null)[]; idle?: (number | null)[]; pressure?: number[]; start?: number } = {}) => {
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
