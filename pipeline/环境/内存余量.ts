// 真正马上能拿来用的内存，和内存是不是正在变紧：渲/页数.ts 照它定同段开几页。
// 不用 memory_pressure 的百分比，也不用 资源.ts 的 free：两样都把不活跃的匿名页当空闲，那些要先压缩或写进交换区才腾得出来。
// 10-06 就是报着 48% 空闲，交换区已经快满，整机卡到没法用（全局记忆 resource-concurrency-preference）。
// 交换区用了多少只供打印：用掉以后很久不还，拿它当门槛会一直不放；看的是这一阵有没有还在往外写。
// 只读得了 macOS：别的机器显存是分开的，这里看不见，一律给 null，由调用方当不够处理。
import { execFile } from 'node:child_process';
import { isMac } from './配置.ts';
import { parseSwap } from './资源.ts';
import { readTempParallel } from './温度.ts';

export type Headroom = {
  /** 马上能用的字节 */
  readyBytes: number;
  /** 从上次读到这次读，平均每秒往交换区写多少字节；头一次读是 null */
  swapOutPerSec: number | null;
  swapUsedBytes: number | null;
  /** 1 正常、2 警告、4 严重 */
  pressure: number | null;
  /** 0 正常、1 中等、2 重、3、4 */
  thermalLevel: number | null;
};

/** 文件缓存里留着不算的：正在跑的程序的代码也在里面，全丢掉要从盘上读回来（Agent 定的，2026-12-24） */
const keptFileCacheBytes = 1.5 * 2 ** 30;

const pageSizeOf = (vmStat: string) => Number(/page size of (\d+) bytes/.exec(vmStat)?.[1] ?? 4096);

/** 空页 + 可丢弃页 + 文件缓存（干净的，丢掉不用写盘）。预读页 vm_stat 已经算在文件缓存里 */
export const readyBytesOf = (vmStat: string) => {
  const bytes = (name: string) => Number(new RegExp(`${name}:\\s+(\\d+)`).exec(vmStat)?.[1] ?? 0) * pageSizeOf(vmStat);
  return bytes('Pages free') + bytes('Pages purgeable') + Math.max(0, bytes('File-backed pages') - keptFileCacheBytes);
};

const swapOutBytesOf = (vmStat: string) => {
  const pages = /Swapouts:\s+(\d+)/.exec(vmStat)?.[1];
  return pages === undefined ? null : Number(pages) * pageSizeOf(vmStat);
};

const runText = (cmd: string, args: string[]) =>
  new Promise<string>((resolve) => {
    execFile(cmd, args, { encoding: 'utf8', timeout: 3000 }, (err, out) => resolve(err ? '' : out));
  });

/** 返回读一次的函数，记着上一次的，好算这一阵往外写了多少；读不到给 null */
export const watchHeadroom = (o: { run?: typeof runText; readThermal?: () => Promise<{ thermalLevel: number | null }>; now?: () => number; mac?: boolean } = {}) => {
  const { run = runText, readThermal = readTempParallel, now = Date.now, mac = isMac } = o;
  let last: { at: number; swapOut: number } | undefined;
  return async (): Promise<Headroom | null> => {
    if (!mac) return null;
    const [vmStat, swap, pressure, heat] = await Promise.all([
      run('vm_stat', []),
      run('sysctl', ['-n', 'vm.swapusage']),
      run('sysctl', ['-n', 'kern.memorystatus_vm_pressure_level']),
      readThermal().catch(() => ({ thermalLevel: null })),
    ]);
    if (!/Pages free:/.test(vmStat)) return null;
    const at = now();
    const swapOut = swapOutBytesOf(vmStat);
    const swapOutPerSec = swapOut !== null && last && at > last.at ? ((swapOut - last.swapOut) * 1000) / (at - last.at) : null;
    if (swapOut !== null) last = { at, swapOut };
    const level = Number(pressure.trim());
    return {
      readyBytes: readyBytesOf(vmStat),
      swapOutPerSec,
      swapUsedBytes: swap ? parseSwap(swap).used : null,
      pressure: [1, 2, 4].includes(level) ? level : null,
      thermalLevel: heat.thermalLevel,
    };
  };
};
