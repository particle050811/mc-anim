// 资源闸的锁。锁是 <锁目录>/<名>.lock，O_EXCL 建出来就是拿到，内容为单行 JSON（{ v: 1, pid, host, time }），放锁就是删掉；
// 刚建出来还没写完的空文件或半截内容，10 秒内当有人拿着。
// 持有者进程不在了（或早于开机、pid 已被别的进程复用）就当过期：先过回收门（<名>.lock.回收，O_EXCL），
// 再原子改名成临时名，核对改走的是刚判死的那把（pid、host、time 一致）才删，否则硬链接改回原名（兜住门作废期间别人抢先换锁）。
// 持有者在别的机器上（共享盘上的锁目录）时本机查不了它的 pid，就当它活着。
// （旧项目的纯 pid 锁内容与 .主机 旁文件兼容已退役。）
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { isWindows } from '../环境/配置.ts';

const emptyFileGraceMs = 10_000;

export type LockContent = { v: 1; pid: number; host: string; time: number };
export const formatLock = (pid: number, host: string, time = Date.now()) => JSON.stringify({ v: 1, pid, host, time }) + '\n';

export const lockPath = (lockDir: string, lockName: string) => {
  fs.mkdirSync(lockDir, { recursive: true });
  return path.join(lockDir, `${lockName}.lock`);
};

export const processAlive = (pid: number) => {
  if (!(pid > 0)) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return (err as NodeJS.ErrnoException).code === 'EPERM';
  }
};

/** pid 会复用，进程在吗 分不出是不是原来那个：启动得比它声称的拿锁、领票时刻还晚就是换人了。读不到（没有 ps）返回 null。 */
export const processStartTime = (pid: number): number | null => {
  const r = spawnSync('ps', ['-o', 'lstart=', '-p', String(pid)], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], env: { ...process.env, LC_ALL: 'C' } });
  const t = r.status === 0 ? Date.parse(r.stdout.trim()) : NaN;
  return Number.isNaN(t) ? null : t;
};

/** 判错会抢走活进程的锁，所以余量宁大：时钟回拨、跨进程误差都不该误判；pid 一轮要几小时，漏不掉真复用。 */
const reuseMarginMs = 300_000;
const procStartCache = new Map<number, { timestamp: number; start: number | null }>();
/** 活着的 pid 比 时刻（锁创建时间或票心跳）晚得多才启动，就不是当时那个进程。排队每轮都判，时刻还新就不开 ps，查过的半分钟内不再查。 */
export const pidReplaced = (pid: number, timeMs: number) => {
  const now = Date.now();
  if (now - timeMs <= reuseMarginMs) return false;
  let c = procStartCache.get(pid);
  if (!c || now - c.timestamp > 30_000) {
    c = { timestamp: now, start: processStartTime(pid) };
    procStartCache.set(pid, c);
  }
  return c.start !== null && c.start > timeMs + reuseMarginMs;
};

const code = (err: unknown) => (err as NodeJS.ErrnoException).code ?? '';

const sleep = (ms: number) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

/** Windows 上别的进程正读着时删不掉、改不了名，等一下再来，最多 5 秒（未在 Windows 实测）。
 * 别的系统上这类错误照常抛出，不空转 */
export const retry = <T>(fn: () => T): T => {
  for (let i = 0; i < 50; i++) {
    try {
      return fn();
    } catch (err) {
      if (!(isWindows && ['EPERM', 'EBUSY', 'EACCES'].includes(code(err)))) throw err;
      sleep(100);
    }
  }
  return fn();
};

const removeFile = (file: string) => retry(() => fs.rmSync(file, { force: true }));

type LockSnapshot = { pid: number | null; host: string | null; time: number | null; mtimeMs: number };

const parseLockContent = (text: string): LockContent | null => {
  try {
    const j = JSON.parse(text) as Partial<LockContent>;
    if (j && j.v === 1 && Number.isInteger(j.pid) && (j.pid as number) > 0 && typeof j.host === 'string' && j.host.length > 0 && Number.isFinite(j.time)) {
      return { v: 1, pid: j.pid as number, host: j.host, time: j.time as number };
    }
    return null;
  } catch {
    return null;
  }
};

/** 读锁文件：合法结构化 JSON 返回完整字段；刚建出来还没写完的空/半截文件返回 pid=null 并附 mtimeMs 做宽限判断；文件不存在返回 null */
const readLock = (file: string): LockSnapshot | null => {
  try {
    const text = fs.readFileSync(file, 'utf8').trim();
    const mtimeMs = fs.statSync(file).mtimeMs;
    const parsed = text ? parseLockContent(text) : null;
    return parsed ? { ...parsed, mtimeMs } : { pid: null, host: null, time: null, mtimeMs };
  } catch {
    return null;
  }
};

export const holderPid = (file: string): number | null => readLock(file)?.pid ?? null;

/** 持有者所在主机；锁文件不存在或尚未写入完整内容返回 null */
export const holderHost = (file: string): string | null => readLock(file)?.host ?? null;

