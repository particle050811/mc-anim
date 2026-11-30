// 锁协议：互斥、死锁回收、空文件宽限、跨主机不回收、排队票的先后。
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { queueAcquire } from './闸.ts';
import { holderPid, holderHost, formatLock, reclaimDeadLock, tryAcquire, releaseLock, processStartTime, lockHeld } from './锁.ts';
import { hostSlug, ticketAlive, type TicketContent } from './票.ts';

const lockModule = path.join(import.meta.dirname, '锁.ts');
const localHost = os.hostname();

let dir: string;
let file: string;
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'anim-锁测试-'));
  file = path.join(dir, '渲染.lock');
});
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

/** 一个已经退出的进程的 pid */
const deadPid = () => spawnSync(process.execPath, ['-e', '0']).pid!;

/** 起一个子进程，ready 行打出来以后返回；它一直挂着直到被杀 */
const spawnLockHolder = (cmd: string, args: string[], env: NodeJS.ProcessEnv = {}) =>
  new Promise<{ pid: number; output: string; kill: () => Promise<void> }>((resolve, reject) => {
    const child = spawn(cmd, args, { env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'inherit'] });
    let out = '';
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (d: string) => {
      out += d;
      if (out.includes('\n'))
        resolve({
          pid: child.pid!,
          output: out.trim(),
          kill: () =>
            new Promise((r) => {
              child.once('exit', () => r());
              child.kill('SIGKILL');
            }),
        });
    });
    child.on('error', reject);
    child.on('exit', (code) => reject(new Error(`子进程提前退出 ${code}：${out}`)));
  });

const spawnNodeLockHolder = (f: string) =>
  spawnLockHolder(process.execPath, ['--input-type=module', '-e', `import {tryAcquire} from ${JSON.stringify(lockModule)}; console.log(tryAcquire(${JSON.stringify(f)}, ${JSON.stringify(localHost)})); setInterval(() => {}, 1000);`]);


describe('锁协议', () => {
  it('拿到以后别的进程拿不到，放了才能拿', async () => {
    const child = await spawnNodeLockHolder(file);
    expect(child.output).toBe('true');
    expect(holderPid(file)).toBe(child.pid);
    expect(tryAcquire(file, localHost)).toBe(false);
    await child.kill();
    // 持有者死了：回收
    expect(tryAcquire(file, localHost)).toBe(true);
    expect(JSON.parse(fs.readFileSync(file, 'utf8'))).toMatchObject({ v: 1, pid: process.pid, host: localHost, time: expect.any(Number) });
    releaseLock(file);
    expect(fs.existsSync(file)).toBe(false);
    expect(fs.readdirSync(dir)).toEqual([]);
  });

  it('锁文件存结构化 JSON，不再生成 .主机 旁文件', () => {
    expect(tryAcquire(file, localHost)).toBe(true);
    expect(JSON.parse(fs.readFileSync(file, 'utf8'))).toMatchObject({ v: 1, pid: process.pid, host: localHost });
    expect(holderHost(file)).toBe(localHost);
    expect(fs.readdirSync(dir)).toEqual(['渲染.lock']);
    releaseLock(file);
  });

  it('刚建出来的空文件或非 JSON 半截锁 10 秒内当有人拿着，过了就回收', () => {
    fs.writeFileSync(file, '');
    expect(tryAcquire(file, localHost)).toBe(false);
    const old = new Date(Date.now() - 11_000);
    fs.utimesSync(file, old, old);
    expect(tryAcquire(file, localHost)).toBe(true);
    releaseLock(file);
    // 已退役的纯数字旧锁同样不认作合法持锁，过 10 秒宽限即回收
    fs.writeFileSync(file, `${process.pid}\n`);
    fs.utimesSync(file, old, old);
    expect(tryAcquire(file, localHost)).toBe(true);
    releaseLock(file);
  });

  it('持有者在别的主机上：查不了 pid，当它活着', () => {
    const pid = deadPid();
    fs.writeFileSync(file, formatLock(pid, '别的机器'));
    expect(tryAcquire(file, localHost)).toBe(false);
    fs.writeFileSync(file, formatLock(pid, localHost));
    expect(tryAcquire(file, localHost)).toBe(true);
    expect(fs.readdirSync(dir)).toEqual(['渲染.lock']);
    releaseLock(file);
  });

  it('只放自己拿着的', () => {
    fs.writeFileSync(file, formatLock(deadPid(), localHost));
    releaseLock(file);
    expect(fs.existsSync(file)).toBe(true);
  });
});

