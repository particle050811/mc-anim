// 本机资源读数（资源闸、anim doctor 用）。
// Mac 不用 memory_pressure：它把可压缩的页也算空闲，交换区快满时还报近一半空闲（全局记忆 resource-concurrency-preference，10-06）。
// 这里按 vm_stat 的 free + inactive + speculative + purgeable 算空闲，另读交换区只供展示，不因已用交换区长期不归还而一直阻塞。
// Windows 读 Win32_OperatingSystem（未在 Windows 实测），Linux 读 /proc/meminfo 的 MemAvailable。
import fs from 'node:fs';
import os from 'node:os';
import { isMac, isWindows } from './配置.ts';
import { tryRun } from './子进程.ts';

export type MemReading = { grandTotal: number; free: number; freePercent: number; swapTotal: number; swapUsed: number | null };

export const parseVmStat = (text: string, totalBytes: number) => {
  const page = Number(/page size of (\d+) bytes/.exec(text)?.[1] ?? 4096);
  const pageCount = (pageKind: string) => Number(new RegExp(`Pages ${pageKind}:\\s+(\\d+)`).exec(text)?.[1] ?? 0);
  const free = (pageCount('free') + pageCount('inactive') + pageCount('speculative') + pageCount('purgeable')) * page;
  return Math.min(free, totalBytes);
};

/** sysctl vm.swapusage：total = 8192.00M  used = 6935.00M ... */
export const parseSwap = (text: string) => {
  const mb = (fieldName: string) => Number(new RegExp(`${fieldName} = ([\\d.]+)M`).exec(text)?.[1] ?? 0) * 1024 * 1024;
  return { grandTotal: mb('total'), used: mb('used') };
};

export const readMemory = (): MemReading | null => {
  const total = os.totalmem();
  let freeBytes: number;
  let swap: { grandTotal: number; used: number | null } = { grandTotal: 0, used: null };
  if (isMac) {
    const vm = tryRun(['vm_stat']);
    if (vm.exitCode !== 0) return null;
    freeBytes = parseVmStat(vm.stdout, total);
    const sw = tryRun(['sysctl', '-n', 'vm.swapusage']);
    if (sw.exitCode === 0) swap = parseSwap(sw.stdout);
  } else if (isWindows) {
    const r = tryRun(['powershell', '-NoProfile', '-Command', '$o = Get-CimInstance Win32_OperatingSystem; "$($o.FreePhysicalMemory) $($o.TotalVirtualMemorySize) $($o.FreeVirtualMemory) $($o.TotalVisibleMemorySize)"']);
    const [free, totalVirt, freeVirt, totalVisible] = r.stdout.trim().split(/\s+/).map(Number);
    if (r.exitCode !== 0 || !Number.isFinite(free)) return null;
    freeBytes = free! * 1024;
    swap = { grandTotal: Math.max(0, (totalVirt! - totalVisible!) * 1024), used: Math.max(0, (totalVirt! - freeVirt! - (totalVisible! - free!)) * 1024) };
  } else {
    try {
      const text = fs.readFileSync('/proc/meminfo', 'utf8');
      const kb = (fieldName: string) => Number(new RegExp(`^${fieldName}:\\s+(\\d+)`, 'm').exec(text)?.[1] ?? 0) * 1024;
      freeBytes = kb('MemAvailable');
      swap = { grandTotal: kb('SwapTotal'), used: kb('SwapTotal') - kb('SwapFree') };
    } catch {
      return null;
    }
  }
  return { grandTotal: total, free: freeBytes, freePercent: Math.round((freeBytes / total) * 100), swapTotal: swap.grandTotal, swapUsed: swap.used };
};

/** 渲染能不能放行：照旧资源闸只看空闲内存不低于下限。交换区只显示不卡（Mac 交换区用掉后很久不还，卡它会一直等） */
export const enoughMemory = (m: MemReading, minPercent: number) => m.freePercent >= minPercent;

export const coreCount = () => os.availableParallelism();

/** 1 分钟平均负载；Windows 没有，返回 null */
export const load1Min = (): number | null => (isWindows ? null : os.loadavg()[0]!);

/** 离上次读不到这么久就不算：系统按 10 毫秒记一笔 CPU 时间，窗口太短全是零头 */
const minIdleWindowMs = 200;
/**
 * 此刻空着几个核：从上次读到这次读之间的平均，头一次从调用本函数起算；离得太近给 null。
 * 用来代替 1 分钟负载：那是滞后的平均数，前一批活跑完几分钟还挂在二三十，机器空着也看不出来（用户 12-24 要求短活有余力就立刻开始）。
 */
export const watchIdleCores = (): (() => number | null) => {
  const read = () => {
    let idle = 0, total = 0;
    for (const { times: t } of os.cpus()) (idle += t.idle), (total += t.user + t.nice + t.sys + t.irq + t.idle);
    return { idle, total };
  };
  let last = read();
  return () => {
    const now = read(), elapsed = now.total - last.total;
    if (elapsed < minIdleWindowMs * coreCount()) return null;
    const idle = ((now.idle - last.idle) / elapsed) * coreCount();
    last = now;
    return idle;
  };
};

export const readingNote = (m: MemReading) =>
  `空闲内存 ${m.freePercent}%（${(m.free / 2 ** 30).toFixed(1)}/${(m.grandTotal / 2 ** 30).toFixed(0)} GB）` +
  (m.swapTotal && m.swapUsed !== null ? `，交换区 ${(m.swapUsed / 2 ** 30).toFixed(1)}/${(m.swapTotal / 2 ** 30).toFixed(1)} GB` : '');

/** macOS 压力值：1 正常、2 警告、4 严重；不支持的平台不猜。 */
export const readPressure = (): number | null => {
  if (!isMac) return null;
  const r = tryRun(['sysctl', '-n', 'kern.memorystatus_vm_pressure_level']);
  const n = Number(r.stdout.trim());
  return r.exitCode === 0 && [1, 2, 4].includes(n) ? n : null;
};