const isStale = (seen: LockSnapshot, localHost: string) => {
  if (seen.pid === null || seen.host === null || seen.time === null) return Date.now() - seen.mtimeMs > emptyFileGraceMs;
  if (seen.host !== localHost) return false;
  return !processAlive(seen.pid) || Date.now() - os.uptime() * 1000 > seen.time || pidReplaced(seen.pid, seen.time);
};

const sameLock = (a: LockSnapshot | null, b: LockSnapshot) =>
  a !== null && a.pid === b.pid && a.host === b.host && a.time === b.time && (b.pid !== null || a.mtimeMs === b.mtimeMs);

/** 门留下来（回收者死在门里）过这么久作废，下一轮再回收。门里只有几次文件操作。 */
const gateStaleMs = 10_000;
/**
 * 回收者一次一个：死锁只有回收者能挪走，门里再判一次死，改名改走的就只会是这把死锁。
 * 没有门的话，读完判死被抢占的回收者醒来会把别人刚拿的新锁改走，改回去之前原名是空的，第三方能拿到，两个持有者。
 * 有人在门里返回 false，调用方这轮别等；不能原地重试，tryAcquire 是同步的，门留下时会空转 10 秒卡死事件循环。
 */
const clearExpired = (file: string, dead: LockSnapshot, localHost: string, onReclaim?: (pid: number | null) => void): boolean => {
  const recyclePath = `${file}.回收`;
  try {
    fs.closeSync(fs.openSync(recyclePath, 'wx'));
  } catch (err) {
    if (code(err) !== 'EEXIST') throw err;
    try {
      if (Date.now() - fs.statSync(recyclePath).mtimeMs > gateStaleMs) removeFile(recyclePath);
    } catch { /* 刚被别人删了 */ }
    return false;
  }
  let reclaimed = false;
  try {
    const seen = readLock(file);
    if (!sameLock(seen, dead) || !isStale(seen!, localHost)) return true;
    const tmp = `${file}.过期-${process.pid}-${randomBytes(4).toString('hex')}`;
    try {
      retry(() => fs.renameSync(file, tmp));
    } catch (err) {
      if (code(err) === 'ENOENT') return true;
      throw err;
    }
    const now = readLock(tmp);
    if (sameLock(now, dead)) {
      reclaimed = dead.pid !== null;
    } else {
      // 门作废过（上一个回收者在门里卡了 10 秒以上）时，别的回收者可能抢先回收又拿了新锁：用硬链接改回原名，原名上又有了新锁就不覆盖它
      try {
        fs.linkSync(tmp, file);
      } catch (err) {
        if (code(err) !== 'EEXIST') throw err;
      }
    }
    removeFile(tmp);
  } finally {
    removeFile(recyclePath);
  }
  // 回收回调要清孤儿、写日志，不占着门。
  if (reclaimed) onReclaim?.(dead.pid);
  return true;
};

/** 持有者已死就回收，拿不拿锁另说：等内存的等待者也要先回收，否则孤儿 Chrome 占着内存，内存永远回不来 */
export const reclaimDeadLock = (file: string, localHost: string, onReclaim?: (pid: number | null) => void) => {
  const seen = readLock(file);
  if (seen && isStale(seen, localHost)) clearExpired(file, seen, localHost, onReclaim);
};

/** 锁在活进程手里（包括宽限内还没写完的空文件） */
export const lockHeld = (file: string, localHost: string) => {
  const seen = readLock(file);
  return seen !== null && !isStale(seen, localHost);
};

/** 读锁持有者并判死用同一次读：分两次读，正常放锁落在中间也会被报成持锁者死。 */
export const readHolder = (file: string, localHost: string) => {
  const seen = readLock(file);
  return seen?.pid ? { pid: seen.pid, host: seen.host!, time: seen.time!, 死: isStale(seen, localHost) } : null;
};

/** 抢一次：拿到返回 true，锁在活着的进程手里返回 false */
export const tryAcquire = (file: string, localHost: string, onReclaim?: (pid: number | null) => void): boolean => {
  for (;;) {
    try {
      const fd = fs.openSync(file, 'wx');
      try {
        fs.writeSync(fd, formatLock(process.pid, localHost));
      } finally {
        fs.closeSync(fd);
      }
      return true;
    } catch (err) {
      if (code(err) !== 'EEXIST') throw err;
    }
    const seen = readLock(file);
    if (!seen) continue; // 刚被放掉，再抢
    if (!isStale(seen, localHost) || !clearExpired(file, seen, localHost, onReclaim)) return false;
  }
};

/** 放锁：只删自己拿着的 */
export const releaseLock = (file: string) => {
  if (holderPid(file) === process.pid) removeFile(file);
};

/** 拿不到不等：这种短锁里的事，别人正在做就等于这轮做过了。 */
export const tryLocked = <T>(file: string, localHost: string, fn: () => T): T | undefined => {
  if (!tryAcquire(file, localHost)) return undefined;
  try {
    return fn();
  } finally {
    releaseLock(file);
  }
};