describe('pid 被复用', () => {
  const tenMinutesAgoMs = () => Date.now() - 600_000;
  it.skipIf(process.platform === 'win32')('活进程启动比锁、票晚很多：算死，回收并回调；票心跳还新就算活着', async () => {
    const c = spawn('sleep', ['30']);
    try {
      fs.writeFileSync(file, formatLock(c.pid!, localHost, tenMinutesAgoMs()));
      expect(lockHeld(file, localHost)).toBe(false);
      const reclaimed: (number | null)[] = [];
      reclaimDeadLock(file, localHost, p => reclaimed.push(p));
      expect(fs.existsSync(file)).toBe(false);
      expect(reclaimed).toEqual([c.pid]);
      const ticketContent: TicketContent = { v: 1, task: 't', start: Date.now(), heartbeat: Date.now(), initiator: { pid: c.pid! } as TicketContent['initiator'], decl: {} };
      const ticket = { name: '票', file: path.join(dir, '票'), pid: c.pid!, host: hostSlug(localHost), time: 0, content: ticketContent };
      expect(ticketAlive(ticket, localHost)).toBe(true);
      ticket.content = { ...ticketContent, heartbeat: tenMinutesAgoMs() };
      expect(ticketAlive(ticket, localHost)).toBe(false);
      // 异机票按结构化 heartbeat 60 秒判活，不看 mtime
      const remoteTicket = { ...ticket, host: 'other-host', content: { ...ticketContent, heartbeat: Date.now() } };
      expect(ticketAlive(remoteTicket, localHost)).toBe(true);
      remoteTicket.content = { ...ticketContent, heartbeat: Date.now() - 61_000 };
      expect(ticketAlive(remoteTicket, localHost)).toBe(false);
      // 无内容旧票视作无效死票
      expect(ticketAlive({ ...ticket, content: null }, localHost)).toBe(false);
    } finally {
      c.kill('SIGKILL');
    }
  });
  const initStartedAt = process.platform === 'win32' ? null : processStartTime(1);
  it.skipIf(!initStartedAt || Date.now() - initStartedAt < 900_000)('进程比锁早（真持有者占了很久）不算换人', () => {
    fs.writeFileSync(file, formatLock(1, localHost, tenMinutesAgoMs()));
    expect(lockHeld(file, localHost)).toBe(true);
    reclaimDeadLock(file, localHost);
    expect(fs.existsSync(file)).toBe(true);
    expect(tryAcquire(file, localHost)).toBe(false);
  });
});

describe('回收门', () => {
  it('有人在门里：这轮不回收也不空转；门走了下一轮回收，什么都不留', () => {
    fs.writeFileSync(file, formatLock(deadPid(), localHost));
    fs.writeFileSync(`${file}.回收`, '');
    const startMs = performance.now();
    expect(tryAcquire(file, localHost)).toBe(false);
    reclaimDeadLock(file, localHost);
    expect(performance.now() - startMs).toBeLessThan(1000);
    expect(fs.existsSync(file)).toBe(true);
    fs.rmSync(`${file}.回收`);
    expect(tryAcquire(file, localHost)).toBe(true);
    releaseLock(file);
    expect(fs.readdirSync(dir)).toEqual([]);
  });
  it('门留下了（回收者死在门里）过 10 秒作废', () => {
    fs.writeFileSync(file, formatLock(deadPid(), localHost));
    fs.writeFileSync(`${file}.回收`, '');
    const old = new Date(Date.now() - 11_000);
    fs.utimesSync(`${file}.回收`, old, old);
    expect(tryAcquire(file, localHost)).toBe(false);
    expect(tryAcquire(file, localHost)).toBe(true);
    releaseLock(file);
  });
  it('多进程紧循环抢回收：从不同时两个持有者', async () => {
    const workers = Array.from({ length: 4 }, () => new Promise<string>((r) => {
      const p = spawn(process.execPath, [path.join(import.meta.dirname, 'fixtures/回收竞争.ts'), file, path.join(dir, '占位'), String(deadPid()), '1500'], { stdio: ['ignore', 'pipe', 'inherit'] });
      let out = '';
      p.stdout.on('data', (d) => { out += d; });
      p.on('close', () => r(out));
    }));
    const results = (await Promise.all(workers)).map((x) => JSON.parse(x) as { acquired: number; overlaps: number; reclaimCount: number });
    expect(results.reduce((n, x) => n + x.reclaimCount, 0)).toBeGreaterThan(0);
    expect(results.reduce((n, x) => n + x.overlaps, 0)).toBe(0);
  }, 15_000);
});

describe('排队票', () => {
  it('按领票先后拿锁，不插队', async () => {
    const lockPath = path.join(dir, '渲染.lock');
    const child = await spawnNodeLockHolder(lockPath);
    const order: string[] = [];
    const firstLock = queueAcquire('渲染', { lockDir: dir, localHost, intervalMs: 30 }).then((handle) => {
      order.push('甲');
      return handle;
    });
    await new Promise((r) => setTimeout(r, 20));
    const secondLock = queueAcquire('渲染', { lockDir: dir, localHost, intervalMs: 30 }).then((handle) => {
      order.push('乙');
      return handle;
    });
    await new Promise((r) => setTimeout(r, 100));
    // 同进程串行领票，避免按 pid 查找时两张活票歧义；顺序仍由下面的断言核对。
    expect(fs.readdirSync(path.join(dir, '渲染.排队'))).toHaveLength(1);
    await child.kill();
    const firstHandle = await firstLock;
    await new Promise((r) => setTimeout(r, 150));
    expect(order).toEqual(['甲']); // 甲拿着，乙在等
    firstHandle.放();
    (await secondLock).放();
    expect(order).toEqual(['甲', '乙']);
    expect(fs.readdirSync(path.join(dir, '渲染.排队'))).toEqual([]);
  });

  it('死掉的票不挡路', async () => {
    const ticketDir = path.join(dir, '渲染.排队');
    fs.mkdirSync(ticketDir);
    fs.writeFileSync(path.join(ticketDir, `${'1'.padStart(15, '0')}-${localHost.replace(/[^A-Za-z0-9._-]/g, '_')}-${deadPid()}`), '');
    const handle = await queueAcquire('渲染', { lockDir: dir, localHost, intervalMs: 30 });
    handle.放();
    expect(fs.readdirSync(ticketDir)).toEqual([]);
  });
});
